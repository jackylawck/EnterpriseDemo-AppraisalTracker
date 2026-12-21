(() => {
  "use strict";

  function deepFreeze(obj) {
    if (obj && typeof obj === "object" && !Object.isFrozen(obj)) {
      Object.freeze(obj);
      Object.keys(obj).forEach((key) => deepFreeze(obj[key]));
    }
    return obj;
  }

  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function parseIsoDate(str) {
    if (typeof str !== "string" || !ISO_DATE_RE.test(str.trim())) {
      return null;
    }
    const parts = str.trim().split("-").map(Number);
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    if (
      dt.getUTCFullYear() !== parts[0] ||
      dt.getUTCMonth() !== parts[1] - 1 ||
      dt.getUTCDate() !== parts[2]
    ) {
      return null;
    }
    return dt;
  }

  function diffDays(laterIso, earlierIso) {
    const a = parseIsoDate(laterIso);
    const b = parseIsoDate(earlierIso);
    if (!a || !b) return null;
    return Math.round((a.getTime() - b.getTime()) / 86400000);
  }

  function detectContradictionCode(sr, mr, ack) {
    if (sr === false && mr === true) return "C01";
    if (mr === false && ack === true) return "C02";
    if (sr === false && ack === true) return "C03";
    return null;
  }

  function evaluateRow(rec, opts) {
    const asOfDate = opts.asOfDate || "2026-12-18";
    const dueSoonDays = Math.max(1, Number(opts.dueSoonDays) || 7);
    const cooldownDays = Math.max(1, Number(opts.cooldownDays) || 7);

    const status = rec.cycleStatus;
    const sr = rec.selfDone;
    const mr = rec.mgrDone;
    const ack = rec.ackDone;

    let statusKey = "contra";
    let contradictionCode = null;
    let currentDue = "";
    let daysOverdue = null;
    let slaKey = "na";
    let targetKey = "na";

    if (status === "Exempt") {
      statusKey = "exempt";
      slaKey = "na";
      targetKey = "na";
    } else if (status === "Pending") {
      statusKey = "pending";
      slaKey = "na";
      targetKey = "na";
    } else if (status === "Active") {
      const boolsValid = typeof sr === "boolean" && typeof mr === "boolean" && typeof ack === "boolean";
      if (!boolsValid) {
        statusKey = "contra";
        slaKey = "checkData";
        targetKey = "hr";
      } else if (sr && mr && ack) {
        statusKey = "done";
        slaKey = "completed";
        targetKey = "done";
      } else if (sr && mr && !ack) {
        statusKey = "s3";
        currentDue = rec.ackDue || "";
        targetKey = "employee";
      } else if (sr && !mr && !ack) {
        statusKey = "s2";
        currentDue = rec.mgrDue || "";
        targetKey = "manager";
      } else if (!sr && !mr && !ack) {
        statusKey = "s1";
        currentDue = rec.selfDue || "";
        targetKey = "employee";
      } else {
        statusKey = "contra";
        contradictionCode = detectContradictionCode(sr, mr, ack);
        slaKey = "checkData";
        targetKey = "hr";
      }

      if (statusKey === "s1" || statusKey === "s2" || statusKey === "s3") {
        const parsedDue = parseIsoDate(currentDue);
        if (!parsedDue) {
          slaKey = "checkData";
          targetKey = "hr";
        } else {
          const delta = diffDays(asOfDate, currentDue);
          daysOverdue = Math.max(0, delta);
          if (delta > 0) {
            slaKey = "overdue";
          } else if (-delta <= dueSoonDays) {
            slaKey = "dueSoon";
          } else {
            slaKey = "notDue";
          }
        }
      }
    } else {
      statusKey = "contra";
      slaKey = "checkData";
      targetKey = "hr";
    }

    // Flow Step 3 eligibility (v1.1.1: strictly excludes contradictions & Check Data, enforces cooldown)
    const lastRem = rec.lastReminder || "";
    const daysSinceLastRem = lastRem ? diffDays(asOfDate, lastRem) : null;
    const inCooldown =
      daysSinceLastRem !== null && daysSinceLastRem >= 0 && daysSinceLastRem < cooldownDays;
    const isSlaActionable = slaKey === "overdue" || slaKey === "dueSoon";
    const blockedByAnomaly = status === "Active" && (statusKey === "contra" || slaKey === "checkData");
    const reminderEligible =
      status === "Active" && isSlaActionable && !blockedByAnomaly && !inCooldown;
    const skippedByCooldown =
      status === "Active" && isSlaActionable && !blockedByAnomaly && inCooldown;

    return {
      ...rec,
      statusKey,
      contradictionCode,
      currentDue,
      daysOverdue,
      slaKey,
      targetKey,
      daysSinceLastRem,
      inCooldown,
      blockedByAnomaly,
      reminderEligible,
      skippedByCooldown
    };
  }

  function evaluateAll(records, policy, opts) {
    const allowedDepts = new Set(policy.allowedDepts);
    const allowedRevTypes = new Set(policy.allowedReviewerTypes);
    const allowedStatuses = new Set(policy.allowedCycleStatuses);

    const rows = records.map((r) => evaluateRow(r, opts));

    const idCounts = new Map();
    for (const r of rows) {
      idCounts.set(r.id, (idCounts.get(r.id) || 0) + 1);
    }

    let dqDupId = 0;
    let dqBlankDept = 0;
    let dqMissingRev = 0;
    let dqBlankRevType = 0;
    let dqInvalidCycle = 0;
    let dqInvalidDate = 0;
    let dqNonBool = 0;
    let dqContra = 0;

    for (const r of rows) {
      if ((idCounts.get(r.id) || 0) > 1) dqDupId += 1;
      if (!r.dept || !allowedDepts.has(r.dept)) dqBlankDept += 1;
      if (!allowedStatuses.has(r.cycleStatus)) dqInvalidCycle += 1;

      if (r.cycleStatus === "Active") {
        if (!r.reviewerId || !r.reviewerName) dqMissingRev += 1;
        if (!r.reviewerType || !allowedRevTypes.has(r.reviewerType)) dqBlankRevType += 1;
        if (!parseIsoDate(r.selfDue) || !parseIsoDate(r.mgrDue) || !parseIsoDate(r.ackDue)) {
          dqInvalidDate += 1;
        }
        if (
          typeof r.selfDone !== "boolean" ||
          typeof r.mgrDone !== "boolean" ||
          typeof r.ackDone !== "boolean"
        ) {
          dqNonBool += 1;
        }
      }
      if (r.statusKey === "contra") dqContra += 1;
    }

    const dqChecks = [
      { id: "dq1", count: dqDupId, zh: "重複員工編號", en: "Duplicate Employee_ID" },
      { id: "dq2", count: dqBlankDept, zh: "部門代碼空白或無效", en: "Blank / Invalid Dept" },
      { id: "dq3", count: dqMissingRev, zh: "Active 缺失評審人", en: "Missing Reviewer (Active)" },
      { id: "dq4", count: dqBlankRevType, zh: "Active 空白評審人類型", en: "Blank Reviewer_Type (Active)" },
      { id: "dq5", count: dqInvalidCycle, zh: "無效 Cycle_Status 值", en: "Invalid Cycle_Status" },
      { id: "dq6", count: dqInvalidDate, zh: "Active 缺失或無效截止日", en: "Missing / Invalid DueDate (Active)" },
      { id: "dq7", count: dqNonBool, zh: "Active 非布林狀態值", en: "Non-Boolean Status Flags (Active)" },
      { id: "dq8", count: dqContra, zh: "狀態矛盾個案 (C01–C03)", en: "State Contradictions (C01–C03)" }
    ];

    const totals = {
      all: rows.length,
      active: 0,
      exempt: 0,
      pending: 0,
      s1: 0,
      s2: 0,
      s3: 0,
      done: 0,
      contra: 0,
      overdue: 0,
      dueSoon: 0,
      notDue: 0,
      checkData: 0,
      reminderEligible: 0,
      skippedByCooldown: 0,
      blockedByAnomaly: 0
    };

    for (const r of rows) {
      if (r.cycleStatus === "Active") totals.active += 1;
      else if (r.cycleStatus === "Exempt") totals.exempt += 1;
      else if (r.cycleStatus === "Pending") totals.pending += 1;

      if (r.cycleStatus === "Active") {
        if (r.statusKey === "s1") totals.s1 += 1;
        else if (r.statusKey === "s2") totals.s2 += 1;
        else if (r.statusKey === "s3") totals.s3 += 1;
        else if (r.statusKey === "done") totals.done += 1;
        else if (r.statusKey === "contra") totals.contra += 1;

        if (r.slaKey === "overdue") totals.overdue += 1;
        else if (r.slaKey === "dueSoon") totals.dueSoon += 1;
        else if (r.slaKey === "notDue") totals.notDue += 1;
        else if (r.slaKey === "checkData") totals.checkData += 1;

        if (r.reminderEligible) totals.reminderEligible += 1;
        if (r.skippedByCooldown) totals.skippedByCooldown += 1;
        if (r.blockedByAnomaly) totals.blockedByAnomaly += 1;
      }
    }

    totals.completionRate = totals.active > 0 ? totals.done / totals.active : 0;

    const deptSummary = policy.departments.map((d) => {
      const subset = rows.filter((r) => r.dept === d.code && r.cycleStatus === "Active");
      const active = subset.length;
      const s1 = subset.filter((r) => r.statusKey === "s1").length;
      const s2 = subset.filter((r) => r.statusKey === "s2").length;
      const s3 = subset.filter((r) => r.statusKey === "s3").length;
      const done = subset.filter((r) => r.statusKey === "done").length;
      const contra = subset.filter((r) => r.statusKey === "contra").length;
      const overdue = subset.filter((r) => r.slaKey === "overdue").length;
      const rate = active > 0 ? done / active : 0;
      let healthKey = "onTrack";
      let healthTone = "neutral";
      if (contra > 0) {
        healthKey = "contra";
        healthTone = "fail";
      } else if (overdue > 0) {
        healthKey = "overdue";
        healthTone = "warn";
      } else if (active > 0 && done === active) {
        healthKey = "done";
        healthTone = "ok";
      }
      return {
        code: d.code,
        nameZh: d.nameZh,
        nameEn: d.nameEn,
        active,
        s1,
        s2,
        s3,
        done,
        contra,
        overdue,
        rate,
        healthKey,
        healthTone
      };
    });

    const revMap = new Map();
    for (const r of rows) {
      if (!r.reviewerId) continue;
      if (!revMap.has(r.reviewerId)) {
        revMap.set(r.reviewerId, {
          reviewerId: r.reviewerId,
          reviewerName: r.reviewerName,
          reviewerType: r.reviewerType,
          active: 0,
          s1: 0,
          s2: 0,
          s3: 0,
          done: 0,
          contra: 0,
          overdue: 0
        });
      }
      if (r.cycleStatus === "Active") {
        const m = revMap.get(r.reviewerId);
        m.active += 1;
        if (r.statusKey === "s1") m.s1 += 1;
        else if (r.statusKey === "s2") m.s2 += 1;
        else if (r.statusKey === "s3") m.s3 += 1;
        else if (r.statusKey === "done") m.done += 1;
        else if (r.statusKey === "contra") m.contra += 1;
        if (r.slaKey === "overdue") m.overdue += 1;
      }
    }

    const managerSummary = Array.from(revMap.values())
      .sort((a, b) => a.reviewerId.localeCompare(b.reviewerId))
      .map((m) => {
        const denom = m.active - m.s1 - m.contra;
        return {
          ...m,
          mgrRate: denom > 0 ? (m.s3 + m.done) / denom : 0
        };
      });

    return {
      rows,
      totals,
      dqChecks,
      deptSummary,
      managerSummary
    };
  }

  // Neutralize CSV formula injection (=, +, -, @, tab, CR)
  function csvSafeCell(val) {
    let s = val === null || val === undefined ? "" : String(val);
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    if (/[",\n\r]/.test(s)) {
      s = '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function buildCsvExport(rows, lang, dict) {
    const headers = [
      "Employee_ID",
      "Employee_Name",
      "Dept",
      "Reviewer_ID",
      "Reviewer_Name",
      "Reviewer_Type",
      "Cycle_Status",
      "SelfReview_Done",
      "ManagerRating_Done",
      "EmployeeAck_Done",
      "Status_Flag",
      "Current_DueDate",
      "Days_Overdue",
      "SLA_Status",
      "Follow_Up_Target",
      "Last_Reminder_Date",
      "Reminder_Eligible"
    ];

    const lines = [headers.join(",")];
    for (const r of rows) {
      const vals = [
        r.id,
        r.name,
        r.dept,
        r.reviewerId,
        r.reviewerName,
        r.reviewerType,
        r.cycleStatus,
        String(r.selfDone).toUpperCase(),
        String(r.mgrDone).toUpperCase(),
        String(r.ackDone).toUpperCase(),
        dict.statusLabels[r.statusKey] || r.statusKey,
        r.currentDue || "",
        r.daysOverdue === null ? "" : r.daysOverdue,
        dict.slaLabels[r.slaKey] || r.slaKey,
        dict.targetLabels[r.targetKey] || r.targetKey,
        r.lastReminder || "",
        r.reminderEligible ? "TRUE" : "FALSE"
      ];
      lines.push(vals.map(csvSafeCell).join(","));
    }
    return "\uFEFF" + lines.join("\r\n");
  }

  window.TRACKER_ENGINE = deepFreeze({
    parseIsoDate,
    diffDays,
    evaluateRow,
    evaluateAll,
    csvSafeCell,
    buildCsvExport
  });
})();

(() => {
  "use strict";

  const DATA = window.TRACKER_DATA;
  const ENGINE = window.TRACKER_ENGINE;
  if (!DATA || !ENGINE) {
    return;
  }

  const POLICY = DATA.policy;
  const ALLOWED_LANGS = new Set(["zh", "en"]);
  const ALLOWED_CASES = new Set(["s1", "s2", "s3", "s4", "s5"]);

  const params = new URLSearchParams(window.location.search);
  const initialLang = params.get("lang");
  const initialCase = params.get("case");

  // Ephemeral in-memory state only (zero cookies, zero localStorage, zero network egress)
  const state = {
    lang: ALLOWED_LANGS.has(initialLang) ? initialLang : "zh",
    scenario: ALLOWED_CASES.has(initialCase) ? initialCase : "s1",
    asOfDate: POLICY.defaults.asOfDate,
    dueSoonDays: POLICY.defaults.dueSoonDays,
    cooldownDays: POLICY.defaults.cooldownDays,
    records: [],
    reviewerTypeFilter: "ALL",
    deptFilter: "ALL",
    statusFilter: "ALL",
    latestResult: null
  };

  const el = {
    toggle: document.getElementById("langToggle"),
    metaDesc: document.querySelector('meta[name="description"]'),
    scenarioBtns: Array.from(document.querySelectorAll(".scenario-btn")),
    asOfDate: document.getElementById("asOfDate"),
    dueSoonDays: document.getElementById("dueSoonDays"),
    cooldownDays: document.getElementById("cooldownDays"),
    btnReset: document.getElementById("btnReset"),
    simTotalBreakdown: document.getElementById("simTotalBreakdown"),
    simCompleted: document.getElementById("simCompleted"),
    simCompPill: document.getElementById("simCompPill"),
    simExcludedCount: document.getElementById("simExcludedCount"),
    simCompText: document.getElementById("simCompText"),
    simCompFill: document.getElementById("simCompFill"),
    simStage1: document.getElementById("simStage1"),
    simStage2: document.getElementById("simStage2"),
    simStage3: document.getElementById("simStage3"),
    simEligibleRemind: document.getElementById("simEligibleRemind"),
    simCooldownSkip: document.getElementById("simCooldownSkip"),
    simDispatchNote: document.getElementById("simDispatchNote"),
    simDqList: document.getElementById("simDqList"),
    simSlaChips: document.getElementById("simSlaChips"),
    simPlain: document.getElementById("simPlain"),
    simTech: document.getElementById("simTech"),
    deptTableBody: document.getElementById("deptTableBody"),
    reviewerTypeFilter: document.getElementById("reviewerTypeFilter"),
    mgrTableBody: document.getElementById("mgrTableBody"),
    deptFilter: document.getElementById("deptFilter"),
    statusFilter: document.getElementById("statusFilter"),
    empTableBody: document.getElementById("empTableBody"),
    customN: document.getElementById("customN"),
    customExempt: document.getElementById("customExempt"),
    customDays: document.getElementById("customDays"),
    customManagers: document.getElementById("customManagers"),
    customOutput: document.getElementById("customOutput"),
    btnExportCsv: document.getElementById("btnExportCsv")
  };

  function fmtPct(ratio) {
    return `${(Number(ratio) * 100).toFixed(1)}%`;
  }

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function createEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function setPill(node, text, tone) {
    node.textContent = text;
    const toneClass =
      tone === "ok"
        ? "pill-ok"
        : tone === "warn"
          ? "pill-warn"
          : tone === "fail"
            ? "pill-fail"
            : tone === "info"
              ? "pill-info"
              : "pill-neutral";
    node.className = `pill ${toneClass}`;
  }

  function syncUrlState() {
    if (!window.history || typeof window.history.replaceState !== "function") {
      return;
    }
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set("lang", state.lang);
    nextUrl.searchParams.set("case", state.scenario);
    window.history.replaceState(null, "", nextUrl.toString());
  }

  function loadScenario(scenarioKey) {
    const key = ALLOWED_CASES.has(scenarioKey) ? scenarioKey : "s1";
    const sc = DATA.scenarios[key];
    state.scenario = key;
    state.asOfDate = sc.asOfDate;
    state.dueSoonDays = sc.dueSoonDays;
    state.cooldownDays = sc.cooldownDays;

    el.asOfDate.value = state.asOfDate;
    el.dueSoonDays.value = String(state.dueSoonDays);
    el.cooldownDays.value = String(state.cooldownDays);

    state.records = DATA.employees.map((base) => {
      const rec = { ...base, lastReminder: "" };
      if (sc.completeAllActive && rec.cycleStatus === "Active") {
        rec.selfDone = true;
        rec.mgrDone = true;
        rec.ackDone = true;
      }
      if (sc.overrides && Object.prototype.hasOwnProperty.call(sc.overrides, rec.id)) {
        Object.assign(rec, sc.overrides[rec.id]);
      }
      return rec;
    });

    renderAll();
  }

  function statusTone(statusKey) {
    if (statusKey === "done") return "ok";
    if (statusKey === "contra" || statusKey === "s1") return "fail";
    if (statusKey === "s2") return "warn";
    if (statusKey === "s3") return "info";
    return "neutral";
  }

  function slaTone(slaKey) {
    if (slaKey === "completed") return "ok";
    if (slaKey === "overdue" || slaKey === "checkData") return "fail";
    if (slaKey === "dueSoon") return "warn";
    return "neutral";
  }

  function renderFilterOptions() {
    const dict = DATA.i18n[state.lang];

    const prevType = state.reviewerTypeFilter;
    clearNode(el.reviewerTypeFilter);
    const optAllType = createEl("option", "", dict.allTypesOpt);
    optAllType.value = "ALL";
    el.reviewerTypeFilter.appendChild(optAllType);
    for (const rt of POLICY.allowedReviewerTypes) {
      const o = createEl("option", "", rt);
      o.value = rt;
      el.reviewerTypeFilter.appendChild(o);
    }
    el.reviewerTypeFilter.value = prevType;

    const prevDept = state.deptFilter;
    clearNode(el.deptFilter);
    const optAllDept = createEl("option", "", dict.allDeptsOpt);
    optAllDept.value = "ALL";
    el.deptFilter.appendChild(optAllDept);
    for (const d of POLICY.departments) {
      const lbl = state.lang === "en" ? `${d.code} · ${d.nameEn}` : `${d.code} · ${d.nameZh}`;
      const o = createEl("option", "", lbl);
      o.value = d.code;
      el.deptFilter.appendChild(o);
    }
    el.deptFilter.value = prevDept;

    const prevSt = state.statusFilter;
    clearNode(el.statusFilter);
    const optAllSt = createEl("option", "", dict.allStatusOpt);
    optAllSt.value = "ALL";
    el.statusFilter.appendChild(optAllSt);
    for (const k of ["s1", "s2", "s3", "done", "contra", "exempt", "pending"]) {
      const o = createEl("option", "", dict.statusLabels[k]);
      o.value = k;
      el.statusFilter.appendChild(o);
    }
    el.statusFilter.value = prevSt;
  }

  function renderDashboard(res) {
    const dict = DATA.i18n[state.lang];
    const scCopy = DATA.scenarios[state.scenario][state.lang];
    const t = res.totals;

    el.simTotalBreakdown.textContent = `${t.all} (${t.active} / ${t.exempt} / ${t.pending})`;
    el.simCompleted.textContent = `${t.done} / ${t.active}`;
    el.simExcludedCount.textContent = String(t.exempt + t.pending);

    const pctText = fmtPct(t.completionRate);
    const rateTone = t.completionRate >= 1 ? "ok" : t.completionRate >= 0.5 ? "warn" : "fail";
    setPill(el.simCompPill, pctText, rateTone);

    const bucket = Math.round(Math.min(100, Math.max(0, t.completionRate * 100)) / 5) * 5;
    el.simCompText.textContent = pctText;
    el.simCompFill.className = `progress-fill pct-${bucket}${t.completionRate >= 1 ? "" : t.completionRate >= 0.5 ? " warn" : " over"}`;

    el.simStage1.textContent = String(t.s1);
    el.simStage2.textContent = String(t.s2);
    el.simStage3.textContent = String(t.s3);
    setPill(
      el.simEligibleRemind,
      String(t.reminderEligible),
      t.reminderEligible === 0 ? "ok" : "warn"
    );
    el.simCooldownSkip.textContent = String(t.skippedByCooldown);
    el.simDispatchNote.textContent =
      t.blockedByAnomaly > 0
        ? dict.dispatchBlockedNote.replace("{n}", String(t.blockedByAnomaly))
        : dict.dispatchCleanNote;

    clearNode(el.simDqList);
    const failedDq = res.dqChecks.filter((c) => c.count > 0);
    if (failedDq.length === 0) {
      el.simDqList.appendChild(createEl("li", "trigger-item ok", dict.dqAllPass));
    } else {
      for (const c of failedDq) {
        const li = createEl("li", "trigger-item fail");
        const label = state.lang === "en" ? c.en : c.zh;
        li.appendChild(createEl("strong", "", `⚠ ${label}: `));
        li.appendChild(
          document.createTextNode(state.lang === "en" ? `${c.count} record(s) flagged` : `${c.count} 筆異常（待 HR 覆核）`)
        );
        el.simDqList.appendChild(li);
      }
    }

    clearNode(el.simSlaChips);
    const slaSpecs = [
      { label: `${dict.slaLabels.overdue}: ${t.overdue}`, cls: t.overdue > 0 ? "fail" : "ok" },
      { label: `${dict.slaLabels.dueSoon}: ${t.dueSoon}`, cls: t.dueSoon > 0 ? "warn" : "ok" },
      { label: `${dict.slaLabels.notDue}: ${t.notDue}`, cls: "neutral" },
      { label: `${dict.slaLabels.completed}: ${t.done}`, cls: "ok" },
      { label: `${dict.slaLabels.checkData}: ${t.checkData}`, cls: t.checkData > 0 ? "fail" : "ok" }
    ];
    for (const sp of slaSpecs) {
      el.simSlaChips.appendChild(createEl("span", `dist-chip ${sp.cls}`, sp.label));
    }

    el.simPlain.textContent = scCopy.plain;
    el.simTech.textContent = scCopy.tech;

    el.scenarioBtns.forEach((btn) => {
      const isActive = btn.getAttribute("data-scenario") === state.scenario;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    });
  }

  function renderDeptTable(res) {
    const dict = DATA.i18n[state.lang];
    clearNode(el.deptTableBody);

    for (const d of res.deptSummary) {
      const tr = document.createElement("tr");
      tr.appendChild(createEl("td", "", state.lang === "en" ? `${d.code} · ${d.nameEn}` : `${d.code} · ${d.nameZh}`));
      tr.appendChild(createEl("td", "center", String(d.active)));
      tr.appendChild(createEl("td", "center", String(d.s1)));
      tr.appendChild(createEl("td", "center", String(d.s2)));
      tr.appendChild(createEl("td", "center", String(d.s3)));
      tr.appendChild(createEl("td", "center", String(d.done)));
      tr.appendChild(createEl("td", "num", fmtPct(d.rate)));
      tr.appendChild(createEl("td", "center", String(d.contra)));
      tr.appendChild(createEl("td", "center", String(d.overdue)));

      const tdHealth = document.createElement("td");
      const pill = document.createElement("span");
      setPill(pill, dict.deptHealth[d.healthKey], d.healthTone);
      tdHealth.appendChild(pill);
      tr.appendChild(tdHealth);

      el.deptTableBody.appendChild(tr);
    }

    const t = res.totals;
    const trTot = createEl("tr", "total-row");
    trTot.appendChild(createEl("td", "", dict.totalRowLabel));
    trTot.appendChild(createEl("td", "center", String(t.active)));
    trTot.appendChild(createEl("td", "center", String(t.s1)));
    trTot.appendChild(createEl("td", "center", String(t.s2)));
    trTot.appendChild(createEl("td", "center", String(t.s3)));
    trTot.appendChild(createEl("td", "center", String(t.done)));
    trTot.appendChild(createEl("td", "num", fmtPct(t.completionRate)));
    trTot.appendChild(createEl("td", "center", String(t.contra)));
    trTot.appendChild(createEl("td", "center", String(t.overdue)));
    trTot.appendChild(createEl("td", "", "—"));
    el.deptTableBody.appendChild(trTot);
  }

  function renderMgrTable(res) {
    const dict = DATA.i18n[state.lang];
    clearNode(el.mgrTableBody);

    const list =
      state.reviewerTypeFilter === "ALL"
        ? res.managerSummary
        : res.managerSummary.filter((m) => m.reviewerType === state.reviewerTypeFilter);

    let sumAct = 0;
    let sumS1 = 0;
    let sumS2 = 0;
    let sumS3 = 0;
    let sumDone = 0;
    let sumContra = 0;
    let sumOverdue = 0;

    for (const m of list) {
      sumAct += m.active;
      sumS1 += m.s1;
      sumS2 += m.s2;
      sumS3 += m.s3;
      sumDone += m.done;
      sumContra += m.contra;
      sumOverdue += m.overdue;

      const tr = document.createElement("tr");
      tr.appendChild(createEl("td", "", m.reviewerId));
      tr.appendChild(createEl("td", "", m.reviewerName));
      tr.appendChild(createEl("td", "center", m.reviewerType));
      tr.appendChild(createEl("td", "center", String(m.active)));
      tr.appendChild(createEl("td", "center", String(m.s1)));

      const tdS2 = createEl("td", "center");
      if (m.s2 > 0) {
        const p = document.createElement("span");
        setPill(p, String(m.s2), "warn");
        tdS2.appendChild(p);
      } else {
        tdS2.textContent = "0";
      }
      tr.appendChild(tdS2);

      tr.appendChild(createEl("td", "center", String(m.s3)));
      tr.appendChild(createEl("td", "center", String(m.done)));
      tr.appendChild(createEl("td", "num", fmtPct(m.mgrRate)));

      const tdC = createEl("td", "center");
      if (m.contra > 0) {
        const p = document.createElement("span");
        setPill(p, String(m.contra), "fail");
        tdC.appendChild(p);
      } else {
        tdC.textContent = "0";
      }
      tr.appendChild(tdC);

      tr.appendChild(createEl("td", "center", String(m.overdue)));
      el.mgrTableBody.appendChild(tr);
    }

    const denom = sumAct - sumS1 - sumContra;
    const totRate = denom > 0 ? (sumS3 + sumDone) / denom : 0;
    const trTot = createEl("tr", "total-row");
    trTot.appendChild(createEl("td", "", "—"));
    trTot.appendChild(createEl("td", "", dict.allRevLabel));
    trTot.appendChild(createEl("td", "center", state.reviewerTypeFilter === "ALL" ? "—" : state.reviewerTypeFilter));
    trTot.appendChild(createEl("td", "center", String(sumAct)));
    trTot.appendChild(createEl("td", "center", String(sumS1)));
    trTot.appendChild(createEl("td", "center", String(sumS2)));
    trTot.appendChild(createEl("td", "center", String(sumS3)));
    trTot.appendChild(createEl("td", "center", String(sumDone)));
    trTot.appendChild(createEl("td", "num", fmtPct(totRate)));
    trTot.appendChild(createEl("td", "center", String(sumContra)));
    trTot.appendChild(createEl("td", "center", String(sumOverdue)));
    el.mgrTableBody.appendChild(trTot);
  }

  function renderEmpTable(res) {
    const dict = DATA.i18n[state.lang];
    clearNode(el.empTableBody);

    const rows = res.rows.filter((r) => {
      if (state.deptFilter !== "ALL" && r.dept !== state.deptFilter) return false;
      if (state.statusFilter !== "ALL" && r.statusKey !== state.statusFilter) return false;
      return true;
    });

    for (const r of rows) {
      const tr = document.createElement("tr");
      tr.appendChild(createEl("td", "", r.id));
      tr.appendChild(createEl("td", "", r.name));
      tr.appendChild(createEl("td", "center", r.dept));
      tr.appendChild(createEl("td", "", `${r.reviewerName} (${r.reviewerId})`));

      const tdCs = createEl("td", "center");
      const selCs = createEl("select", "cell-select");
      selCs.setAttribute("aria-label", `${r.id} Cycle Status`);
      for (const cs of POLICY.allowedCycleStatuses) {
        const opt = createEl("option", "", cs);
        opt.value = cs;
        if (cs === r.cycleStatus) opt.selected = true;
        selCs.appendChild(opt);
      }
      selCs.addEventListener("change", (ev) => {
        const targetRec = state.records.find((x) => x.id === r.id);
        if (targetRec) {
          targetRec.cycleStatus = ev.target.value;
          renderAll();
        }
      });
      tdCs.appendChild(selCs);
      tr.appendChild(tdCs);

      for (const field of ["selfDone", "mgrDone", "ackDone"]) {
        const tdChk = createEl("td", "center");
        const chk = createEl("input", "cell-check");
        chk.type = "checkbox";
        chk.checked = Boolean(r[field]);
        chk.disabled = r.cycleStatus !== "Active";
        chk.setAttribute("aria-label", `${r.id} ${field}`);
        chk.addEventListener("change", (ev) => {
          const targetRec = state.records.find((x) => x.id === r.id);
          if (targetRec) {
            targetRec[field] = ev.target.checked;
            renderAll();
          }
        });
        tdChk.appendChild(chk);
        tr.appendChild(tdChk);
      }

      const tdSt = document.createElement("td");
      const stPill = document.createElement("span");
      const stLabel =
        r.statusKey === "contra" && r.contradictionCode
          ? `${dict.statusLabels.contra} (${r.contradictionCode})`
          : dict.statusLabels[r.statusKey];
      setPill(stPill, stLabel, statusTone(r.statusKey));
      tdSt.appendChild(stPill);
      tr.appendChild(tdSt);

      let dueText = "—";
      if (r.statusKey === "s1" || r.statusKey === "s2" || r.statusKey === "s3") {
        if (!r.currentDue) {
          dueText = dict.missingDateTag;
        } else if (r.daysOverdue > 0) {
          dueText = `${r.currentDue} (${dict.overdueSuffix.replace("{d}", String(r.daysOverdue))})`;
        } else {
          dueText = `${r.currentDue} (${dict.onTimeTag})`;
        }
      }
      tr.appendChild(createEl("td", "center", dueText));

      const tdSla = createEl("td", "center");
      const slaPill = document.createElement("span");
      setPill(slaPill, dict.slaLabels[r.slaKey], slaTone(r.slaKey));
      tdSla.appendChild(slaPill);
      tr.appendChild(tdSla);

      tr.appendChild(createEl("td", "", dict.targetLabels[r.targetKey]));

      const tdRem = createEl("td", "center");
      const inpRem = createEl("input", "cell-input-date");
      inpRem.type = "date";
      inpRem.value = r.lastReminder || "";
      inpRem.setAttribute("aria-label", `${r.id} Last Reminder Date`);
      inpRem.addEventListener("change", (ev) => {
        const targetRec = state.records.find((x) => x.id === r.id);
        if (targetRec) {
          targetRec.lastReminder = ev.target.value;
          renderAll();
        }
      });
      tdRem.appendChild(inpRem);
      tr.appendChild(tdRem);

      el.empTableBody.appendChild(tr);
    }
  }

  function renderCustomEstimator() {
    const n = Math.max(5, Number(el.customN.value) || 120);
    const exemptPct = Math.min(50, Math.max(0, Number(el.customExempt.value) || 0)) / 100;
    const totalDays = Math.max(14, Number(el.customDays.value) || 28);
    const mgrs = Math.max(1, Number(el.customManagers.value) || 15);

    const exemptCount = Math.round(n * exemptPct);
    const activeCount = Math.max(1, n - exemptCount);
    const avgLoad = (activeCount / mgrs).toFixed(1);

    const d1 = Math.max(5, Math.round(totalDays * 0.35));
    const d2 = Math.max(5, Math.round(totalDays * 0.40));
    const d3 = Math.max(3, totalDays - d1 - d2);
    const weeklyRuns = Math.max(2, Math.ceil(totalDays / 7));

    clearNode(el.customOutput);
    const p1 = document.createElement("p");
    const p2 = document.createElement("p");

    if (state.lang === "en") {
      p1.appendChild(createEl("strong", "", `Estimated Active Base: ${activeCount} staff `));
      p1.appendChild(
        document.createTextNode(
          `(approx. ${exemptCount} Exempt/Pending excluded) • Avg. manager review load: ~${avgLoad} staff per reviewer.`
        )
      );
      p2.textContent = `Suggested ${totalDays}-day split: ① Self-Review (${d1}d) → ② Manager Rating (${d2}d) → ③ Employee Ack (${d3}d) • Recommended weekly reminder cadence: ${weeklyRuns} runs with a 7-day cooldown.`;
    } else {
      p1.appendChild(createEl("strong", "", `預估合資格追蹤人數：${activeCount} 人 `));
      p1.appendChild(
        document.createTextNode(
          `（預先排除約 ${exemptCount} 名豁免／試用人士）｜ 每位評審主管平均評核負荷：約 ${avgLoad} 人。`
        )
      );
      p2.textContent = `建議 ${totalDays} 日三階段節奏：① 員工自評（${d1} 日）→ ② 主管評分（${d2} 日）→ ③ 員工確認（${d3} 日）｜ 建議每週檢查並派發提醒共 ${weeklyRuns} 輪（配 7 日冷卻期）。`;
    }

    el.customOutput.appendChild(p1);
    el.customOutput.appendChild(p2);
  }

  function renderLanguage() {
    const dict = DATA.i18n[state.lang];
    document.documentElement.lang = state.lang === "zh" ? "zh-HK" : "en";
    document.title = dict.pageTitle;
    if (el.metaDesc) {
      el.metaDesc.setAttribute("content", dict.pageDesc);
    }
    el.toggle.textContent = dict.toggleBtn;

    document.querySelectorAll("[data-i18n]").forEach((node) => {
      const key = node.getAttribute("data-i18n");
      if (Object.prototype.hasOwnProperty.call(dict, key)) {
        node.textContent = dict[key];
      }
    });

    renderFilterOptions();
    renderAll();
    renderCustomEstimator();
  }

  function renderAll() {
    state.latestResult = ENGINE.evaluateAll(state.records, POLICY, {
      asOfDate: state.asOfDate,
      dueSoonDays: state.dueSoonDays,
      cooldownDays: state.cooldownDays
    });
    renderDashboard(state.latestResult);
    renderDeptTable(state.latestResult);
    renderMgrTable(state.latestResult);
    renderEmpTable(state.latestResult);
  }

  el.toggle.addEventListener("click", () => {
    state.lang = state.lang === "zh" ? "en" : "zh";
    renderLanguage();
    syncUrlState();
  });

  el.scenarioBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.getAttribute("data-scenario");
      if (ALLOWED_CASES.has(next)) {
        loadScenario(next);
        syncUrlState();
      }
    });
  });

  el.asOfDate.addEventListener("change", (ev) => {
    if (ENGINE.parseIsoDate(ev.target.value)) {
      state.asOfDate = ev.target.value;
      renderAll();
    }
  });

  el.dueSoonDays.addEventListener("change", (ev) => {
    state.dueSoonDays = Math.min(30, Math.max(1, Number(ev.target.value) || 7));
    el.dueSoonDays.value = String(state.dueSoonDays);
    renderAll();
  });

  el.cooldownDays.addEventListener("change", (ev) => {
    state.cooldownDays = Math.min(30, Math.max(1, Number(ev.target.value) || 7));
    el.cooldownDays.value = String(state.cooldownDays);
    renderAll();
  });

  el.btnReset.addEventListener("click", () => {
    state.reviewerTypeFilter = "ALL";
    state.deptFilter = "ALL";
    state.statusFilter = "ALL";
    el.reviewerTypeFilter.value = "ALL";
    el.deptFilter.value = "ALL";
    el.statusFilter.value = "ALL";
    loadScenario("s1");
    syncUrlState();
  });

  el.reviewerTypeFilter.addEventListener("change", (ev) => {
    state.reviewerTypeFilter = ev.target.value;
    renderAll();
  });

  el.deptFilter.addEventListener("change", (ev) => {
    state.deptFilter = ev.target.value;
    renderAll();
  });

  el.statusFilter.addEventListener("change", (ev) => {
    state.statusFilter = ev.target.value;
    renderAll();
  });

  [el.customN, el.customExempt, el.customDays, el.customManagers].forEach((inputEl) => {
    inputEl.addEventListener("input", renderCustomEstimator);
    inputEl.addEventListener("change", renderCustomEstimator);
  });

  el.btnExportCsv.addEventListener("click", () => {
    if (!state.latestResult) return;
    const dict = DATA.i18n[state.lang];
    const csvContent = ENGINE.buildCsvExport(state.latestResult.rows, state.lang, dict);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Demo-Form-AT01_${state.scenario}_${state.lang}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  });

  loadScenario(state.scenario);
  renderLanguage();
})();

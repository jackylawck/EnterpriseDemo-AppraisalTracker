# Governance, Compliance & Applicability Assessment
# 治理、合規與適用性評估說明

- **Repository / 專案名稱**：`EnterpriseDemo-AppraisalTracker`
- **Reference Form Code / 參考表單編號**：`Demo-Form-AT01`
- **Version / 版本**：`v1.1.0`
- **System Nature / 系統性質**：100% Deterministic Rule-Based Spreadsheet & Reference Pattern（確定性規則式試算表與流程參考範本；**不含**機器學習、生成式 AI 或自動評分決策模型）
- **Data Posture / 資料狀態**：Synthetic Demo Data Only（`seed = 42` 生成之 50 筆合成資料，無真實個人識別資料、無薪資或紀律處分欄位）

> **重要免責聲明 / Disclaimer**：本文件僅就本開源示範專案之技術本質與設計邊界提供一般性適用性說明，**不構成任何法律意見、監管認證或合規保證**。若任何機構將本範本改編並用於處理真實員工資料之營運環境，須由該機構自行配合適用法例、內部政策與專業顧問進行合規審閱。

---

## 1. 法規與標準適用性矩陣 | Regulatory & Standards Applicability Matrix

以下依本專案之**現有實際形態（靜態合成示範檔）**及**機構內部採用真實資料時之情境**分別標示適用性，避免過度宣稱：

| 法規 / 標準 | 現有 Demo 專案（合成資料） | 機構內部部署（真實員工資料） | 實際評估與處理說明 |
| :--- | :--- | :--- | :--- |
| **EU AI Act**（歐盟人工智能法案） | **不適用 (N/A)** | **不適用 (N/A)** | 核心範本僅包含明確的 Excel 公式（`IF`、`COUNTIFS`、`SUMPRODUCT`）與 JSON Schema 規則，不包含任何 AI 系統、模型或自動化預測功能。 |
| **ISO/IEC 42001:2023**（AI 管理系統） | **不適用 (N/A)** | **不適用 (N/A)**（*見下方 Copilot 附註*） | 同上；本範本本身無 AI 元件，不需建立 AI 管理系統控制措施。 |
| **國家網信辦 AI 相關規定**（如《生成式人工智能服務管理暫行辦法》） | **不適用 (N/A)** | **不適用 (N/A)** | 本範本不提供公眾或內部生成式 AI 服務，亦不涉及演算法推薦或深度合成。 |
| **香港《個人資料（私隱）條例》（第 486 章 / PDPO）** | **不適用 (N/A)**（僅合成資料） | **適用 (Applicable)**（如於香港處理真實員工資料） | 若用於真實評核追蹤，機構須遵從保障資料原則（DPP 1–6），包括限定收集目的（DPP 1）、確保狀態與截止日準確（DPP 2）、採取存取控制（DPP 4）及定期清理臨時匯出檔。 |
| **GDPR**（歐盟通用資料保護規則） | **不適用 (N/A)**（僅合成資料） | **視情況適用 (Conditional)** | 僅在機構涉及處理歐盟／歐洲經濟區居民或員工之真實個人資料時適用。 |
| **中國內地《個人信息保護法》（PIPL）及國家網信辦數據合規要求** | **不適用 (N/A)**（僅合成資料） | **視情況適用 (Conditional)** | 僅在機構處理中國內地員工個人信息或涉及跨境傳輸時適用（須另行評估告知同意、最小必要及跨境傳輸機制）。 |
| **ISO/IEC 27001:2022**（資訊安全管理系統） | **僅作設計參考** | **建議機構依內部 ISMS 管控** | 本範本無須獨立認證；機構內部存放真實追蹤表時，建議透過現有 Microsoft 365 存取權限（RBAC）、多重要素驗證及 SharePoint 權限隔離保護檔案。 |
| **ISO/IEC 27701:2025**（私隱資訊管理系統） | **僅作設計參考** | **建議機構依內部 PIMS 管控** | 設計上已採行資料最小化（僅保留流程追蹤必需之 13 欄，排除薪資、警告、健康／休假細節等欄位）；真實環境之資料主體權利及保存期限須由機構自行落實。 |

---

## 2. 關於選用 Microsoft 365 Copilot 之邊界說明 | Note on Optional Copilot Usage

本專案於 `docs/COPILOT_PLAYBOOK.md` 附錄示範中文提示詞（Prompt），僅供參考如何利用 Microsoft 365 Copilot **輔助建立表格結構與排版**，並**不**屬於本範本執行階段的組成部分：

- **無 AI 依賴**：即使完全不使用 Copilot，所有公式、狀態機、SLA 計算與資料品質檢查均可在離線 Excel 中正常運作。
- **機構政策優先**：若機構員工擬於真實工作環境中啟用 Copilot 協助處理評核追蹤表，應事先確認符合機構之 AI 使用政策、Microsoft 365 Tenant 資料駐留設定及 **ISO/IEC 42001 / 內部 AI 治理要求**。

---

## 3. 設計上已採行的基本控制措施 | Baseline Controls Implemented

以下為本範本在結構層面已內建、且不依賴外部系統的實務設計：

1. **資料最小化（Data Minimization）**  
   `schemas/raw-export.schema.json` 以 `"additionalProperties": false` 明確限定欄位邊界，僅容許進度追蹤所需欄位，排除薪資、獎懲、警告信、ISO 稽核紀錄及個人休假原因。
2. **確定性邏輯與可驗證性（Determinism & Transparency）**  
   所有狀態標籤（`① 待員工自評`、`② 待主管評分`、`③ 待員工確認`、`3/3 完成`、`⚠ 狀態矛盾`）與矛盾規則（`C01–C03`）均透明寫入原生公式與 `schemas/workflow-rules.schema.json`，無黑箱運算。
3. **前置資料準確性檢核（Input Accuracy Check）**  
   `Data_Quality_Check` 工作表於催辦前自動識別重複工號、空白關鍵欄位、無效枚舉值、異常日期、非布林值及狀態矛盾，降低誤判與誤催風險。
4. **示範與營運嚴格分離（Demo/Prod Separation）**  
   公開儲存庫僅存放固定隨機種子生成的合成資料及 `@companydemo.com` / `demo-tenant.sharepoint.com` 佔位符；`flows/reminder-flow.sample.json` 已明確標記 `"importable": false`（Pseudo-definition），不會誤觸真實系統發信。

---

## 4. 機構正式採用前之自查清單 | Pre-Deployment Checklist (For Real Data)

如機構參考本範本處理真實員工評核進度，建議於上線前確認以下事項：

- [ ] **權限與儲存位置**：活頁簿存放於受限之 SharePoint / OneDrive 群組，僅限獲授權 HR 人員存取。
- [ ] **欄位清洗**：貼入 `RawExport` 前已移除薪資、評語、警告及健康／休假細節等非追蹤必需欄位。
- [ ] **通訊錄對應**：若啟用 Power Automate 自動催辦，確認以 `Employee_ID` / `Reviewer_ID` 查詢內部通訊錄並設有冷卻期（`reminder_cooldown_days`）。
- [ ] **保留與銷毀**：評核週期結束及歸檔完成後，按機構資料保留政策刪除臨時追蹤表與匯出檔。
- [ ] **法務與私隱覆核**：依實際適用法域（如香港 PDPO 第 486 章、GDPR 或內地 PIPL）完成內部覆核。

---

## 5. English Summary | 英文摘要

`EnterpriseDemo-AppraisalTracker` (`Demo-Form-AT01`, v1.1.0) is a **deterministic, rule-based** Excel and schema reference template for tracking multi-step appraisal workflows using **100% synthetic data** (`seed = 42`).

- **Out of Scope (AI Regulations)**: Because the core template contains no machine learning, generative AI, or automated scoring models, the **EU AI Act**, **ISO/IEC 42001:2023**, and **CAC AI service rules** are **not applicable** to this template. Separate organizational AI governance policies apply only if users optionally invoke Microsoft 365 Copilot to assist with formatting or drafting.
- **Data Protection & InfoSec (Conditional)**: **Hong Kong PDPO (Cap. 486)**, **GDPR**, and **Mainland China PIPL** do not apply to the synthetic demo files in this repository, but become applicable (depending on employee jurisdiction) if an organization adapts the template for real employee records.
- **Reference Standards**: Structural controls in the template—including data minimization (`additionalProperties: false`), deterministic state-machine rules (`C01–C03`), and pre-reminder data-quality checks—align conceptually with baseline **ISO/IEC 27001** and **ISO/IEC 27701** practices. Organizations deploying this pattern with live data remain responsible for access control, retention, and statutory compliance.

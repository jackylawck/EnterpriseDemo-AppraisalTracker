# 運作流程 | Tracking Workflow (`Demo-Form-AT01`・`v1.1.1`)

本文件說明 `EnterpriseDemo-AppraisalTracker` 的標準 3 步追蹤流程、`ActionList_ByEmployee` 欄位契約與資料檢核邏輯，適用於年度績效評核期間的進度監察與催辦安排。

## `ActionList_ByEmployee` 欄位契約 | Downstream Worksheet Contract

`flows/reminder-flow.sample.json` 以 `ActionList_ByEmployee` 作為讀取來源，該工作表必須包含以下欄位（已與 `templates/AppraisalTracker_Template.xlsx` v1.1.1 實際欄位對齊）：

| 欄位名稱 | 來源 / 計算方式 | 用途 |
| :--- | :--- | :--- |
| `Employee_ID` | 連動 `RawExport` | 員工識別碼及 M365 通訊錄查詢鍵（員工階段） |
| `Employee_Name` | 連動 `RawExport` | 受評員工姓名（合成示範用） |
| `Dept` | 連動 `RawExport` | 部門代碼（供 `Summary_ByDept` 彙總） |
| `Reviewer_ID` | 連動 `RawExport` | 評審人識別碼、M365 通訊錄查詢鍵（主管階段）及 `Summary_ByManager` 統計鍵 |
| `Reviewer_Name` | 連動 `RawExport` | 評審人姓名（合成示範用） |
| `Reviewer_Type` | 連動 `RawExport` | `Line Manager` / `Cross-Dept` / `Exec` / `HR` |
| `Cycle_Status` | 連動 `RawExport` | `Active` / `Exempt` / `Pending`（預設 v1.1.1 僅統計 `Active`） |
| `Status_Flag` | 3 步狀態機公式 | `① 待員工自評`、`② 待主管評分`、`③ 待員工確認`、`3/3 完成`、`⚠ 狀態矛盾` |
| `Days_Overdue` | 公式（依 `As-of Date`） | 當前卡關階段之逾期日數（未逾期為 `0`） |
| `SLA_Status` | 公式（依門檻 `7` 日） | `Not Due` / `Due Soon` / `Overdue` / `Completed` / `Check Data` / `N/A` |
| `Last_Reminder_Date` | HR 人工或 Flow 回寫 | 上次發送提醒日期（用於冷卻期防重複催辦） |
| `Follow_Up_Owner` | HR 選填（下拉驗證） | 內部跟進負責人（例如 `HRBP-1`、`HR Admin`） |

*(工作表另保留 `SelfReview_Done`、`ManagerRating_Done`、`EmployeeAck_Done`、`Current_DueDate` 及 `Follow_Up_Target` 欄位以供核對。)*

## 流程步驟

1. **資料匯入（`RawExport`）**  
   將 HRIS、Microsoft Forms 或 SharePoint Lists 匯出的當期記錄貼入 `RawExport`（Excel Table：`tbl_RawExport`）。欄位格式與條件式必填規則詳見 `schemas/raw-export.schema.json`。  
   *欄位邊界說明*：僅保留與流程狀態相關的欄位；跟進紀錄欄（`Last_Reminder_Date`、`Follow_Up_Owner`）設於 `ActionList_ByEmployee`，不寫回 `RawExport`。

2. **前置資料品質檢查（`Data_Quality_Check`）**  
   自動檢查並標示以下異常項目，建議 HR 先修正原始資料再進行催辦：
   - 重複的 `Employee_ID`
   - 空白的 `Dept`、`Reviewer_ID`、`Reviewer_Name` 或 `Reviewer_Type`（後三項針對 `Active`）
   - 非 `Active / Exempt / Pending` 的無效 `Cycle_Status`
   - `Active` 個案缺失或格式錯誤的階段截止日期（`DueDate`）
   - 非布林值（`TRUE` / `FALSE`）的狀態欄位（針對 `Active`）
   - **狀態矛盾**：依 `schemas/workflow-rules.schema.json` 定義的 `C01–C03` 規則攔截前置未完成但後置已完成的記錄

3. **狀態判斷與 SLA 計算（`ActionList_ByEmployee`）**  
   預設僅針對 `Cycle_Status = Active` 的員工執行 3 步狀態機判斷，並依當前卡關階段對應的截止日計算逾期日數與 `SLA_Status`。如出現 `⚠ 狀態矛盾` 或 `Active` 記錄缺少有效日期，統一標示為 `Check Data`。

4. **異常分流與低滋擾催辦**
   - **異常僅通知 HR**：`Status_Flag == '⚠ 狀態矛盾'` 或 `SLA_Status == 'Check Data'` 的記錄只會彙整通知 HR 覆核，**不會**進入員工或主管催辦清單。
   - **管理層大盤（`Summary_ByDept`）**：按部門檢視 `Active` 人數、完成率、各階段分佈與 SLA 風險。
   - **評審人待辦（`Summary_ByManager`）**：以 `Reviewer_ID` 統計，支援按 `Reviewer_Type` 篩選；將「待員工自評」與「待主管評分」分開列示，避免誤算主管延誤。
   - **點對點催辦（`ActionList_ByEmployee`）**：僅針對 `SLA_Status` 為 `Due Soon` 或 `Overdue`、**且**非 `⚠ 狀態矛盾`／非 `Check Data`、**且**距離 `Last_Reminder_Date` 已達冷卻日數（預設 `7` 日）的個案發送提醒。

5. **流程結束與銜接**  
   當期所有 `Active` 記錄達到 `3/3 完成` 後，可將已核實的評核結果轉交下一階段的評級校準與調薪流程（參考專案：[`EnterpriseDemo-MeritCalibration`](https://github.com/jackylawck/EnterpriseDemo-MeritCalibration)）。

## 使用限制與說明

- 本範本僅使用合成示範資料，不處理或保留真實個人識別資料。
- 本範本並非 HRIS 替代品，亦不處理評分公平性校準或調薪計算。
- `flows/reminder-flow.sample.json` 為**不可直接匯入的流程示意檔（Pseudo-definition）**；實際自動化通知需視機構現有 Microsoft 365 授權、通訊錄查詢方式（依 `Employee_ID` / `Reviewer_ID` 對應）與內部私隱政策調整。
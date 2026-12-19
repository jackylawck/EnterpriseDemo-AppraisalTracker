# Security Policy | 安全與資料邊界說明

- **Repository / 專案名稱**：`EnterpriseDemo-AppraisalTracker`
- **Reference Form Code / 參考表單編號**：`Demo-Form-AT01`
- **Version / 版本**：`v1.1.1`

## 1. 示範資料聲明 | Synthetic Data Only

- 本儲存庫內所有工作表（`templates/AppraisalTracker_Template.xlsx`）、JSON Schema 範例與流程示意檔（`flows/reminder-flow.sample.json`）均僅採用合成示範資料（`seed = 42` 生成 50 筆合成記錄、通用部門代碼、`@companydemo.com` 及 `demo-tenant.sharepoint.com` 佔位符）。
- 本專案不包含亦不要求上傳任何真實員工姓名、身分證明編號、薪資、考績評語、紀律處分記錄或內部系統憑證。

## 2. 部署與使用注意 | Deployment Precautions

如機構參考本範本於內部 Microsoft 365 環境處理真實評核進度資料，建議先行評估：

1. **存取權限控制**：將活頁簿存放於受權限限制的 SharePoint / OneDrive 位置，僅開放予獲授權的人力資源人員查閱。
2. **資料最小化**：遵循 `schemas/raw-export.schema.json` 原則，於進度追蹤檔內僅保留流程狀態所需欄位，避免混入薪資、警告或健康／休假細節等敏感資料。
3. **保存期限**：評核週期結束及完成歸檔後，依機構資料保留政策清理臨時匯出檔與催辦工作表。

## 3. 漏洞與異常回報 | Reporting Issues

如發現文件、公式邏輯或 Schema 定義有誤，或發現意外混入任何疑似敏感資訊，請透過 GitHub Repository Issues 回報，或直接聯繫儲存庫維護者協助修正。請勿於公開 Issue 中貼上真實個人資料或內部系統截圖。
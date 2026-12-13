# 2026-12-13 本機連線檢查

- 分別顯示 OpenCode CLI、OpenChamber 與其後端版本，Azure DevOps 標為未測試。
- 可從本機 OpenChamber 取得工作階段摘要與去重後的模型清單。
- 實測 OpenChamber 2.10.0 與 OpenCode 2.5.1。連線檢查沒有執行模型推論或 Azure 操作。

## OpenCode 2.x 相容

- 整合診斷路由，優先讀取 OpenChamber 清單，無法取得時改用 CLI。
- 加入 Windows 的 @opencode/cli 安裝路徑、2.x 獨立執行與停用模型目錄下載的選項。
- 加入 Azure 工作項目路由，建立前必須確認，同一個服務一次只能建立一張卡。

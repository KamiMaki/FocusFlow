# 檢查 OpenCode 和 OpenChamber

啟動本機 OpenChamber，確認可以開啟 http://127.0.0.1:5678 ，再從 FocusFlow 的設定檢查連線。

- OpenCode CLI 顯示版本，代表 FocusFlow 可以執行這個命令。若找不到，請確認系統路徑，或在啟動 FocusFlow 前設定 OPENCODE_BIN_PATH 指向執行檔。
- OpenChamber 顯示兩個版本，依序是網頁服務與其管理的 OpenCode 後端。若後端尚未就緒，稍候再試。若顯示需要登入，FocusFlow 無法代用瀏覽器的登入資訊。
- Azure DevOps 顯示「未測試」是預期結果。檢查連線不會連到 Azure、開卡、提交文件或呼叫模型。

即使顯示已連線，在公司內網仍需選用可由本機 OpenCode 存取的模型。看到模型名稱只代表它出現在清單中。

## 會話與模型清單

FocusFlow 先查詢 OpenChamber。若清單無法讀取，會改用本機 OpenCode CLI。兩者的工作階段或模型設定可能不同，若看不到預期項目，請檢查 OpenChamber 的連線，再重新讀取。若 OpenChamber 正常回傳空清單，FocusFlow 會保留該結果。

核對目的地與卡片內容後才勾選建立確認。若建立後遇到逾時，請先到 Board 查詢，避免重複送出。

# 連接本機 OpenCode

1. 在執行 FocusFlow 的電腦確認 `opencode --version` 和 `opencode models` 可用。此版本以 OpenCode 1.2.15 驗證。
2. 執行 `npm run dev`，用瀏覽器打開終端機顯示的 localhost 網址。
3. 進入設定，點「載入本機模型清單」，選擇已完成登入的模型。也能直接輸入 `provider/model`。清空模型欄位即可停用文字生成。
4. 使用 AI 前，檢查即將送出的內容。模型供應商可能會收到文字並收費，OpenCode 也會在本機留下名為 FocusFlow 的新對話。

## 為什麼看不到 OpenChamber 的紀錄？

對話清單只讀取同一個本機 OpenCode 資料庫內最近 50 筆未封存的主對話。OpenChamber 若使用其他帳號、WSL、容器或遠端服務，資料可能在另一個資料庫。可在終端機執行 `opencode db path` 確認本機資料位置。

關聯只會保留對話標題、目錄與編號。對話內容、程式碼與檔案不會自動匯入。

## 如果無法連線

- 從執行 FocusFlow 的電腦操作，使用 localhost 或 127.0.0.1。
- 安裝 OpenCode 後請重啟開發伺服器。Windows 如使用非標準安裝路徑，可把 `OPENCODE_BIN_PATH` 設為原生 opencode.exe 的完整路徑。
- 若生成逾時，請先檢查登入與模型權限，再縮短內容重試。一次只能處理一筆生成要求。

# 推送核對與 CI 查詢

## 這次改了什麼

新增 server/delivery.js、server/delivery.test.js，修改 server/opencode.js 抽出 sameOrigin 及 generateText。vite.config.js 將 deliveryAPI() 掛在 /api/delivery。未刪除舊模組。

## 為什麼這樣做

OpenCode 以無工具權限的文字模式產生指定 SHA 與目標分支的 Git 指令。服務端只接受精確相符的回覆，以 execFile 執行固定參數。模型無權決定額外選項、遠端、分支或程式。

## 怎麼運作的

~~~text
POST /push → 同源檢查 → inspect → 全數同意、報告雜湊與工作區核對
                              → generateText → 核對唯一指令
                              → origin 推送網址 → ls-remote → 再次 inspect
                              → git push 指定 SHA 到指定 refs/heads/*

POST /ci   → 同源檢查 → 本機設定 → inspect → origin 對應的 HTTPS 服務
                              → Build 清單 → 篩選指定分支、SHA、管線與儲存庫
~~~

POST /push 的 JSON 需要 repo、taskId、head、branch、remote、approved、model、reportDigest 與 confirmed=true。approved 為全部完整 SHA。reportDigest 為 JSON.stringify(report) 的 SHA-256 小寫十六進位值，使用 UTF-8。若回傳 502，先查遠端再決定是否重試。

## 怎麼使用

內網選配使用 [Microsoft Build 清單 API](https://learn.microsoft.com/en-us/rest/api/azure/devops/build/builds/list?view=azure-devops-rest-7.1)。依伺服器支援版本、專案 URL、管線定義編號、儲存庫 GUID 和 origin 推送網址填寫。可新增多個網址，每個網址對應一條管線。

~~~powershell
$env:FOCUSFLOW_CI_PROJECTS = @{
  "https://ado.intra/tfs/DefaultCollection/Orders/_git/Orders" = @{
    projectUrl = "https://ado.intra/tfs/DefaultCollection/Orders"
    repositoryId = "替換為儲存庫 GUID"
    definition = 42
    apiVersion = "7.1"
    tokenFile = "C:/Private/ci-readonly.txt"
  }
} | ConvertTo-Json -Compress
npm run dev
~~~

使用公司核准的唯讀建置權杖，存放於專案及網頁服務根目錄之外，僅允許執行帳號讀取。請勿將密碼、權杖或檔案內容加入 Git。POST /ci 指定 repo、taskId、head、branch 與 remote，未設定時回報 disabled。

## 注意事項

- 未實際推送或測試 Azure，內網部署前須驗證權限、API 版本和 CI 設定。每次只檢查最近 100 筆符合條件的建置，找不到時顯示等待。未支援合併產生的另一個 SHA。
- 分支白名單字元為 ASCII 英數、下劃線、斜線、點和連字號，第一字須為英數或下劃線。僅限制同一行程的同時請求。遠端可能在核對後變更，Git 仍會拒絕非快轉推送。
- 只操作可信任的本機專案、Git 設定與掛鉤。沿用 Git 憑證，不跳過 pre-push。保留公司分支政策，未代為啟動任何建置。

### 儲存紀錄的核對

掛載時注入同步的 readWorkspace，例如 deliveryAPI({readWorkspace: () => JSON.parse(fs.readFileSync(DATA_FILE, "utf8"))})。推送前從最新檔案讀取任務綁定路徑、報告摘要、同意清單、驗收時間及目標。模型回覆後和最後執行 Git 前各再核對一次。缺少讀取函式或同意被撤銷時，會停止本次推送。

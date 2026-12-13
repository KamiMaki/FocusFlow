# Azure DevOps 工作項目

## 這次改了什麼

- 新增 server/azure.js 與 server/azure.test.js，處理設定來源、輸入驗證、MCP stdio 與結果核對。
- 新增 src/Azure.jsx、src/azure.css 與 src/Azure.test.jsx，提供設定、單一任務的開卡表單與連結狀態。
- server/opencode.js 提供本機路由，src/Assistant.jsx 共用請求與模型草稿元件。

## 為什麼這樣做

模型只負責選用的文字草稿。實際開卡需由使用者確認，並由後端限定可呼叫的工具及欄位。使用 OpenCode 已設定的本機程式，避免模型自行組出卡號或推測連結。FocusFlow 不需要額外儲存 Azure 權杖。

## 怎麼運作的

~~~text
任務 → AzureDialog ──選填草稿──→ Generate → OpenCode 模型
          │
          └─使用者確認→ POST /api/opencode/azure
                           ↓
                       azureWorkItem → OpenCode 全域設定
                           ↓
                    受限 Node.js 子程序 → MCP stdio → Azure DevOps
                           ↓
                 核對工作項目 → updateTask → task.boardLink
~~~

OpenCode v2 用 api --standalone GET /api/config 讀取全域設定，舊版用 debug config。FocusFlow 依伺服器名稱解析啟用的 local 項目，另啟獨立 MCP 程序，無需啟用 OpenChamber 的寫入功能。MCP 需支援下列工具與欄位。

| 工具 | 契約 |
| --- | --- |
| wit_create_work_item | project、workItemType、fields。fields 為含 name、value 的陣列，含 System.Title 與選填的 System.Description。描述中的 HTML 會轉義。 |
| wit_get_work_item | id，若輸入結構提供 project 也一併傳入。 |

每次開卡請求至多呼叫一次建立工具，回傳值須含 id 和同集合的工作項目 REST url。再用查詢工具核對卡號、網址、System.TeamProject、System.Title、System.State。新建時額外比對指定類型與標題。只儲存核對過的連結、卡號、專案、狀態、標題、核對時間與該次目的地設定。

## 怎麼使用

內網 Azure DevOps Server 需要公司核准且相容上述工具的轉接程式。管理員先將轉接程式安裝到固定路徑，完成內部集合與帳號授權，並在 OpenCode 全域設定配置相同的命令。以下為 v2 的 MCP 設定片段，實際路徑與參數依公司安裝調整。

~~~json
{
  "mcp": {
    "servers": {
      "ado": {
        "type": "local",
        "command": ["node", "C:/company/azure-mcp/index.js"]
      }
    }
  }
}
~~~

同一個 PowerShell 工作階段啟動 FocusFlow 前，先指定允許的本機程式與集合。

~~~powershell
$env:FOCUSFLOW_AZURE_MCP_ENTRY = 'C:/company/azure-mcp/index.js'
$env:FOCUSFLOW_AZURE_COLLECTION = 'https://ado.intra/tfs/DefaultCollection'
npm run dev
~~~

兩項變數只用來驗證本機程式與允許的集合。轉接程式本身必須另外設定為同一集合，並在無外網的環境可完成授權。設定檔與程式目錄只允許信任的管理者修改。使用者可依 [操作指南](../usage/azure.md) 指定預設專案與類型。

## 注意事項

- 未指定內網程式時，只接受可由程式定位到的全域安裝 @azure-devops/mcp，並比對其組織參數與 https://dev.azure.com/ 下的組織網址。不會執行 npx 或安裝套件。內網請使用上方明確指定程式的方式。
- 不支援遠端 MCP、互動式登入、任意 Shell 命令或僅在個別 repo 載入的設定。各工具需回傳完整資料，僅有文字摘要無法驗證。
- 工作項目狀態採手動刷新，沒有輪詢或雙向寫入。每個任務保留一個連結，開卡待核對期間保存 pending 標記。標記無法提供跨裝置或跨視窗的交易保證。
- 本機僅檢查輸入處理與畫面等程式邏輯。未連接 Azure、未實際開卡。部署前仍需在公司確認轉接程式、網路政策、模型供應商及實際工具回傳格式。

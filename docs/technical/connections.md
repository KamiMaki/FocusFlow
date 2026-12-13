# 本機服務診斷

## 這次改了什麼

新增 `server/connections.js` 與 `server/connections.test.js`，包含本機唯讀診斷及工作階段、模型清單轉換。新增三份 connections 文件，分別說明使用、設計與變更。

## 為什麼這樣做

OpenChamber 可自行管理 OpenCode。CLI 背景服務狀態無法代表網頁後端是否正常，因此兩者分別檢查。版本回應也無法證明模型或 Azure 授權可用。

## 怎麼運作的

```text
checkConnections ┬─ runCLI --version
                 └─ 127.0.0.1:5678/health → /api/info
chamberSessions ─── 127.0.0.1:5678/api/session?limit=50
chamberModels   ─── 127.0.0.1:5678/api/model
```

每個 HTTP 請求最多三秒，不跟隨重新導向，不轉發瀏覽器憑證。診斷只傳回檢查狀態與版本字串。另行讀取清單時，只保留未封存主會話的識別碼、標題與目錄，或模型的 provider/model 識別碼。

## 怎麼使用

```js
import { checkConnections } from "./server/connections.js";
import { runCLI } from "./server/opencode.js";
const { opencode, openchamber } = await checkConnections(runCLI);
```

## 注意事項

僅支援固定 5678 埠的本機服務。會話只取第一頁，最多 50 筆。Azure 狀態固定為未測試。工作階段標題與目錄可能包含內部資訊，請勿寫入記錄檔。

## OpenCode 2.x 與清單備援

修改 `server/opencode.js`、`server/opencode.test.js` 及 `server/connections.js`。OpenCode 2.x 取消舊版 db 命令，因此透過獨立服務讀取相同格式的資料。

```text
GET /api/opencode/connections → checkConnections
GET /api/opencode/{models,sessions} → OpenChamber → 失敗時檢查 CLI 版本
  ├─ 2.x → api --standalone GET → 與 OpenChamber 共用欄位篩選
  └─ 1.2 以上的 1.x → models 或固定的 db 查詢
POST /api/opencode/generate → 檢查 CLI 版本 → run → 僅回傳文字事件
```

```js
const { sessions } = await fetch("/api/opencode/sessions").then(r => r.json());
```

2.x 的 run 也加上 --standalone。設定 OPENCODE_DISABLE_MODELS_FETCH=1 停用模型目錄下載。模型實際推論仍取決於本機所選 provider 的連線位置，內網環境請使用核准的服務。

## 工作項目路由

`server/opencode.js` 加入 `POST /api/opencode/azure → azureWorkItem(body, run) → { item }`，沿用本機來源、JSON 與大小限制。僅在使用者勾選確認且請求含有布林值 `confirmed: true` 時允許建立，並在該伺服器實例內限制同時建立一張卡。此限制無法排除跨實例或先後送出的重複請求。診斷與清單路由不呼叫工作項目操作。

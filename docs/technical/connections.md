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

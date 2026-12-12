# OpenCode 整合

## 這次改了什麼

- 修改 `vite.config.js`，在開發、預覽伺服器掛載 `/api/opencode`。
- 新增 `server/opencode.js` 與 `server/opencode.test.js`，處理本機 HTTP 路由、CLI 執行與模擬測試。
- 新增本文件、`docs/usage/opencode.md`、`docs/changelog/2026-12-12-opencode.md`。

## 為什麼這樣做

由 Node 執行已有的 OpenCode，沿用使用者的供應商設定。瀏覽器只需要選擇模型，無須取得 API 金鑰。跨專案關聯使用固定的唯讀 SQL 查詢，避免傳回完整對話。

## 怎麼運作的

```text
瀏覽器 → Vite → openCodeAPI → runCLI → OpenCode
  GET  /models   → models → 模型 ID 清單
  GET  /sessions → db SELECT → 最近主對話的識別碼、標題與目錄
  POST /generate → run --agent focusflow-text --format json → 文字
```

檢查本機來源與 Host，生成另須正確的 Origin、JSON、模型與非空文字。子行程使用 execFile，在獨立暫存目錄執行，提示透過 stdin 傳入。子行程設定停用分享、停用專案設定，並為專用代理設定一步與拒絕所有工具。僅取回 text 事件，遇到 error 或無文字則回報失敗。

## 怎麼使用

在同源頁面呼叫。以下生成範例會使用指定模型，可能產生費用。

```js
const { models } = await fetch("/api/opencode/models").then(r => r.json())
const { sessions } = await fetch("/api/opencode/sessions").then(r => r.json())
async function generate(model, prompt) {
  const response = await fetch("/api/opencode/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt }),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error)
  return result.text
}
```

執行 `npm test -- server/opencode.test.js` 可驗證路由，不會呼叫付費模型。

## 注意事項

- 生成支援 1.2 以上的 1.x，升級前須核對 [OpenCode 權限格式](https://opencode.ai/docs/permissions/)、[1.2.15 run 的事件格式](https://github.com/anomalyco/opencode/blob/v1.2.15/packages/opencode/src/cli/cmd/run.ts) 與 session 表結構。
- 本機 OpenCode 仍會讀取全域設定、外掛與認證，應使用可信的安裝環境。代理權限不能隔離全域外掛。產生的對話會保存在本機 OpenCode。
- JSON 上限為 64,000 個 UTF-16 單位。一般 CLI 指令逾時為 20 秒，生成為 120 秒。單次輸出緩衝上限為 1 MiB。每個伺服器只允許一筆進行中的生成。
- 僅有靜態 dist 頁面時無法使用後端。若要預覽，先建置再執行 `npm run preview`。

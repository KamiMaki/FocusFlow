# FocusFlow 工作區與資料保存

## 這次改了什麼

- 新增 `src/{Queue,Icon,Lake,History,Settings}.jsx`、`src/dashboard.css`、`public/focusflow.svg` 及 `e2e/flow.mjs`。
- 調整 `src/App.jsx`、`src/styles.css`、`index.html`、`src/{model,logic,api}.js` 與相應測試、`vite.config.js`、`package.json`、lockfile 和 .gitignore。保留原始資料檔。
- 表單、分類與提醒見 [規劃](planning.md)，模型與對話整合見 [OpenCode](opencode.md)，文字產生與報表見 [報表](reports.md)。

## 為什麼這樣做

收件只需要一句話，分類和計畫可以稍後補。首頁只顯示一項計時工作，把清單拆成任務與收件匣兩個分頁。湖景使用固定座標的 SVG，時鐘更新時不重建風景。生成文字只進草稿，採用前可修改。

## 怎麼運作的

```text
App ─┬─ Queue / Forms → capture、promote、updateTask
     ├─ Assistant → 本機 OpenCode → 手動確認的步驟或報表建議
     ├─ 計時與提醒 → model.transition → logic.applyRollover → History
     └─ createSaver → PUT /api/data → 暫存檔 → focusflow.json
```

切換任務和跨日時先結算工時。完成視窗用 silent 暫停，避免虛增中斷。步驟保存 done 和 completedAt。artifacts 是字串陣列，只有 HTTP(S) 網址渲染成外部連結。每日快照保留這些欄位。

每次寫入都比對磁碟 rev，成功後伺服器產生 UUID，透過 X-FocusFlow-Rev 告知序列化存檔佇列。之後的請求以最後確認版本送出。409 會停止背景寫入，畫面保留未存變更並可下載 JSON。備份用於保留內容，不直接拿來當下一次 PUT 的版本。

## 怎麼使用

```js
import { createIdea, transition } from "./src/model.js"
const idea = createIdea("回覆測試結果", "none", "", data)
const inbox = transition(data, {type:"capture", idea})
const next = transition(inbox, {
  type:"promote", id:idea.id, steps:[{text:"核對結果", done:false}],
  artifacts:["https://example.org/report"]
})
```

data 為 normalizeData 輸出。執行 `npm run test:coverage` 檢查 JS 核心與後端模組，另以 `npm run test:ui` 驗證 Chrome 操作流程。測試攔截資料和模型要求，使用獨立記憶體資料。最後執行 `npm run build`。

## 注意事項

本機單人服務請只綁定回送位址。整份 JSON 寫入成本隨歷史量增加，備份也包含私人內容。版本檢查針對同一服務的分頁，未提供多程序鎖或內容合併。若手動更換資料請先關閉所有分頁與服務。桌面提醒依賴瀏覽器運行及權限。

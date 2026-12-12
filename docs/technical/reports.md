# 報表與規劃助手

## 這次改了什麼

新增 `src/Assistant.jsx`、`src/assistant.css`、`src/reports.js`、`src/reports.test.js`，以及本篇、使用指南和變更日誌。

## 為什麼這樣做

報表統計留在本機，確保模型停用或離線也能產出報表。AI 僅在按下按鈕後執行，回傳純文字供使用者修改。

## 怎麼運作的

```text
model.liveFocusSeconds → logic.computeToday ─┐
data.history ────────────────────────────────┴→ buildReport → Reports → 剪貼簿 / Markdown
ModelSettings → settings.model → Generate → /api/opencode/generate → 編輯區
SessionPicker → Planner → planSteps → promote / updateTask → 本機任務
```

週報按本地日期找出週一至今的日快照，依任務識別碼合併每日工時與最近狀態。編輯時凍結快照，避免計時器覆寫草稿。規劃器將非空行建立為未完成步驟，接在原有步驟後。

## 怎麼使用

```js
import { buildReport, planSteps } from "./src/reports.js";
const report = buildReport(data, Date.now(), "week"); // data 已由 normalizeData 正規化
const steps = planSteps("確認日期\n寄出邀請");
```

用 `npm test -- src/reports.test.js` 驗證工時、週界線與步驟轉換。

## 注意事項

- 週報呈現本週至今。未完成的歷史任務也會在待跟進列出。
- 草稿只存在元件內，切換期間或離開會捨棄。AI 回覆需自行確認。
- 對話清單只使用本機 OpenCode 的摘要資料，沒有同步訊息或附件。

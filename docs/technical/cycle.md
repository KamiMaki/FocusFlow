# 開發階段與計時統計

## 這次改了什麼

- 新增 `src/cycle.js` 與 `src/cycle.test.js`，提供純函式和時間邊界測試。
- 新增 `src/Cycle.jsx` 與 `src/cycle.css`，提供 Cycle 任務操作列與 CycleStats 統計頁。
- 修改 `src/App.jsx` 以呈現元件，並在 `src/model.js` 完成任務時結束週期。舊任務不需要遷移，直到首次啟用才增加 cycle 欄位。

## 為什麼這樣做

AI 執行時，工程師可以處理其他工作。以階段起訖計算流程經過時間，另從計時器取差值計算專注，能同時呈現等待成本與實際投入，並避免將未推送的任務列為已交付。

## 怎麼運作的

```text
App → Cycle → moveCycle → updateTask → task.cycle.entries
     完成任務 → commitFocus → finishCycle → closedAt
當日任務＋歷史快照＋即時專注 → cycleRows → CycleStats → 專案篩選與歷程
```

每一筆 entry 保存 stage、at、focusSec，切換階段時補上 until 與 endFocusSec。起訖時間是 Unix 毫秒，專注值為任務累計秒數。moveCycle 對相同階段重複操作不追加事件。改回先前階段會建立新區間，保留重做歷程。只有 push 階段能轉為 delivered，這時同時寫入 closedAt 和 deliveredAt。一般完成只結束區間。

資料來源以 task.id 合併，日期從今日至過往。歷程只用最新快照，工時加總各日 totalSec，再將即時秒數加到唯一當前任務。專案以任務最新歸屬為準。停留時間以區間兩端相減，開放區間使用現在時間。已重新啟用的工作以最後一次確認交付為準。

## 怎麼使用

```js
import { moveCycle, finishCycle, cycleRows } from "./src/cycle.js"

const first = moveCycle(undefined, "plan", 1000, 0)
const review = moveCycle(first, "review", 61000, 45)
const closed = finishCycle(review, 121000, 65)
const tasks = [{ id: 1, title: "調整報表", project: "Web", cycle: closed, totalSec: 65 }]
const [row] = cycleRows({ tasks, history: [] }, 131000)
// row.elapsed 為 120 秒，row.focus 為 65 秒，未確認交付
```

執行 `npm test -- src/cycle.test.js` 驗證階段切換、跨日累計與交付條件。

## 注意事項

- 時間來自本機時鐘，離線、休眠及未切換階段的時間仍計入經過時間。若系統時間向後調整，階段區間最短為零秒。
- 只記錄使用者的階段選擇，未整合 Git 操作或 OpenCode 執行完成事件。
- 每次統計掃描每日任務快照，成本隨歷史筆數增加。舊任務未啟用開發流程前的專注不會追溯歸入階段。

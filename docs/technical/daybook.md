# 開工與收工

## 這次改了什麼
新增 src/daybook.js、src/daybook.test.js、src/Daybook.jsx、src/daybook.css、e2e/daybook.mjs。修改 src/model.js、src/App.jsx、src/History.jsx、package.json。無刪除。

## 為什麼這樣做
讓使用者下次打開時能接續手上的工作，避免把平行等待的工作列為當下可做的任務。

## 怎麼運作的
```text
history + tasks + timer → daybook → Morning / Closing
Closing → dayNote → dayNotes[本地日期] → History / 下次開工
```
摘要沿用清單排序，同級保留原順序。先排逾期、今日到期、待驗收、上次投入、高優先，再取前三筆。以 computeToday 計算已入帳和計時中的工時。確認收工會先暫停運作中的計時，並用 closedAt 標記。收工欄位在本機 JSON 儲存，無需模型。

## 怎麼使用
```js
import { daybook } from "./src/daybook.js";
const { priorities, previous } = daybook(data, Date.now());
```
執行 `node e2e/daybook.mjs` 驗證工作切換、收工暫停、重載及回顧。

## 注意事項
舊資料沒有精確停工點時，從仍可執行的歷史工作中優先選當前項目，再取投入最多者。每日一筆，修改同日紀錄會沿用原欄位。摘要不會在背景呼叫 OpenCode。

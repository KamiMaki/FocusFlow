# 規劃教練

## 這次改了什麼
新增 src/coach.js、src/coach.test.js、e2e/coach.mjs。修改 src/Thinking.jsx、src/thinking.js、src/thinking.css。未移除檔案。

## 為什麼這樣做
在規劃時直接提示投入落差。人工專注時數與 AI 等待分開，降低未經確認分享舊案細節的風險。

## 怎麼運作的
```text
experience → coach → Thinking 計畫版本
                     ↓ 人工送出
                  discuss → OpenCode → task.thoughts
```
本機沿用相似案例去重及跨日累加。少於三件只給通用建議。低於中位數 75% 提醒偏短，高於中位數 125% 和可用 P80 兩者較大值提醒檢查範圍。P80 需滿十件。教練使用獨立提示，不帶既有對話、已確認的其他版本或個案文字。非同步討論保留輸入中的其他問題。

## 怎麼使用
```js
import { coach } from "./src/coach.js";
const result = coach(task, memory, "先驗收訂單建立", "25", false);
console.log(result.status, result.tip);
```
以 `node e2e/coach.mjs` 驗證模擬 OpenCode 請求和保留草稿。

## 注意事項
上下各四分之一是產品啟發式門檻，並非統計信賴區間。模型可能自行推斷數字，採納前應檢查。

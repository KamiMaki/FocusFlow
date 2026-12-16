# 每日時間軸
## 這次改了什麼
修改 src/model.js、src/logic.js、src/History.jsx。新增 src/FocusTimeline.jsx、src/timeline.js、src/timeline.css、src/timeline.test.js、e2e/timeline.mjs。無刪除。

## 為什麼這樣做
每日總秒數無法還原暫停和並行。保留每次開始至暫停或結算的起訖，沿用原本計時總額。

## 怎麼運作的
~~~text
model.recordSpan → task.focusSpans → logic.applyRollover → history
History → FocusTimeline → timeline(day, data, now) → 四軌與明細
~~~
暫停或結算只記錄運行中的計時，跨日重設當日區間。計時未停時畫面加入當前區間，審查階段依交集切割。AI 等待按選取日裁切，排序後用最晚結束時間去除重疊。

## 怎麼使用
~~~js
import {timeline} from "./src/timeline.js";
const {rows} = timeline(data.history[0], data, Date.now());
console.log(rows.map(row=>row.seconds));
~~~

## 注意事項
未補造缺少時間戳記的歷史資料。分類採每日快照內任務的類別。AI 等待是經過時間，無法代表模型執行時間。依本機時區顯示。時段保存在本機資料內，會隨計時次數增加。

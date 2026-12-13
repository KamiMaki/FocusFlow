# 並行等待與單一專注計時

## 這次改了什麼

新增 src/Parallel.jsx 與 src/parallel.css。修改 src/Cycle.jsx、src/model.js、src/model.test.js，將開發階段與計時切換整合到同一個 transition。

## 為什麼這樣做

每個任務本來就保存自己的開發階段，直接從這些紀錄取得等待清單可以避免新增一份需要同步、跨日結轉的資料。人只同時專注在一件事，多個等待則可重疊。

## 怎麼運作的

~~~text
Cycle → cycleStage → moveCycle → 等待或交付時暫停專注
Parallel → isWaiting → 依等待起點排序
         → reviewWaiting → select → start → cycleStage(code)
完成任務 → nextTaskId → 優先選擇未等待的任務
~~~

切換任務使用 select 先把舊計時存回任務。若接續同一件工作，計時器保留先前已投入的時間。start 在啟動前以同一時間戳記結束等待，記下當時的累計專注秒數。按鈕的確認狀態綁定目前任務與計時起點，避免沿用其他計時的確認。

## 怎麼使用

~~~js
send({type:"cycleStage", id:data.currentId, stage:"waiting"})
const waiting = data.tasks.filter(isWaiting)
if (waiting.length) send({type:"reviewWaiting", id:waiting[0].id})
~~~

測試可執行 npm test -- src/model.test.js src/cycle.test.js。

## 注意事項

等待清單只包含未完成且最近開發階段仍在等待的任務。多件任務的等待時間可重疊，累計值可能超過一天。階段由使用者手動切換，不輪詢開發工具。

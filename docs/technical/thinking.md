# 任務討論、計畫與拆分

## 這次改了什麼
新增 src/Thinking.jsx、src/thinking.css、src/thinking.js 和 src/thinking.test.js。沿用 Assistant.jsx 的受限文字介面與 model.js 的任務資料，不需要新資料庫或移除舊欄位。

## 為什麼這樣做
每張卡對應一次開發週期。討論、交接版本與實作步驟用途不同，因此個別保存。預設 25 分鐘不能充當過去的實際投入。

## 怎麼運作的
```text
Thinking → discuss → request(generate) → 以任務與問題 ID 找回原討論
         → saveVersion → task.planVersions → confirmedPlanId → 交接
         → splitPreview → 人工確認 → splitCycles → transition → tasks
歷史快照 + 當日紀錄 → experience → 同專案案例及實際秒數
```
按 ID 聚合跨日專注秒數，任務內容取最新快照，以標籤或短關鍵字匹配。每件投入四捨五入到分鐘後，採中位數與最近秩 P80。討論在記憶體中排隊，請求回來時以 send({type:"tick"}) 取得最新資料，局部更新同一張卡。

## 怎麼使用
```jsx
<Thinking task={task} data={data} send={send} now={now} />
```
使用 node node_modules/vitest/vitest.mjs run src/thinking.test.js 驗證公開行為。

## 注意事項
切換畫面可接收回覆，重載或關閉瀏覽器會中斷未完成請求，保留問題供重送。模型只收到預覽內容，未啟用執行工具。歷史比對為文字規則，未比對語意或程式複雜度。進入實作、已驗收或已有審查資料時禁止拆分。

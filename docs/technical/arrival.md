# 驗收到達提示

## 這次改了什麼

- 新增 src/arrival.js、src/arrival.test.js，負責過濾、回應驗證、錯誤分類與時間顯示。
- 修改 src/Studio.jsx，新增 src/arrival.css，提供檢查狀態、提醒及切換確認。src/App.jsx 傳入安靜狀態。
- 新增 e2e/arrival.mjs，透過本機模擬驗證操作。沒有刪除檔案或更動儲存格式。

## 為什麼這樣做

背景工作完成時，使用者可能還在輸入或為其他任務計時。把報告放入佇列，將切換工作的決定留給使用者。

## 怎麼運作的

~~~
App → ReviewWatcher → waitingReports → checkArrival → review/inspect
           ↑                                ↓
           └─ Ready 手動刷新       最新任務核對 → reviewReady → 待我驗收
~~~

首次載入約一秒後開始，每輪結束再等三十秒。以任務、程式庫及交付時間識別這輪等待。收到回應再查一次最新狀態，驗證任務、最後提交與發佈時間，排除已退回的版本。錯誤僅在本次檢查狀態保存。操作「檢查報告」不會觸發獨立的 CI 輪詢。

## 怎麼使用

~~~jsx
<ReviewWatcher data={data} send={send} quiet={quiet}>
  <Ready data={data} send={send} open={open} />
</ReviewWatcher>
~~~

~~~sh
npx vitest run src/arrival.test.js
node e2e/arrival.mjs
~~~

## 注意事項

僅檢查已連接的等待中任務。循序檢查能避免大量並行讀取，但整輪耗時取決於所有任務。執行中重按不會啟動另一輪。提示只存在當前頁面，靜音期間不補播。瀏覽器測試需已安裝 Chrome，資料及報告 API 都由測試攔截。

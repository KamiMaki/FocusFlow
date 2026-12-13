# 前端定期報表

## 這次改了什麼
新增 src/Insights.jsx、src/insights.css、src/insights.js 及 src/insights.test.js。沿用既有 send、文件庫及 OpenCode 請求，沒有修改既有報表格式。

## 為什麼這樣做
排程由使用者選擇，數字版優先保存在本機。AI 只收到彙總，不自動上傳任務內容。將結果納入文件庫，可直接用原本的編輯、標籤與搜尋流程。

## 怎麼運作的

```text
App 的 now → Insights → dueDraft → makeDraft → data.documents
                                                       ↑
                                request(generate) → 核對草稿版本
```

讀取 settings.autoInsights，依本機日期與週期排程。以日期及週期寫入 insightKey，含已封存文件，避免反覆新增。每十秒最多一份，處理中不重入。跨日分片以 task.id 彙總，取最新驗收調整，對等待區間裁切。模型 ID 有變動時暫停模型分析。文字回來後核對文件 ID、原文、更新時間及封存狀態。

## 怎麼使用
```jsx
<Insights data={data} send={send} now={now} visible={view === "reports"}/>
```
保持掛載，只有設定面板依 visible 切換。測試用 node node_modules/vitest/vitest.mjs run src/insights.test.js。

## 注意事項
同時使用多分頁仍受共用儲存的版本衝突限制。沒有安裝背景服務，瀏覽器休眠會延遲。補產用現有每日快照。等候 AI 合計可能包含平行區間，不應加進人工專注時數。排程分工以週一至週五為準，未扣公司假日。

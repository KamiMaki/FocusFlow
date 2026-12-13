# 專案看板技術說明

## 這次改了什麼

新增 src/Board.jsx、src/board.css、src/board.js 及 src/board.test.js。沿用專案、任務、計時與開發階段紀錄。原始資料檔和歷史快照不需重建。

## 為什麼這樣做

以任務 ID 取最新狀態，避免跨日結轉膨脹總數。任務勾選、專案手動欄位與 Azure 工作項目分開儲存，避免拖曳卡片觸發外部更新。頁面使用本機樣式與圖示，無需 CDN。

## 怎麼運作的

~~~text
App → Board → projectRows → 專案分組、計數、判斷狀態 → 四欄卡片
         ├─ 拖曳或選單 → updateStatus → send(patch) → 本機資料
         ├─ 專案名稱 → onOpenProject(project)
         └─ Azure 按鈕 → onConnect(project)
~~~

projectRows 依今天任務、由新至舊的 history 掃描。相同任務保留最新狀態，但曾有工時就保留進度證據。只顯示 data.projects 列出的專案。未結束的 cycle 取最後一段，等候與待確認只計未完成任務。目標日期早於本機今日才算逾期。手動欄位由 data.projectStatus 的專案名稱索引，選 auto 即移除覆寫。Azure 狀態由 data.boardLinks 的工作項目編號與 state 呈現。

## 怎麼使用

~~~js
import { projectRows, updateStatus } from "./src/board.js"

const cards = projectRows(data, Date.now())
const patch = updateStatus(data, "商店", "review")
if (patch) send({type:"patch", patch})
~~~

狀態鍵為 todo、doing、review、done。API 也接受 auto 恢復自動模式。執行 npm test -- src/board.test.js 驗證彙總、切換與復原。

## 注意事項

掃描成本隨歷史任務筆數增加，React 以資料物件及本機日期快取結果。缺少 ID 的舊快照無法可靠地跨日去重。已歸檔的任務依快照所存的專案名分組，若曾改名或重新使用名稱，歷史統計需留意名稱差異。完成度依任務件數計算，不以工時或子步驟加權。Azure 狀態不是持續即時串流。

專案更名與移除由 src/model.js 的 transition 同步處理 projectStatus 與 boardLinks，測試見 src/model.test.js。移除專案時清除關聯以保留「未分類」原有設定。

# 桌面工作區整合

## 這次改了什麼

- 新增 src/ordering.js、src/ordering.test.js、src/queue.css、src/Search.jsx。修改 src/App.jsx、src/Icon.jsx、src/Queue.jsx、src/Forms.jsx、src/Settings.jsx、src/dashboard.css、src/styles.css、src/forms.css。
- 修改 src/model.js 與 src/model.test.js 管理專案、類別和任務結案。src/Assistant.jsx、src/reports.js、src/reports.test.js 新增計畫轉階段、等待時間與報表保存。
- 開發階段及專案統計見 [cycle](cycle.md)，文件索引、預覽、版本與測試見 [library](library.md)。文件庫現在也接受 initialProject、initialId，提供工作報表類型。
- 從 vite.config.js 抽出 server/body.js，新增 server/body.test.js。package.json 把 e2e/workspace.mjs 加入現有瀏覽器測試。未移除既有資料檔。

## 為什麼這樣做

把畫面選擇、清單優先度與計時歸屬分開。新增任務、搜尋及日期變化不會更動 currentId。清單與完成動作共用排序，避免使用者看到的下一件和實際選中項目不一致。專案用既有名稱欄位維持相容。跨區搜尋與報表沿用本機資料，只有明確要求生成才送交 OpenCode。

## 怎麼運作的

~~~text
App
 ├─ Queue / Search → orderedTasks → select → transition
 ├─ Forms / Settings → registerOptions → projects / kinds
 ├─ Cycle / Planner → moveCycle → task.cycle → CycleStats
 ├─ Library / Search → findDocuments → 文件編輯器
 └─ Reports → buildReport → 儲存副本 → documents
                         ↓
       createSaver → PUT → readBody → rev 檢查 → JSON
~~~

orderedTasks 建立新陣列，固定當前項目，依狀態中的 taskSort 比較其餘項目。手動模式依 id 交換可見項目，保留隱藏項目。完成時先結算專注工時，封閉最後一個階段，再以更新後的 tasks 取首項。篩選條件是檢視狀態，沒有改動工作清單。

專案修改對 tasks、ideas、documents 一起映射。移除後退回未分類。自訂類別只改 tasks、ideas，移除後退回工作。歷史快照保留當時名稱。開發統計採同一任務最新版本，不重複統計跨日快照。報表把每段 waiting 和本地日或週起點到目前時間的區間取交集。

## 怎麼使用

~~~js
import { orderedTasks } from "./src/ordering.js"
import { transition } from "./src/model.js"
const ranked = transition(data, {type:"settings",patch:{taskSort:"smart"}})
const next = orderedTasks(ranked).find(t=>t.id!==ranked.currentId)
const updated = transition(ranked, {type:"renameProject", oldName:"網站",name:"商城"})
~~~

data 使用 normalizeData 的輸出。執行 npm run test:coverage、npm run test:ui 及 npm run build。瀏覽器測試用 Chrome 攔截 API，分別驗證基本操作與開發、文件、跨區搜尋。核心覆蓋率統計 src 和 server 內 .js 模組，不含 JSX。

## 注意事項

- 搜尋只掃描本機資料，不含封存、已完成或歷史快照。大量文件會增加搜尋和全檔 JSON 儲存負擔。HTTP 讀取先設定 UTF-8 解碼以保留分段字元。
- 開發週期由階段事件界定，離線時間亦計入經過時間。等待可能重疊，不能視為人工工時。未確認交付時不計入平均交付週期。
- Ctrl + K 與 Ctrl + Shift + K 僅在本頁有效。AI、報表及文件草稿的留存規則見 [使用指南](../usage/workspace.md)。

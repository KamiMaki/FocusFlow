# 專案看板

## 這次改了什麼

- 修改 src/board.js、src/board.test.js、src/Board.jsx、src/board.css，取消手動欄位和專案卡，改以專案分組。
- 修改 src/model.js、src/model.test.js，支援歷史任務的看板歸屬。修改 src/App.jsx、src/Icon.jsx、src/Queue.jsx，加入導覽與篩選。新增 src/workspace.css 統一介面。
- 新增 e2e/board.mjs 並更新 package.json。整合 src/Azure.jsx 與 src/Parallel.jsx。沒有刪除使用者資料。

## 為什麼這樣做

開工、等待與交付已記在任務上。依這些事件分組，不必維護另一組看板狀態。遠端卡號只屬於任務。

## 怎麼運作的

```text
今日任務 → orderedTasks → projectRows ← 歷史完成記錄及投入時間
                              ↓
                          Board → Group → WorkItemButton → AzureDialog
                              ↓
                      App.navigate → Queue.initialProject
```

先掃當日再掃由新到舊的歷史記錄，依 id 去重，歷史未結案項目只提供過往投入的判定。歷史快照的 boardProject 對應目前專案，project 保留原值。群組只在資料或日期改變時重新計算。切換專案檢視不觸發 select，因此不會重設計時器。

## 怎麼使用

```js
import { projectRows } from "./src/board.js";
const [row] = projectRows({projects:["商店"],tasks:[{id:1, project:"商店",title:"驗收"}],history:[]});
console.log(row.planned.length, row.percent); // 1 0
```

驗證使用 `node e2e/board.mjs`。環境變數 PREVIEW=1 可把桌面預覽寫入 .omc。

## 注意事項

掃描歷史成本與總快照任務數成正比，排序只作用於當前任務。舊資料曾改名而沒有對應紀錄時，無法推斷原本的專案。開發等待狀態由使用者切換，Azure 以最近核對結果為準。

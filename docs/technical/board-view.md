# 專案看板檢視

## 這次改了什麼

- 修改 `src/model.js`、`src/model.test.js`，維護專案名稱對應的釘選和收折偏好。
- 修改 `src/board.js`、`src/board.test.js`，計算可驗收項目和各狀態的任務數。
- 修改 `src/Board.jsx`，新增 `src/board-view.css`，呈現篩選、展開、釘選、收折與返回狀態。
- 修改 `e2e/board.mjs`，驗證收合專案、篩選進行中、新增任務之後的任務可見性。新增時要以儲存的 `folded` 判斷是否展開，因為篩選期間畫面上的 `hidden` 一律為假。

## 為什麼這樣做

篩選只改變可見任務。先算專案總數和完成率，再挑出要顯示的任務，避免只看逾期時誤以為專案進度倒退。

## 怎麼運作的

```text
model.js 任務、歷史與 settings
          ↓
board.js projectRows ← ordering.js 排序、reviewFlow.js 驗收判斷
          ↓
board.js boardView ← 專案名稱、篩選、當日時間
          ↓
Board.jsx + board-view.css → Studio
```

每次以完整專案欄位計算符合名稱的各類任務數，再套用單一狀態篩選。釘選優先，同組保持原專案順序。待驗收須有本專案對應儲存庫的有效報告，等候 AI 中的任務不列入。

## 怎麼使用

```js
import { boardView, projectRows } from "./board.js";
const now = Date.now();
const rows = projectRows(data, now);
const { matches, counts } = boardView(rows, "訂單", "ready", now);
```

## 注意事項

`settings.boardPins` 和 `settings.boardFolded` 儲存專案名稱陣列。從看板開啟 Studio 時，搜尋、篩選和展開組別寫入同分頁的 `sessionStorage`，看板掛載後清除。瀏覽器停用儲存時仍可開啟任務，但無法還原檢視。此功能不查詢 Azure。

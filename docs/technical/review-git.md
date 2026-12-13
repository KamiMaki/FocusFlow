# 本機 Git 驗收介面

## 這次改了什麼

新增 `server/review.js` 及 `server/review.test.js`。透過 `reviewAPI()` 提供本機 HTTP 介面，另輸出 `validateReport(report, taskId)` 與 `inspect(repo, taskId)` 給本機自檢及交付流程使用。

## 為什麼這樣做

模型負責解釋修改，Git 提供實際證據。報告可保留歷史版本，送出前仍須以新讀取的 HEAD、遠端與核准內容重新比對。

## 怎麼運作的

```text
同源 POST → reviewAPI → Git 根目錄核對 → 固定任務目錄
  /inspect → cycle.json → validateReport → git log → 逐筆 numstat、HEAD、分支、origin、工作區狀態
  /diff    → cycle.json → validateReport → git log → 指定父子 commit 的 git diff
  /html    → review.html → 回傳 JSON 文字，交給隔離預覽
```

任務編號允許 1–128 個英數、底線、連字號。報告固定於 `.focusflow/reviews/<taskId>/`，子目錄與檔案不得是連結。連續性按最末 SHA 回溯，逐一核對父節點，從而排除遺漏、重複、合併、順序錯誤。變更檔名使用 NUL 切分，不合併重新命名。二進位檔案的增減行數為 null。只呈現已去除憑證與查詢字串的單一 origin 推送網址。

## 怎麼使用

```js
import { inspect } from "./server/review.js";
const result = await inspect(process.cwd(), "card-123");
console.log(result.head === result.report.units.at(-1).sha, result.clean);
```

在 Vite 中將 `reviewAPI()` 掛到 `/api/review`。三條路由接收 JSON 的 repo 和 taskId，/diff 額外要求該報告中的完整 sha。測試用 `node node_modules/vitest/vitest.mjs run server/review.test.js`。

## 注意事項

只供信任的本機儲存庫使用。Git 本身可有本機設定與過濾器。API 禁止外部 diff、textconv、網路協定與 shell 字串，沒有推送功能。報告、HTML 與單次 Git 輸出分別限 1、2、4 MiB。超限回傳 413，不截斷。缺少檔案回傳 404。檔案更新期間可能暫時格式錯誤，建議先寫入暫存後更名。HTML 內容未經信任，呼叫者須在無腳本及封鎖外連的沙箱顯示。

/inspect 的 publishedAt 是讀取 cycle.json 的同一檔案控制代碼回傳的 mtimeMs。可用於辨識舊報告和估算就緒時間。複製、觸碰檔案或系統時鐘變動會影響可信度，此值不代表 AI 實際執行時間。

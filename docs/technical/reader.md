# 驗收閱讀位置

## 這次改了什麼

新增 src/readerPosition.js、src/readerPosition.test.js。修改 src/Review.jsx、src/review.css。沒有刪除既有檔案。

## 為什麼這樣做

閱讀與同意是兩種不同的動作。只需在同一分頁接續閱讀，使用 sessionStorage 可避免將捲動事件寫回工作資料，亦不必保存報告原文。

## 怎麼運作的

~~~text
review/inspect → openReader → sessionStorage
                    ↓
                 Report → Unit → Patch
                            ↓
               離開提交或 pagehide → save
~~~

以 taskId 找出同一任務的閱讀位置。repo、HEAD、分支、remote 及完整報告組成 SHA-256 摘要。摘要相同且提交仍存在時才還原。記錄只含摘要、提交編號、頁面與每個檔案的數值座標及顯示選項，不包含原始碼、檔名、提交說明與核准狀態。

Unit 在上次開啟的檔案及差異載入後才用 useLayoutEffect 還原捲動，避免頁面過短導致瀏覽器自動截短偏移量。相同提交內採用實際畫面上的檔案順序。

## 怎麼使用

~~~js
import { openReader } from "./src/readerPosition.js";
const reader = await openReader({ repo, head, remote, branch, report });
const sha = reader.current ?? report.units[0].sha;
const current = reader.position(sha);
reader.save(sha, { ...current, wrap: true });
~~~

執行 node node_modules/vitest/vitest.mjs run src/readerPosition.test.js 可檢查任務隔離、內容改版失效、儲存降級及鍵盤操作。

## 注意事項

同一任務只保留最近一份報告的位置。螢幕縮放、視窗高度改變可能讓同一座標落在不同程式碼附近。若沒有 Web Crypto、瀏覽器封鎖儲存或額度不足，仍可在目前審查畫面切換提交，但跨頁還原可能無效。

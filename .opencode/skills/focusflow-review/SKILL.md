---
name: focusflow-review
description: Close a FocusFlow development cycle with a verified, plain Traditional Chinese explanation for each Git commit, review.html and cycle.json. Use for FocusFlow handoffs, changes sent for acceptance or review revisions. Never push or mark approved.
---

# FocusFlow 逐筆驗收

一張任務卡是一個 cycle。開始前取得 FocusFlow 交接文字中的 taskId、驗收條件與本輪開始前的完整 base SHA。若交接中未指定 base，開始寫程式之前先記下 git rev-parse HEAD。已經開發完卻不確定邊界時先確認。退回修正沿用原 base，保留前面的提交。

先列出能分開驗收的目標。若需要多個可獨立交付的成果，先建議拆卡並等確認。每個小改動用一筆單純的 commit 表達，連同相關測試。不要為了整理報告重寫 Git 歷史。

## 只講這次需要知道的事

依序讀取 base..HEAD 的完整 commit、git diff 與測試結果。每個 commit 對應一個 unit，包含測試與文件提交。先說以前的具體困擾，再說現在的行為。用繁體中文和日常用語，標題一行、每個回答一至兩句。解釋需要注意的條件及後果，勿只複述檔名。focus 列出本次最該先看的真實檔案相對路徑。不可虛構測試、時間或結果，不要傳出密碼或機密內容。

下面是 JSON 形狀範例，實際輸出需換成真實值。風險沒有就填空陣列。測試狀態限 passed、failed、skipped，沒跑時 name 寫明原因。不得替使用者表示已批准。

~~~json
{
 "version":1,"taskId":"FF-142","base":"完整起點 SHA",
 "summary":"付款超時後再按一次，只會扣一次款。","why":"先前網路慢時重送，可能建立兩筆訂單。",
 "tests":[{"name":"同一交易連續送兩次，只建立一筆訂單","result":"passed"}],
 "risks":["尚未在正式金流驗證"],
 "units":[{"sha":"完整提交 SHA","title":"辨認同一筆付款","what":"重送時沿用第一次的交易編號。","why":"銀行就能辨識這是重試，避免重複扣款。","focus":["src/payment.ts"]}]
}
~~~

## 固定輸出

使用 Git 根目錄作為工作目錄。將草稿寫到 repo 外暫存 JSON 檔。以本技能目錄下的腳本發布，命令中的腳本路徑、任務 ID 和草稿路徑須換成實值，含空格時使用引號。

~~~text
node "<skill-directory>/scripts/publish.mjs" "FF-142" "<temporary-draft.json>"
~~~

腳本會查 Git、檢查必填區塊、產生靜態 HTML，再發布 .focusflow/reviews/<taskId>/cycle.json。失敗時修正後重新驗證，不可假稱交件。請讓使用者將 /.focusflow/reviews/ 加入本機 Git 排除設定，避免報告成為下一筆提交。不要 commit 報告。

回覆只需摘要、待留意的一件事與檔案位置。可配合既有 HTML 報告習慣，保留這套驗證與固定產物。不要推送、修改 CI 或自行合併。

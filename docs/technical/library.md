# 文件庫架構

## 這次改了什麼

- 新增 src/Library.jsx、src/library.css，提供搜尋清單、編輯器、專案選擇、封存與還原、Markdown 匯出和 AI 預覽。
- 新增 src/library.js、src/library.test.js，負責搜尋、顯示標題、驗證預覽及版本交換。
- 修改 src/Assistant.jsx，匯出既有 Generate 元件，沿用 OpenCode 模型設定、送出提示與錯誤處理。
- App.jsx 掛載 Library。任務與文件共用 projects，專案改名和移除由 model.js 統一處理。無需刪除或重建舊檔案。

## 為什麼這樣做

貼上資料時讓使用者能先輸入內文。文件以獨立資料保存，跨日和完成任務都不會封存文件。AI 產生過程可能很慢，回傳文字也可能改動測試資料，所以預覽需要明確採用。

## 怎麼運作的

~~~text
App → Library → findDocuments → 最近更新清單
       └─ Editor → patch.documents → transition → createSaver → JSON
            └─ Formatting → Generate → /api/opencode/generate
                 └─ 本地預覽 → applyFormatting → 明確採用才送出 patch
~~~

data.documents 缺少時以空陣列顯示。每份文件有 id、title、project、kind、tags、body、createdAt、updatedAt，時間以 Unix 毫秒表示。archived 控制封存與唯讀。新增專案和填入文件的 project 共用一次 patch。全文搜尋涵蓋標題、內文、標籤、類型和專案，所有關鍵字都要出現。編輯器以文件 ID 為 React key，換文件就卸載舊預覽。提交模型時取當下的內文和類型，回傳後比對來源再讓使用者採用。套用首版時寫入 original，每次採用時寫入 previous。還原會交換 previous 和 body。

## 怎麼使用

~~~js
import { findDocuments, applyFormatting } from "./src/library.js"

const [doc] = findDocuments(data.documents || [], {
  project: "網站", kind: "測試案例", query: "#回歸 OTP"
})
if (doc) {
  const proposal = {id:doc.id, source:doc.body, kind:doc.kind, text:"## 測試案例"}
  const candidate = applyFormatting(doc, proposal)
  // candidate 為 null 時禁止採用，其餘情況仍需使用者確認。
}
~~~

執行 npm test -- src/library.test.js 可檢查跨欄位搜尋、排序、預覽版本衝突與還原。

## 注意事項

- 全文檢索在瀏覽器內進行。每次儲存寫入整份 JSON，文件及保留的版本愈大，搜尋和存檔耗時愈長。
- original 和 previous 均為全文，僅保留首次排版前及上次採用前內容，無逐次輸入的版本歷史。預覽、封存與備份可能含有敏感內文。
- 生成請求的 JSON 上限為 64,000 UTF-16 單位，包含指令與轉義。模型送出資料不包含標題、標籤和專案欄位，但內文本身可能帶有這些資料。詳見 [OpenCode 限制](opencode.md)。
- 畫面以 textarea 顯示 Markdown 原始碼，不解析或執行其中的 HTML。

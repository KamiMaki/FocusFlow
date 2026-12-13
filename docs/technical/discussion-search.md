# 搜尋過去的討論與計畫

## 這次改了什麼
全域搜尋可直接開啟歷次 AI 討論與已儲存的計畫，保留當前工作的計時。

修改 src/Search.jsx、src/App.jsx、src/Studio.jsx、src/Thinking.jsx、src/dashboard.css、e2e/calm.mjs。 無刪除檔案。

## 為什麼這樣做
避免查找一次舊決策就打斷目前工時。

## 怎麼運作的
```text
Search → openStudio → Studio → Thinking → 展開命中內容
```
分詞後比對任務、專案與內文，至少一詞須出現在討論或計畫內。依時間排列歷史命中，用任務與條目識別碼定位，掛載時展開 details 並捲到該段。

## 怎麼使用
```jsx
openStudio(task, "plan", {view:"ask", id:turn.id})
```
使用 `node e2e/calm.mjs` 執行隔離情境。

## 注意事項
包含已完成任務的歷史。搜尋在本機線性掃描，未收錄未儲存的計畫草稿。

# 專注場景與下一步草稿

## 這次改了什麼
加入雪峰、湖光、素紙和柔和動態開關。每件任務分開保存未送出的下一步。

新增 src/Scenery.jsx、src/scenery.css、e2e/calm.mjs。修改 src/App.jsx、src/Settings.jsx、package.json。 無刪除檔案。

## 為什麼這樣做
降低背景刺激，讓臨時切換工作時不必重新打字。

## 怎麼運作的
```text
Settings → settings → App → Scenery
輸入 → updateTask → task.stepDraft → 儲存佇列
```
場景共用日夜色票。雪峰使用內嵌 SVG，漸層識別碼由 useId 隔離。新增步驟時同一個更新會寫入清單並清空草稿。

## 怎麼使用
```jsx
<Scenery scene="summit" />
```
使用 `node e2e/calm.mjs` 執行隔離情境。

## 注意事項
僅保留每件任務最後一份草稿。場景動畫尊重系統減少動態偏好。

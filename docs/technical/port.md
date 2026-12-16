# 本機預設埠
## 這次改了什麼
修改 vite.config.js、README.md，新增 server/port.test.js。
## 為什麼這樣做
讓開發與預覽共用書籤。
## 怎麼運作的
```text
dev / preview → vite.config.js → localhost:777 → 本機 API
```
保留 Vite 的命令列覆寫。
## 怎麼使用
```sh
npm run dev
```
## 注意事項
若埠已被占用，請以啟動訊息為準。瀏覽器權限依網址分開設定。

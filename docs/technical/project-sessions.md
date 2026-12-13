# 專案路徑與 OpenChamber 會話

## 這次改了什麼

新增 src/ProjectSessions.jsx、src/projectSessions.js、src/projectSessions.test.js 及 src/sessions.css。沿用 src/Assistant.jsx 的 request 和現有本機會話清單。

## 為什麼這樣做

工作目錄比對可減少人工尋找對話的時間。工作目錄只當作候選條件，使用者仍自行決定任務要綁定哪個會話。

## 怎麼運作的

```text
data.projectRepos[project] ← task.repo 優先
               ↓
ProjectSessions → request("sessions") → /api/opencode/sessions
               ↓
 matchingSessions → 目錄邊界、ID 去重 → OpenChamber 連結
               ↓
 updateTask → task.session
```

變更 repo 只更新路徑，取消任務覆寫會恢復使用專案值。目錄或任務變更時重新建立清單，丟棄先前未完成的請求結果。標題、ID 與目錄來自會話摘要，不會下載對話全文。

## 怎麼使用

```jsx
import {ProjectSessions} from "./ProjectSessions.jsx";
<ProjectSessions data={data} send={send} project={name} />
<ProjectSessions data={data} send={send} task={task} />
```

## 注意事項

一個專案一個主要路徑，任務可覆寫。Windows 磁碟機路徑忽略大小寫，POSIX 路徑保留。為避免誤列大量無關對話，拒絕磁碟根目錄、相對路徑、.git 與網路分享路徑。前端只檢查字串格式，是否為實際 Git 根目錄由後端讀取報告時驗證。開啟連結固定指向 127.0.0.1 的 5678 埠，CLI 備援清單若來自不同資料庫，該對話可能無法在 OpenChamber 開啟。

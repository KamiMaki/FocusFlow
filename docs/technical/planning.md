# 規劃欄位與提醒

## 這次改了什麼

- 新增 `src/Forms.jsx` 與 `src/forms.css`，從 `src/App.jsx` 抽出兩種表單並共用規劃欄位。
- 修改 `src/model.js` 與 `src/model.test.js`，加入相容舊資料的欄位、想法編輯、轉換、任務提醒與測試。無刪除資料檔。

## 為什麼這樣做

快速記錄只需要一句話。分類、標籤與時間稍後再補，沿用相同資料格式，轉為任務時就不需要重新輸入。提醒與目標日期分開儲存，關閉提醒仍可追蹤期限。

## 怎麼運作的

```text
TaskForm / CaptureForm
  └─ PlanningFields → readPlanning → onSave
      └─ App → transition → 本機 JSON
                   ├─ promote → addTask → 記錄來源與步驟
                   └─ dueTasks / dueIdeas → 畫面及桌面提醒
```

`normalizeData` 將缺少的類別和優先度補為「工作」和「中」。未知的建立、完成時間保留 null。新紀錄的時間使用 Unix 毫秒，目標日則以本地 YYYY-MM-DD 比對。`notifiedAt` 供桌面通知去重，`dismissedAt` 讓已處理的提醒不再列出。排程改變時會重設兩個欄位。

## 怎麼使用

```js
import { transition, dueTasks } from "./src/model.js";

function plan(data, ideaId, now) {
  const next = transition(data, {
    type: "promote",
    id: ideaId,
    steps: [{ text: "確認交付日期", done: false }],
  }, now);
  const due = dueTasks(next, now);
  return { next, due };
}
```

新增任務時用 `{ type: "addTask", title, kind, priority, tags, targetDate, remindAt }`。編輯想法使用 `{ type: "ideaSchedule", id, patch: idea }`。任務的 `taskSnooze`、`taskDismiss` 和 `taskNotified` 接受單一 id 或 ids 陣列。

## 注意事項

到期查詢逐項掃描現有清單，成本與項目數成正比。指定時間或休息提醒優先於目標日。休息提醒只屬於想法。重新開啟項目會清除其完成時間。頁面未開啟時不會推播。

# 逐筆驗收與工作區

## 這次改了什麼

- 新增 .opencode/skills/focusflow-review/SKILL.md、scripts/publish.mjs 與 server/publish.test.js。修改 .gitignore 排除本機報告。
- 新增 src/Studio.jsx、Review.jsx、reviewFlow.js、reviewFlow.test.js、review.css、paper.css 和 e2e/review.mjs。
- 修改 src/App.jsx、Board.jsx、Queue.jsx、Thinking.jsx、Cycle.jsx、board.js、cycle.js、model.js、model.test.js，串接驗收、計時與工作區。修改 vite.config.js、package.json、e2e/flow.mjs、e2e/workspace.mjs、e2e/board.mjs。
- Git 查核、發版、會話、估時及自動報表另見 [Git](review-git.md)、[推送](delivery.md)、[會話](project-sessions.md)、[思考](thinking.md)、[報表](insights.md)。沒有刪除使用者資料。

## 為什麼這樣做

提示詞無法保證每次產出固定區塊。由腳本驗證完整提交與欄位，UI 以固定順序組版。Git 接口獨立重算差異與檔案，避免 AI 漏列實際改動。只有遠端操作需要最後一次明確確認。首頁顯示接下來可處理的事，全量清單保留編輯與排序能力。

## 怎麼運作的

~~~text
Thinking → 計畫版本 → Handoff → OpenChamber
                                  ↓
              focusflow-review → publish.mjs → cycle.json + review.html
                                                  ↓
ReviewWatcher → review/inspect → model.reviewReady → Ready
Studio → Review → review/diff → saveReview → reviewHistory
                       ↓
            delivery/push → reviewDelivered → delivery/ci → reviewCi
~~~

前端以 repo、branch、remote、HEAD 和序列化報告識別同一次確認。送出時對該報告計算 SHA-256，後端會再次讀取本機已儲存任務和 Git。只允許固定參數推送。儲存狀態未完成時不能點最後確認。HTML 以 inert template 解析，僅重建允許的元素和文字，移除全部原始屬性。背景輪詢不會自動推送。

## 怎麼使用

在目標 Git 根目錄執行，草稿範例見 [SKILL.md](../../.opencode/skills/focusflow-review/SKILL.md)。

~~~powershell
node "$HOME/.config/opencode/skills/focusflow-review/scripts/publish.mjs" FF-142 "$env:TEMP/draft.json"
~~~

~~~js
import { inspect } from "./server/review.js";
const result = await inspect("D:/repos/shop", "FF-142");
console.log(result.report.units.length, result.clean);
~~~

執行 `node e2e/review.mjs` 建立隔離 Git repo，驗證兩筆提交及 stale HEAD。測試透過 Chrome 攔下 delivery 請求，不使用真實遠端。使用 PREVIEW=1 可輸出明暗預覽至 .omc。

## 注意事項

- 使用本機可信任 repo。首版限 SHA-1、單親線性提交、每輪最多 40 筆。發布腳本只處理最終報告，不修改提交或遠端。資料夾須可寫。二進位檔須另外人工驗收。
- 工作區前端開啟期間才輪詢。報告檔案時間可能因複製或手動編輯而變動。已交付回合不會重播所有歷史 Git 狀態，歷史確認記錄不等於完整報告備份。
- 直接在任務頁查看差異不會搶走其他任務的專注計時。請從待驗收區啟動計時。公司部署須另行核對模型、Git 權限與 CI 設定。

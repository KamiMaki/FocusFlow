import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { defaultData } from "../src/seed.js";

const server = await createServer({
  server: { host: "127.0.0.1", port: 5401 },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
  });
  page.setDefaultTimeout(3500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let state = { ...defaultData(), settings: { model: "test/mock" } };
  await page.route("**/api/data", (route) => {
    if (route.request().method() !== "GET")
      state = route.request().postDataJSON();
    return route.fulfill({ json: state });
  });
  const projects = [
    "訂單服務",
    "會員中心",
    "庫存同步",
    "內部工具",
    "帳務報表",
    "商品搜尋",
  ];
  state.projects.push(...projects);
  state.currentId = "1";
  state.settings.theme = "light";
  const tasks = [
    "整理訂單 API 測試案例",
    "檢查會員權限",
    "補齊庫存事件",
    "規劃發版工具",
    "核對月報",
    "調整搜尋結果",
    "訂單狀態遷移",
    "會員登入測試",
  ];
  state.tasks = tasks.map((title, i) => ({
    id: String(i + 1),
    title,
    project: projects[i % 6],
    done: [5, 6, 7].includes(i),
    estimateMin: 30,
    totalSec: i === 0 ? 600 : 0,
    steps: [],
    cycle:
      i === 0 || i === 3 || i > 4
        ? undefined
        : {
            entries: [
              {
                stage: ["", "waiting", "waiting", "plan", "code"][i],
                at: Date.now() - i * 901000,
                focusSec: 0,
              },
            ],
          },
  }));
  await page.route("**/api/opencode/connections", (r) =>
    r.fulfill({
      json: {
        opencode: { ok: true, message: "CLI 2.5.1" },
        openchamber: { ok: false, message: "服務尚未啟動" },
      },
    }),
  );
  state.tasks[0].steps = [{ text: "核對付款重送規則" }, { text: "補回歸測試" }];
  state.tasks[0].thoughts = [
    {
      id: "t1",
      at: Date.now(),
      question: "如何重送",
      answer: "使用冪等鍵防止重複扣款",
    },
  ];
  state.tasks[0].thoughts.push({
    id: "t2",
    question: "再想一下",
    answer: "已確認",
    at: Date.now(),
  });
  state.tasks[1].planVersions = [
    { id: "v1", at: Date.now(), text: "覆核例外名單" },
  ];
  await page.goto(server.resolvedUrls.local[0], { timeout: 20000 });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const shot = async (name) => {
    if (process.env.PREVIEW)
      await page.screenshot({
        path: ".omc/" + name + ".png",
        animations: "disabled",
      });
  };
  await click("偏好設定");
  for (const name of ["素紙", "湖光", "雪峰"]) {
    await click(name);
    assert.equal(
      await page
        .getByRole("button", { name, exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
  }
  await page.getByLabel("柔和動態").uncheck();
  await click("關閉視窗");
  await page.locator('.focus-card[data-scene="summit"]').waitFor();
  assert.equal(
    await page.locator(".app-shell").getAttribute("data-motion"),
    "still",
  );
  await shot("summit");
  await click("切換藍黑");
  await shot("summit-night");
  await click("專注模式");
  await shot("summit-focus");
  await click("回到總覽");
  const draft = page.getByLabel("新增下一步");
  await draft.fill("接續未完成的步驟");
  await page
    .locator(".task-select")
    .filter({ hasText: "規劃發版工具" })
    .click();
  assert.equal(await draft.inputValue(), "");
  await page
    .locator(".task-select")
    .filter({ hasText: "整理訂單 API 測試案例" })
    .click();
  assert.equal(await draft.inputValue(), "接續未完成的步驟");
  await page.waitForFunction(() =>
    document.querySelector(".save-status")?.textContent.includes("已儲存"),
  );
  await page.reload({ timeout: 20000 });
  assert.equal(await draft.inputValue(), "接續未完成的步驟");
  await draft.press("Enter");
  assert.equal(await draft.inputValue(), "");
  await page.getByText("接續未完成的步驟", { exact: true }).first().waitFor();
  await page.keyboard.press("Control+k");
  await page.getByLabel("工作區搜尋").fill("冪等鍵");
  await page.keyboard.press("Enter");
  await page.getByText("使用冪等鍵防止重複扣款", { exact: true }).waitFor();
  await click("回到工作區");
  await click("開始專注");
  await page.keyboard.press("Control+k");
  await page.getByLabel("工作區搜尋").fill("會員中心 例外名單");
  await page.keyboard.press("Enter");
  await page.getByText("覆核例外名單", { exact: true }).waitFor();
  await click("回到工作區");
  await page
    .locator(".focus-card[data-running=true]")
    .getByText("整理訂單 API 測試案例")
    .waitFor();
  assert.deepEqual(errors, []);
  console.log("Scenes, draft recovery and discussion search passed");
} finally {
  await browser.close();
  await server.close();
}

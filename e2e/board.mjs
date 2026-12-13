import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { defaultData } from "../src/seed.js";

const server = await createServer({
  server: { host: "127.0.0.1", port: 5391 },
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
  await page.goto(server.resolvedUrls.local[0], { timeout: 20000 });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("專案看板");
  const shot = async (name) => {
    if (process.env.PREVIEW)
      await page.screenshot({
        path: ".omc/" + name + ".png",
        animations: "disabled",
      });
  };
  for (const width of [1440, 1280, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await shot("board-" + width);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await click("切換藍黑");
  await shot("board-dark");
  const cols = page.locator(".board-column");
  assert.equal(await cols.count(), 6);
  const order = page.getByRole("region", { name: "訂單服務" });
  assert.match(await order.innerText(), /進行中.*1/s);
  await page.getByLabel("搜尋專案").fill("訂單");
  assert.equal(await cols.count(), 1);
  await click("訂單服務 收合任務");
  await click("進行中 1");
  await click("訂單服務 新增任務");
  await page.getByPlaceholder("例如：完成報告的第一段").fill("更新 API 文件");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "新增任務" })
    .click();
  await order
    .locator(".board-group")
    .last()
    .getByText("更新 API 文件")
    .waitFor();
  await click("訂單服務");
  assert.equal(await page.getByLabel("專案篩選").inputValue(), "訂單服務");
  await page.getByLabel("專案篩選").selectOption("");
  const waiting = page.getByRole("region", { name: "等待 AI" });
  assert.equal(await waiting.locator("article").count(), 2);
  assert.equal(await page.locator(".queue .entry").count(), 3);
  await click("全部待辦");
  assert.equal(await page.locator(".queue .entry").count(), 6);
  await click("接下來");
  await shot("parallel");
  await click("開始專注");
  await waiting.getByRole("button", { name: "開始審查" }).first().click();
  await click("切換並審查");
  await page
    .locator(".focus-title h2")
    .filter({ hasText: "補齊庫存事件" })
    .waitFor();
  assert.equal(await waiting.locator("article").count(), 1);
  await click("專案看板");
  await page
    .getByRole("region", { name: "庫存同步" })
    .getByText("審查程式碼")
    .waitFor();
  await page.reload();
  await page
    .locator(".focus-title h2")
    .filter({ hasText: "補齊庫存事件" })
    .waitFor();
  assert.equal(await waiting.locator("article").count(), 1);
  await click("偏好設定");
  await click("測試本機連線");
  await page.getByText("服務尚未啟動").waitFor();
  await page.keyboard.press("Escape");
  assert.deepEqual(errors, []);
  console.log("Project workspace passed");
} finally {
  await browser.close();
  await server.close();
}

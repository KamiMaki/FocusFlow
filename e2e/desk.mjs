import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { defaultData } from "../src/seed.js";
import { todayKey } from "../src/logic.js";

const server = await createServer({
  server: { host: "127.0.0.1", port: 5464, hmr: false },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 940 },
  });
  page.setDefaultTimeout(5500);
  const date = todayKey();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let state = {
    ...defaultData(),
    activeDate: date,
    currentId: "a",
    settings: { theme: "light" },
    tasks: [
      {
        id: "a",
        title: "確認退貨規則",
        totalSec: 600,
        project: "訂單服務",
        steps: [],
      },
      {
        id: "b",
        title: "核對付款紀錄",
        targetDate: date,
        project: "帳務",
        totalSec: 0,
        steps: [{ text: "檢查入帳時間" }],
      },
      {
        id: "c",
        title: "修正分頁",
        totalSec: 1200,
        done: true,
        project: "帳務",
        steps: [],
      },
    ],
    dayNotes: {
      "2020-01-01": {
        next: "對照昨天的測試單",
        reason: "等測試帳號",
        closedAt: 1,
      },
    },
  };
  await page.route("**/api/data", (r) => {
    if (r.request().method() !== "GET") state = r.request().postDataJSON();
    return r.fulfill({ json: state });
  });
  await page.route("**/api/opencode/**", (r) => r.fulfill({ json: {} }));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const saved = () =>
    page.locator(".save-status").filter({ hasText: "已儲存" }).waitFor();
  await page.goto(server.resolvedUrls.local[0], { timeout: 30000 });
  const shot = async (name) => {
    if (process.env.PREVIEW)
      await page.screenshot({
        path: ".omc/" + name + ".png",
        animations: "disabled",
      });
  };
  await click("使用教學");
  await shot("guide");
  await page.getByLabel("搜尋使用教學").fill("OpenCode");
  await click("模型與連線");
  await click("前往偏好設定");
  await page.getByRole("heading", { name: "偏好設定" }).waitFor();
  await click("關閉視窗");
  await click("工作模式");
  await shot("work-mode");
  assert.equal(await page.locator(".queue").count(), 0);
  await click("專注模式");
  assert.equal(await page.locator(".next-step").count(), 0);
  await click("回到總覽");
  await shot("overview");
  await click("留一句話");
  await page.getByLabel("接續備忘", { exact: true }).fill("比對第 3 筆訂單");
  await page
    .locator(".task-select")
    .filter({ hasText: "核對付款紀錄" })
    .click();
  await page
    .locator(".task-select")
    .filter({ hasText: "確認退貨規則" })
    .click();
  assert.equal(
    await page.getByLabel("接續備忘", { exact: true }).inputValue(),
    "比對第 3 筆訂單",
  );
  await click("完成任務");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "完成任務" })
    .click();
  await click("復原");
  await page.locator(".focus-title").getByText("確認退貨規則").waitFor();
  await saved();
  await click("思考與計畫");
  await page.keyboard.press("F1");
  await click("逐筆驗收與問答");
  await click("前往開啟驗收");
  await page
    .locator('.ff-heading button[aria-pressed="true"]')
    .filter({ hasText: "驗收與交付" })
    .waitFor();
  assert.deepEqual(errors, []);
  console.log("Desk modes, guide, resume and undo passed");
} finally {
  await browser.close();
  await server.close();
}

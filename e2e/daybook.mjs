import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { defaultData } from "../src/seed.js";
import { todayKey } from "../src/logic.js";

const server = await createServer({
  server: { host: "127.0.0.1", port: 5414, hmr: false },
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
  const brief = page.getByRole("region", { name: "開工摘要" });
  await brief.getByText(/對照昨天的測試單/).waitFor();
  assert.equal(
    await brief.locator("button").filter({ hasText: "修正分頁" }).count(),
    0,
  );
  if (process.env.PREVIEW)
    await page.screenshot({ path: ".omc/morning.png", animations: "disabled" });
  await brief.getByRole("button", { name: /核對付款紀錄/ }).click();
  await page.locator(".focus-card").getByText("核對付款紀錄").waitFor();
  await saved();
  await page.reload({ timeout: 30000 });
  await click("開始專注");
  await click("收工整理");
  const dialog = page.getByRole("dialog");
  await dialog.getByText("修正分頁").waitFor();
  await page.getByLabel("未完成的原因").fill("等待確認匯率");
  await page.getByLabel("下次第一步").fill("確認幣別");
  if (process.env.PREVIEW)
    await page.screenshot({
      path: ".omc/close-day.png",
      animations: "disabled",
    });
  await click("暫停計時並收工");
  await saved();
  assert.equal(state.dayNotes[date].next, "確認幣別");
  assert.equal(state.timer.running, false);
  assert.ok(state.dayNotes[date].closedAt);
  await page.reload({ timeout: 30000 });
  await click("查看收工紀錄");
  assert.equal(
    await page.getByLabel("未完成的原因").inputValue(),
    "等待確認匯率",
  );
  await click("關閉視窗");
  await click("回顧");
  await page
    .locator(".day-detail")
    .getByText(/確認幣別/)
    .waitFor();
  assert.deepEqual(errors, []);
  console.log("Daybook UI passed");
} finally {
  await browser.close();
  await server.close();
}

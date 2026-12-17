import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { defaultData } from "../src/seed.js";
import { todayKey } from "../src/logic.js";

const server = await createServer({
  server: { host: "127.0.0.1", port: 5514, hmr: false },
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
    settings: { theme: "light", dailyMinutes: 60 },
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
        estimateMin: 90,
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
  await page
    .getByText(/超出.*分鐘/)
    .first()
    .waitFor();
  await click("安排今天");
  await shot("capacity");
  await page.getByRole("checkbox", { name: /核對付款紀錄/ }).uncheck();
  await click("關閉視窗");
  await saved();
  assert.equal(state.dayNotes[date].choices.b, false);
  const command = async (text) => {
    await page.keyboard.press("Control+k");
    await page.getByLabel("工作區搜尋").fill(">" + text);
    await page.keyboard.press("Enter");
  };
  await command("開始專注");
  await page.getByRole("button", { name: "暫停一下" }).waitFor();
  await command("文件庫");
  await click("新增文件");
  await page.getByLabel("文件標題").fill("查單 SQL");
  await page.locator(".library-editor textarea").first().fill("select 1");
  await click("收藏片段");
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t) => (window.copied = t),
        readText: async () => window.copied,
      },
    }),
  );
  await command("複製 查單");
  await page.getByText("已複製片段").waitFor();
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    "select 1",
  );
  await page.keyboard.press("Control+k");
  await page.getByLabel("工作區搜尋").fill(">");
  await shot("commands");
  await click("關閉視窗");
  await command("切換專案 帳務");
  const filter = page.getByLabel("專案篩選", { exact: true });
  await filter.selectOption({ label: "訂單服務" });
  await command("切換專案 帳務");
  assert.equal(await filter.inputValue(), "帳務");
  await page.keyboard.press("F1");
  await page.getByLabel("搜尋使用教學").fill("容量");
  await click("前往安排今天");
  await page.getByRole("dialog").getByText("今日容量").waitFor();
  await click("關閉視窗");
  await click("今日專注");
  await click("專注模式");
  await page.locator(".focus-dial circle").last().waitFor();
  await shot("focus-dial");
  assert.deepEqual(errors, []);
  console.log("Capacity, commands and snippets passed");
} finally {
  await browser.close();
  await server.close();
}

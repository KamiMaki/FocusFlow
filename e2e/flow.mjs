import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { defaultData } from "../src/seed.js";

const server = await createServer({
  server: { host: "127.0.0.1", port: 5281 },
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
  page.setDefaultNavigationTimeout(25000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let state = defaultData();
  await page.route("**/api/data", (route) => {
    if (route.request().method() !== "GET")
      state = route.request().postDataJSON();
    return route.fulfill({ json: state });
  });
  await page.route("**/api/opencode/**", (route) =>
    route.fulfill({
      json: { models: ["test/mock"], sessions: [], text: "釐清需求\n驗證成果" },
    }),
  );
  await page.goto(server.resolvedUrls.local[0]);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("切換天空藍");
  await page.getByLabel("快速收件").fill("整理會議紀錄");
  await page.getByLabel("快速收件").press("Enter");
  await click("收件匣 1");
  await click("拆解計畫");
  await page
    .getByPlaceholder("先寫下最容易開始的一步")
    .fill("確認日期\n寄出邀請");
  await click("建立任務與步驟");
  await page.getByRole("checkbox", { name: "確認日期" }).check();
  await page.waitForFunction(() =>
    document.querySelector(".save-status")?.textContent.includes("已儲存"),
  );
  await page.reload();
  assert(await page.getByRole("checkbox", { name: "確認日期" }).isChecked());
  await click("開始專注");
  await click("暫停一下");
  await click("會議");
  await click("回顧");
  await click("工作報表");
  await page.getByText("週報", { exact: true }).first().waitFor();
  await click("今日專注");
  await click("偏好設定");
  await click("載入本機模型清單");
  await page.getByText(/已載入 1 個模型/).waitFor();
  await page.getByPlaceholder("供應商/模型名稱").fill("test/mock");
  await click("關閉視窗");
  await click("AI 規劃");
  await click("AI 建議步驟");
  await page.waitForFunction(() =>
    document.querySelector("dialog textarea").value.includes("驗證成果"),
  );
  await page.getByLabel("相關產物").fill("https://example.org/plan");
  await click("儲存計畫");
  await page.getByText("驗證成果", { exact: true }).waitFor();
  assert.equal(
    await page.getByRole("link", { name: "產物 1" }).getAttribute("href"),
    "https://example.org/plan",
  );
  await click("編輯 整理會議紀錄");
  await page.locator('[name="targetDate"]').fill("2020-01-01");
  await page.locator('[name="kind"]').selectOption({ label: "溝通" });
  await page.locator('[name="tags"]').fill("客戶,會議");
  await click("儲存修改");
  await click("查看提醒");
  await page.getByRole("dialog").getByText("10 分後").click();
  await page.getByText("目前沒有到期的提醒。").waitFor();
  await click("關閉視窗");
  await page.getByLabel("搜尋清單").fill("#客戶");
  await page.getByText("溝通", { exact: true }).waitFor();
  await page.getByLabel("搜尋清單").clear();
  if (process.env.PREVIEW)
    await page.screenshot({ path: ".omc/dashboard-light.png" });
  await click("切換藍黑");
  await page.waitForFunction(
    () => document.documentElement.dataset.theme === "dark",
  );
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished)),
  );
  for (const width of [1440, 820, 375]) {
    await page.setViewportSize({ width, height: 900 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + width,
    );
    if (process.env.PREVIEW)
      await page.screenshot({ path: ".omc/dashboard-" + width + ".png" });
  }
  await click("完成任務");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "完成任務" })
    .click();
  await click("回顧");
  await click("工作報表");
  await click("週報");
  assert.match(
    await page.locator("textarea").first().inputValue(),
    /完成 1 件 · 中斷 1 次/,
  );
  await click("歷史回顧");
  await page.getByText("每日紀錄", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log("Dashboard flow passed");
} finally {
  await browser.close();
  await server.close();
}

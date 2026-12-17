import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { defaultData } from "../src/seed.js";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5524, hmr: false },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 920 },
  });
  page.setDefaultTimeout(6000);
  const state = {
    ...defaultData(),
    settings: { theme: "light" },
    tasks: [1, 2, 3, 4].map((i) => ({
      id: String(i),
      title: "付款重試 " + i,
      project: i === 4 ? "會員" : "訂單",
      tags: ["API"],
      done: true,
      completedAt: Date.now() - i * 600000,
      totalSec: 1800,
      confirmedPlanId: "p",
      planVersions: [{ id: "p", estimateMin: 20, text: "查核交易" }],
      review: { acceptedAt: 1 },
      reviewHistory: [
        { returnedHead: "old", feedback: i === 1 ? "缺少測試" : "檢查重送" },
      ],
      adjust: "確認例外",
    })),
  };
  await page.route("**/api/**", (r) => r.fulfill({ json: state }));
  await page.goto(server.resolvedUrls.local[0], { timeout: 30000 });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("回顧");
  await click("經驗庫");
  await page.getByLabel("經驗專案").selectOption("訂單");
  await page.getByText("1.50 倍", { exact: true }).waitFor();
  assert.equal(await page.locator(".xp-list details").count(), 3);
  await page.getByLabel("搜尋經驗").fill("缺少測試 #API");
  await page.locator(".xp-list summary").click();
  await page.getByText("查核交易", { exact: true }).waitFor();
  if (process.env.PREVIEW)
    await page.screenshot({ path: ".omc/experience.png" });
  console.log("Experience passed");
} finally {
  await browser.close();
  await server.close();
}

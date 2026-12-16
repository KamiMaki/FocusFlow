import { chromium } from "playwright";
import { createServer } from "vite";
import { defaultData } from "../src/seed.js";
import assert from "node:assert/strict";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5456, hmr: false },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 930 },
  });
  page.setDefaultTimeout(8000);
  let state = {
    ...defaultData(),
    currentId: "a",
    tasks: [
      { id: "a", title: "第一件" },
      { id: "b", title: "聯絡廠商" },
      {
        id: "c",
        title: "等候開發",
        cycle: { entries: [{ stage: "waiting", at: Date.now() - 3900000 }] },
      },
    ],
  };
  await page.route("**/api/data", (route) => {
    if (route.request().method() !== "GET")
      state = route.request().postDataJSON();
    return route.fulfill({ json: state });
  });
  await page.route("**/api/opencode/**", (route) =>
    route.fulfill({ json: {} }),
  );
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(server.resolvedUrls.local[0], { timeout: 30000 });
  await page.getByText("已到追蹤時間").waitFor();
  await button("稍後處理 聯絡廠商").click();
  await page.getByLabel("等待誰回覆").fill("Amy");
  await page.getByRole("dialog").getByRole("button", { name: /明天/ }).click();
  await page.getByText(/等 Amy 回覆/).waitFor();
  assert.equal(
    await page.locator(".task-select").filter({ hasText: "聯絡廠商" }).count(),
    0,
  );
  await button("回到待辦").click();
  await page.locator(".task-select").filter({ hasText: "聯絡廠商" }).waitFor();
  await button("追蹤 AI 等候開發").first().click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /一小時後/ })
    .click();
  await page.getByText("已到追蹤時間").waitFor({ state: "hidden" });
  console.log("Later and AI follow-up passed");
} finally {
  await browser.close();
  await server.close();
}

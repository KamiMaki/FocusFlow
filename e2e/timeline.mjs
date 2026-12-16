import { chromium } from "playwright";
import { createServer } from "vite";
import { defaultData } from "../src/seed.js";
import assert from "node:assert/strict";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5452, hmr: false },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 850 },
  });
  page.setDefaultTimeout(8000);
  const at = +new Date(2026, 0, 1, 9);
  const state = {
    ...defaultData(),
    history: [
      {
        date: "2026-01-01",
        done: 1,
        byProj: { demo: 1800 },
        tasks: [
          {
            id: "demo",
            title: "檢查服務",
            project: "demo",
            done: true,
            totalSec: 1800,
            focusSpans: [{ at, until: at + 1800000 }],
            cycle: {
              entries: [
                { stage: "code", at, until: at + 1800000 },
                { stage: "waiting", at: at + 1800000, until: at + 3600000 },
              ],
            },
          },
        ],
      },
    ],
  };
  await page.route("**/api/**", (r) => r.fulfill({ json: state }));
  await page.goto(server.resolvedUrls.local[0], { timeout: 25000 });
  await page.getByRole("button", { name: "回顧", exact: true }).click();
  await page.locator(".day-button").last().click();
  const chart = page.getByLabel("專注時間軸");
  await chart.locator("summary").click();
  await chart.getByText(/09:00 – 09:30/).waitFor();
  assert.equal(await chart.locator("i").count(), 2);
  assert.ok(await chart.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await page.locator(".day-button").first().click();
  await chart.waitFor({ state: "hidden" });
  console.log("Timeline passed");
} finally {
  await browser.close();
  await server.close();
}

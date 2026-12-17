import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { defaultData } from "../src/seed.js";

const server = await createServer({
  server: { host: "127.0.0.1", port: 5467, hmr: false },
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
  page.setDefaultTimeout(8500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let state = { ...defaultData(), settings: { model: "test/mock" } };
  await page.route("**/api/data", (route) => {
    if (route.request().method() !== "GET")
      state = route.request().postDataJSON();
    return route.fulfill({ json: state });
  });
  state.settings.theme = "light";
  await page.route("**/api/opencode/**", (r) => r.fulfill({ json: {} }));
  await page.goto(server.resolvedUrls.local[0], { timeout: 30000 });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const card = page.locator(".focus-card");
  const sky = () =>
    card.evaluate((e) => getComputedStyle(e).getPropertyValue("--sky"));
  const base = await sky();
  await click("偏好設定");
  const choice = page.getByLabel("場景光線");
  await choice.selectOption("dusk");
  assert.equal(await card.getAttribute("data-light"), "dusk");
  assert.notEqual(await sky(), base);
  await click("湖光");
  await page.getByLabel("柔和動態").uncheck();
  await click("關閉視窗");
  assert.equal(await card.locator(".lake").count(), 1);
  assert.equal(
    await card.evaluate((e) => e.getAnimations({ subtree: true }).length),
    0,
  );
  await click("切換藍黑");
  if (process.env.PREVIEW)
    await page.screenshot({ path: ".omc/scenery-dusk.png" });
  await page.waitForFunction(() =>
    document.querySelector(".save-status").textContent.includes("已儲存"),
  );
  await page.reload({ timeout: 30000 });
  await page.locator('.focus-card[data-light="dusk"]').waitFor();
  await click("偏好設定");
  await choice.selectOption("night");
  await click("雪峰");
  await click("關閉視窗");
  if (process.env.PREVIEW)
    await page.screenshot({ path: ".omc/scenery-night.png" });
  assert.equal(await card.getAttribute("data-light"), "night");
  await click("偏好設定");
  await choice.selectOption("auto");
  assert.notEqual(await card.getAttribute("data-light"), "original");
  await click("素紙");
  assert.ok(await choice.isDisabled());
  assert.deepEqual(errors, []);
  console.log("Time-of-day scenery passed");
} finally {
  await browser.close();
  await server.close();
}

import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { defaultData } from "../src/seed.js";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5481, hmr: false },
  logLevel: "error",
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  await server.listen();
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
  });
  page.setDefaultTimeout(5000);
  const task = {
    id: "x",
    title: "測試訂單 API",
    project: "購物",
    kind: "工作",
    steps: [],
    questionDraft: "另外有事",
    totalSec: 0,
  };
  let state = {
    ...defaultData(),
    settings: { model: "test/mock" },
    projects: ["購物"],
    currentId: "x",
    tasks: [
      task,
      ...[50, 60, 70].map((n) => ({
        ...task,
        id: String(n),
        done: true,
        totalSec: n * 60,
        review: { acceptedAt: 1 },
      })),
    ],
  };
  await page.route("**/api/data", (r) => {
    if (r.request().method() !== "GET") state = r.request().postDataJSON();
    return r.fulfill({ json: state });
  });
  let payload;
  await page.route("**/api/opencode/**", (r) => {
    if (r.request().url().endsWith("/generate"))
      payload = r.request().postDataJSON();
    return r.fulfill({ json: { text: "建議先驗收訂單" } });
  });
  await page.goto(server.resolvedUrls.local[0], { timeout: 25000 });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("思考與計畫");
  await click("計畫版本");
  await page.getByLabel("計畫草稿").fill("先做訂單流程");
  await page.getByLabel("人工估時（分鐘）").fill("25");
  await page.getByText("估時偏短", { exact: true }).waitFor();
  await page.getByLabel("附上相似工時統計").check();
  assert.equal(payload, undefined);
  if (process.env.PREVIEW) await page.screenshot({ path: ".omc/coach.png" });
  await click("請 OpenCode 檢查計畫");
  await page.getByText("建議先驗收訂單", { exact: true }).waitFor();
  assert.match(payload.prompt, /"median":60/);
  assert.doesNotMatch(payload.prompt, /另外有事/);
  assert.equal(
    await page.locator(".thinking textarea").inputValue(),
    "另外有事",
  );
  console.log("Planning coach passed");
} finally {
  await browser.close();
  await server.close();
}

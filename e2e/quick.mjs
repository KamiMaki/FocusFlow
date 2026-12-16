import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { defaultData } from "../src/seed.js";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5472, hmr: false },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
  });
  page.setDefaultTimeout(7000);
  let data = { ...defaultData(), projects: ["未分類", "訂單"] };
  await page.route("**/api/**", (r) => {
    if (
      r.request().url().endsWith("/api/data") &&
      r.request().method() !== "GET"
    )
      data = r.request().postDataJSON();
    return r.fulfill({ json: data });
  });
  await page.goto(server.resolvedUrls.local[0], { timeout: 25000 });
  const input = page.getByLabel("快速收件", { exact: true });
  const text = "明天下午三點找 David 確認 API #訂單 #測試";
  const save = async () => {
    const pending = page.waitForRequest(
      (r) =>
        r.url().endsWith("/api/data") &&
        r.method() !== "GET" &&
        r.postDataJSON().ideas.length > data.ideas.length,
    );
    await input.press("Enter");
    return (await pending).postDataJSON().ideas[0];
  };
  await input.fill(text);
  await page.getByLabel("辨識結果").getByText(/15:00/).waitFor();
  const item = await save();
  assert.equal(item.project, "訂單");
  assert.equal(item.text, text);
  assert.equal(item.kind, "溝通");
  assert.equal(item.reminder, "time");
  assert.deepEqual(item.tags, ["測試"]);
  await input.fill(text);
  await page.getByRole("button", { name: "只存文字" }).click();
  const plain = await save();
  assert.equal(plain.reminder, "none");
  assert.equal(plain.text, text);
  assert.deepEqual(plain.tags, []);
  console.log("Quick entry passed");
} finally {
  await browser.close();
  await server.close();
}

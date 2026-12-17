import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { defaultData } from "../src/seed.js";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5568, hmr: false },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 880 },
  });
  let state = {
    ...defaultData(),
    currentId: "a",
    tasks: [
      { id: "a", project: "商城", title: "退款規則" },
      {
        id: "b",
        project: "會員",
        title: "登入驗證",
        session: { id: "s", title: "登入" },
        cycle: { entries: [{ stage: "waiting", at: Date.now() - 90000 }] },
      },
      {
        id: "c",
        project: "商城",
        title: "核對資料",
        later: { person: "Jim", until: Date.now() - 60000 },
      },
    ],
  };
  let calls = 0;
  await page.route("**/api/**", (r) => {
    if (r.request().url().endsWith("/session-states")) {
      calls++;
      return r.fulfill(
        calls === 1
          ? { json: { complete: true, statuses: { s: { status: "busy" } } } }
          : { status: 502, json: { error: "offline" } },
      );
    }
    if (r.request().method() !== "GET") state = r.request().postDataJSON();
    return r.fulfill({ json: state });
  });
  await page.goto(server.resolvedUrls.local[0], { timeout: 30000 });
  page.setDefaultTimeout(7000);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("開發台");
  await page.getByText("等 Jim 回覆").waitFor();
  assert.equal(calls, 0);
  await click("更新狀態");
  const link = page.getByRole("link", { name: /OpenChamber · 執行中/ });
  assert.equal(
    await link.getAttribute("href"),
    "http://127.0.0.1:5678/?session=s",
  );
  await page.getByText("等待 AI 開發").waitFor();
  if (process.env.PREVIEW)
    await page.screenshot({ path: ".omc/operations.png" });
  await click("更新狀態");
  await page.getByText(/無法同步/).waitFor();
  assert.equal(await link.count(), 0);
  await click("需要我處理 · 1");
  assert.equal(await page.getByText("登入驗證").count(), 0);
  await click("查看計畫");
  await page.getByText("回到工作區").waitFor();
  console.log("Operations passed");
} finally {
  await browser.close();
  await server.close();
}

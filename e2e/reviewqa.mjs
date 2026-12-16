import { chromium } from "playwright";
import { createServer } from "vite";
import { defaultData } from "../src/seed.js";
import assert from "node:assert/strict";
const server = await createServer({
  server: { port: 5478, host: "127.0.0.1", hmr: false },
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
  page.setDefaultTimeout(5000);
  let state = {
    ...defaultData(),
    currentId: "task",
    tasks: [{ id: "task", title: "付款", repo: "/repo", steps: [] }],
    settings: { theme: "light", model: "test/mock" },
  };
  const units = ["a", "b"].map((sha, i) => ({
    sha,
    title: "付款" + i,
    what: "交易" + i,
    why: "原因" + i,
    focus: ["test.js"],
  }));
  const files = [{ path: "test.js", added: 2, removed: 0 }];
  const context = {
    report: { taskId: "task", units, summary: "測試", tests: [], risks: [] },
    filesBySha: { a: files, b: files },
    head: "b",
    publishedAt: Date.now(),
  };
  const calls = [];
  let release;
  const wait = new Promise((r) => (release = r));
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.route("**/api/**", async (r) => {
    const url = new URL(r.request().url()).pathname;
    let json = {};
    if (url === "/api/data") {
      if (r.request().method() !== "GET") state = r.request().postDataJSON();
      json = state;
    }
    if (url === "/api/review/inspect") json = context;
    if (url === "/api/review/diff")
      json = {
        diff: "diff --git a/test.js b/test.js\n@@ -0,0 +1,2 @@\n+return pay(id)\n+unrelated()\n",
      };
    if (url === "/api/opencode/generate") {
      calls.push(r.request().postDataJSON());
      await wait;
      json = { text: "保留原本編號" };
    }
    return r.fulfill({ json });
  });
  await page.goto(server.resolvedUrls.local[0], { timeout: 30000 });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("開啟驗收");
  await page.getByText(/return pay/).waitFor();
  await click("詢問這筆提交");
  await page.getByLabel("審查問題").fill("說明一下");
  await click("預覽送出內容");
  await click("取消提問");
  assert.equal(calls.length, 0);
  await page.locator(".ff-patch").evaluate((el) => {
    const node = el.querySelector('[data-kind="+"]').lastChild;
    const s = window.getSelection();
    s.setBaseAndExtent(node, 0, node, node.length);
    el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
  await click("詢問選取片段");
  await page.getByLabel("審查問題").fill("為什麼？");
  await click("預覽送出內容");
  await click("送給 OpenCode");
  await click("關閉問答");
  await click("下一筆");
  release();
  await page.waitForFunction(() =>
    document.querySelector(".ff-unit")?.textContent.includes("交易1"),
  );
  assert.equal(await page.getByText("保留原本編號").count(), 0);
  await click("上一筆");
  await click("詢問這筆提交");
  await page.getByText("保留原本編號").waitFor();
  assert.equal(calls.length, 1);
  assert.ok(
    calls[0].prompt.includes("return pay(id)") &&
      !calls[0].prompt.includes("unrelated"),
  );
  assert.deepEqual(errors, []);
  assert.equal(
    await page.getByRole("button", { name: "撤回這筆同意" }).count(),
    0,
  );
  console.log("Review QA passed");
} finally {
  await browser.close();
  await server.close();
}

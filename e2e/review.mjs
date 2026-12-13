import { chromium } from "playwright";
import { createServer } from "vite";
import { defaultData } from "../src/seed.js";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
const repo = mkdtempSync(join(tmpdir(), "FF-review-"));
const server = await createServer({
  server: { host: "127.0.0.1", port: 5404 },
  logLevel: "error",
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "core.hooksPath=.no-hooks",
        "-c",
        "user.name=Local",
        "-c",
        "user.email=test@localhost",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd: repo, encoding: "utf8" },
    ).trim();
  git("init", "-q", "-b", "feature/retry");
  git("remote", "add", "origin", "https://example.invalid/demo/repo");
  writeFileSync(join(repo, ".git/info/exclude"), "/.focusflow/\n");
  git("commit", "-qm", "initial", "--allow-empty");
  const base = git("rev-parse", "HEAD");
  mkdirSync(join(repo, "src"));
  const units = [];
  for (const [title, what, why, code] of [
    [
      "保留原本的交易編號",
      "付款逾時後再試，會沿用原本的交易編號。",
      "銀行能認出這是同一筆付款，避免重複扣款。",
      "export function retry(order) {\n  return pay(order.id)\n}\n",
    ],
    [
      "只重試一次",
      "第二次仍然逾時就提示人工確認。",
      "避免一直重送。",
      "export function retry(order) {\n  if (order.retried) return false\n  return pay(order.id)\n}\n",
    ],
  ]) {
    writeFileSync(join(repo, "src/payment.js"), code);
    git("add", "src");
    git("commit", "-qm", title);
    units.push({
      title,
      what,
      why,
      sha: git("rev-parse", "HEAD"),
      focus: ["src/payment.js"],
    });
  }
  const report = {
    version: 1,
    base,
    taskId: "FF-142",
    summary: "付款逾時後可以安全重試。",
    why: "客戶遇到斷線時可能重複扣款。",
    units,
    tests: [{ name: "重複付款測試", result: "passed" }],
    risks: ["請在測試環境驗證第三方金流。"],
  };
  execFileSync(
    process.execPath,
    [
      resolve(".opencode/skills/focusflow-review/scripts/publish.mjs"),
      report.taskId,
    ],
    { cwd: repo, input: JSON.stringify(report) },
  );
  let state = {
    ...defaultData(),
    projects: ["訂單服務"],
    projectRepos: { 訂單服務: repo },
    settings: { theme: "light", model: "test/mock" },
    currentId: report.taskId,
    tasks: [
      {
        id: report.taskId,
        title: "付款重送保護",
        project: "訂單服務",
        steps: [],
        estimateMin: 25,
      },
    ],
  };
  await server.listen();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 940 },
  });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/data", (r) => {
    if (r.request().method() !== "GET") state = r.request().postDataJSON();
    return r.fulfill({ json: state });
  });
  let pushes = 0;
  await page.route("**/api/delivery/**", (r) => {
    pushes++;
    return r.abort();
  });
  await page.route("**/api/opencode/**", (r) =>
    r.fulfill({ json: { sessions: [], text: "測試回覆" } }),
  );
  await page.goto(server.resolvedUrls.local[0], { timeout: 30000 });
  const btn = (name) => page.getByRole("button", { name, exact: true });
  await btn("思考與計畫").click();
  await btn("釐清問題").click();
  await btn("問 OpenCode").click();
  await page.getByText("測試回覆", { exact: true }).first().waitFor();
  if (process.env.PREVIEW)
    await page.screenshot({
      path: ".omc/planning.png",
      animations: "disabled",
    });
  await btn("回到工作區").click();
  await btn("開啟驗收").click();
  await page.getByText(units[0].what).waitFor();
  await page.getByText(/return pay/).waitFor();
  if (process.env.PREVIEW)
    await page.screenshot({ path: ".omc/review.png", animations: "disabled" });
  await btn("這筆看過了").click();
  await page.getByText(units[1].what).waitFor();
  await page.getByText(/if \(order.retried\)/).waitFor();
  await btn("切換藍黑").click();
  if (process.env.PREVIEW)
    await page.screenshot({
      path: ".omc/review-dark.png",
      animations: "disabled",
    });
  await page.getByText("閱讀 HTML 報告（純內容）").click();
  await page.locator(".ff-original article").waitFor();
  await page.getByText("閱讀 HTML 報告（純內容）").click();
  await btn("這筆看過了").click();
  await btn("驗收通過").click();
  await btn("準備推送").click();
  await btn("確認請 OpenCode 推送").waitFor();
  assert.equal(pushes, 0);
  await btn("取消推送").click();
  await btn("回到工作區").click();
  await btn("開啟驗收").click();
  await btn("準備推送").waitFor();
  git("commit", "--allow-empty", "-qm", "new work");
  await btn("重新讀取").click();
  await page.getByText(/版本已變動/).waitFor();
  assert.equal(await btn("準備推送").count(), 0);
  assert.deepEqual(errors, []);
  console.log("Two real commits reviewed, no push, stale approval rejected");
} finally {
  await browser.close();
  await server.close();
  rmSync(repo, { recursive: true, force: true });
}

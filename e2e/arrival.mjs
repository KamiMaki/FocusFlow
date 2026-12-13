import { createServer } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { defaultData } from "../src/seed.js";
const server = await createServer({
  server: { hmr: false, port: 5421, host: "127.0.0.1" },
  logLevel: "error",
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  await server.listen();
  for (const quiet of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
    const task = {
      id: "waiting",
      title: "核對付款",
      project: "商店",
      steps: [],
      totalSec: 0,
      estimateMin: 25,
      cycle: {
        entries: [{ stage: "waiting", at: Date.now() - 600000, focusSec: 0 }],
      },
    };
    const active = {
      ...task,
      id: "active",
      title: "正在計時",
      cycle: undefined,
    };
    task.reviewReady = {
      head: "old",
      repo: "C:/shop",
      at: Date.now() - 900000,
    };
    let state = {
      ...defaultData(),
      tasks: [active, task],
      projectRepos: { 商店: "C:/shop" },
      projects: ["商店"],
      settings: { quietDuringFocus: quiet },
      currentId: "active",
    };
    await page.route("**/api/data", (route) => {
      if (route.request().method() !== "GET")
        state = route.request().postDataJSON();
      return route.fulfill({ json: state });
    });
    let status = 404,
      release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    let unblock;
    const initial = new Promise((resolve) => {
      unblock = resolve;
    });
    await page.route("**/api/review/inspect", async (route) => {
      if (status === 404) await initial;
      if (status === 200) await gate;
      return route.fulfill({
        status,
        json:
          status === 200
            ? {
                head: "abc",
                publishedAt: Date.now() - 130000,
                report: { taskId: "waiting", units: [{ sha: "abc" }] },
              }
            : { error: "no" },
      });
    });
    page.setDefaultTimeout(20000);
    page.on("pageerror", console.log);
    await page.goto(server.resolvedUrls.local[0], { timeout: 20000 });
    if (quiet) await page.getByRole("button", { name: "開始專注" }).click();
    await page.getByText("正在檢查報告…").waitFor({ timeout: 4500 });
    assert.equal(await page.getByText("查看成果").count(), 0);
    assert.ok(
      await page.getByRole("button", { name: "重新檢查驗收報告" }).isDisabled(),
    );
    unblock();
    await page.getByText("尚未收到新報告").waitFor();
    const refresh = page.getByRole("button", { name: "重新檢查驗收報告" });
    status = 422;
    await refresh.click();
    await page.getByText("報告尚未通過核對").waitFor();

    status = 200;
    await refresh.click();
    await page.getByLabel("快速收件").fill("不要打斷我");
    release();
    await page.getByText("2 分鐘前送達").waitFor();
    assert.equal(
      await page
        .getByLabel("快速收件")
        .evaluate((el) => document.activeElement === el),
      true,
    );
    assert.equal(
      await page.locator(".ff-arrival-notice").count(),
      quiet ? 0 : 1,
    );
    assert.equal(await page.getByLabel("快速收件").inputValue(), "不要打斷我");
    if (quiet) {
      await page.getByText("暫停一下").waitFor();
      await page.getByText("查看成果").click();
      await page.getByText("儲存專注並切換").waitFor();
    }

    console.log("Arrival UI passed", quiet);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}

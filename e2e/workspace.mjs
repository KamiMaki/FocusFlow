import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { defaultData } from "../src/seed.js";

const server = await createServer({
  server: { host: "127.0.0.1", port: 5388 },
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
  page.setDefaultTimeout(3500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let state = { ...defaultData(), settings: { model: "test/mock" } };
  await page.route("**/api/data", (route) => {
    if (route.request().method() !== "GET")
      state = route.request().postDataJSON();
    return route.fulfill({ json: state });
  });
  await page.route("**/api/opencode/**", (route) =>
    route.fulfill({
      json: { models: ["test/mock"], sessions: [], text: "釐清需求\n驗證成果" },
    }),
  );
  await page.goto(server.resolvedUrls.local[0]);
  await page.getByLabel("快速收件").waitFor();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").waitFor();
  assert.equal(
    await page.evaluate(() =>
      document.activeElement.getAttribute("aria-label"),
    ),
    "工作區搜尋",
  );
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+Shift+k");
  await page.getByRole("dialog").waitFor();
  assert.equal(
    await page.evaluate(() => document.activeElement.tagName),
    "TEXTAREA",
  );
  await page.keyboard.press("Escape");
  await click("文件庫");
  await click("新增文件");
  await page.getByLabel("文件標題").fill("付款測試");
  await page.getByLabel("文件內容").fill("付款失敗後可重試");
  await click("今日專注");
  await click("新增任務");
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("例如：完成報告的第一段").fill("重構付款頁面");
  await click("新增專案");
  await page.getByPlaceholder("輸入新專案名稱").fill("商店");
  await click("新增類別");
  await page.getByPlaceholder("輸入新類別名稱").fill("前端");
  await dialog.getByRole("button", { name: "新增任務" }).click();
  await click("啟用開發流程");
  await click("AI 規劃");
  await page
    .getByPlaceholder("先寫下最容易開始的一步")
    .fill("核對 API 格式\n撰寫測試");
  await click("儲存計畫");
  await click("完成下一步 核對 API 格式");
  await page.getByRole("button", { name: "完成下一步 撰寫測試" }).waitFor();
  assert.equal(await page.getByLabel("切換開發階段").inputValue(), "review");
  await click("開始專注");
  await click("等待 AI 開發");
  await page.getByRole("button", { name: /開始專注|繼續專注/ }).waitFor();
  for (const action of [
    "審查程式碼",
    "驗收報告",
    "準備 Push",
    "已 Push，記錄交付",
  ])
    await click(action);
  await click("回顧");
  await click("開發統計");
  await page.getByLabel("開發統計專案").selectOption({ label: "商店" });
  await page.locator(".cycle-log summary").click();
  await page.getByText(/已記錄交付/).waitFor();
  await click("文件庫");
  await page
    .getByLabel("文件專案", { exact: true })
    .selectOption({ label: "商店" });
  await page
    .getByLabel("文件類型", { exact: true })
    .selectOption({ label: "測試案例" });
  await page.getByLabel("文件標籤").fill("回歸");
  await click("AI 整理排版");
  await click("產生排版預覽");
  await click("採用排版");
  assert.match(await page.getByLabel("文件內容").inputValue(), /驗證成果/);
  await click("還原上次版本");
  await click("封存文件");
  await click("查看封存");
  await click("還原文件");
  await click("回到文件");
  await page.getByLabel("搜尋文件").fill("#回歸 重試");
  assert.equal(
    await page.getByLabel("文件內容").inputValue(),
    "付款失敗後可重試",
  );
  await click("今日專注");
  await page.waitForFunction(() =>
    document.querySelector(".save-status")?.textContent.includes("已儲存"),
  );
  await page.reload();
  await page.getByText("已交付", { exact: true }).first().waitFor();
  assert.equal(state.documents[0].project, "商店");
  assert.equal(state.tasks[0].kind, "前端");
  await click("本專案文件");
  assert.equal(await page.getByLabel("篩選文件專案").inputValue(), "商店");
  await click("今日專注");
  for (const title of [
    "整理本週發版說明",
    "與設計確認退款流程",
    "核對付款失敗的回歸案例",
  ]) {
    await click("新增任務");
    await dialog
      .locator("input[type=text], input:not([type])")
      .first()
      .fill(title);
    await dialog.locator("[name=project]").selectOption({ label: "商店" });
    await dialog.getByRole("button", { name: "新增任務" }).click();
  }
  await page.getByLabel("排序", { exact: true }).selectOption("manual");
  await click("提前 核對付款失敗的回歸案例");
  await page.getByLabel("排序", { exact: true }).selectOption("smart");
  await page.getByLabel("切換開發階段").selectOption("code");
  await page.getByRole("button", { name: /開始專注|繼續專注/ }).click();
  await page
    .locator(".task-select")
    .filter({ hasText: "整理本週發版說明" })
    .click();
  await click("繼續目前任務");
  await page.getByRole("button", { name: "暫停一下" }).waitFor();
  for (const width of [1440, 1280, 1024]) {
    await page.setViewportSize({ width, height: 920 });
    for (const view of [
      "今日專注",
      "文件庫",
      "開發統計",
      "歷史回顧",
      "工作報表",
    ]) {
      if (view === "開發統計") await click("回顧");
      await click(view);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      assert(overflow <= 1, view + " overflow " + overflow + " at " + width);
      if (process.env.PREVIEW && [1440, 1024].includes(width))
        await page.screenshot({ path: ".omc/" + view + width + ".png" });
    }
  }
  await click("週報");
  await click("存入文件庫");
  await click("文件庫");
  assert.match(await page.getByLabel("文件內容").inputValue(), /審查程式碼/);
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("搜尋任務、想法或文件").fill("付款測試");
  await page.keyboard.press("Enter");
  assert.equal(
    await page.getByLabel("文件內容").inputValue(),
    "付款失敗後可重試",
  );
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("搜尋任務、想法或文件").fill("發版說明");
  await page.keyboard.press("Enter");
  await click("確認切換");
  await page
    .locator(".focus-title h2")
    .filter({ hasText: "整理本週發版說明" })
    .waitFor();
  assert.deepEqual(errors, []);
  console.log("Engineering workspace flow passed");
} finally {
  await browser.close();
  await server.close();
}

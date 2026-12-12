import {chromium} from "playwright";
import {createServer} from "vite";
import assert from "node:assert/strict";
import {defaultData} from "../src/seed.js";

const server = await createServer({server:{host:"127.0.0.1",port:5281},logLevel:"error"});
await server.listen();
const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || "chrome"});
try {
  const page = await browser.newPage({viewport:{width:1366,height:900}});
  page.setDefaultTimeout(3500);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  let state=defaultData();
  await page.route("**/api/data",route=>{
    if(route.request().method()!=="GET") state=route.request().postDataJSON();
    return route.fulfill({json:state});
  });
  await page.route("**/api/opencode/**",route=>route.fulfill({json:{models:["test/mock"],sessions:[],text:"釐清需求\n驗證成果"}}));
  await page.goto(server.resolvedUrls.local[0]);
  const click=name=>page.getByRole("button",{name,exact:true}).click();
  await click("切換天空藍");
  await page.getByLabel("快速收件").fill("整理會議紀錄");
  await page.getByLabel("快速收件").press("Enter");
  await click("收件匣 1");
  await click("拆解計畫");
  await page.getByPlaceholder("先寫下最容易開始的一步").fill("確認日期\n寄出邀請");
  await click("建立任務與步驟");
  await page.getByRole("checkbox",{name:"確認日期"}).check();
  await page.waitForFunction(()=>document.querySelector(".save-status")?.textContent.includes("已儲存"));
  await page.reload();
  assert(await page.getByRole("checkbox",{name:"確認日期"}).isChecked());
  await click("開始專注");
  await click("暫停一下");
  await click("會議");
  await click("工作報表");
  await page.getByText("週報",{exact:true}).first().waitFor();
  await click("今日專注");
  await click("切換藍黑");
  for (const width of [1440,820,375]) {
    await page.setViewportSize({width,height:900});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"overflow "+width);
    if(process.env.PREVIEW) await page.screenshot({path:".omc/dashboard-"+width+".png"});
  }
  assert.deepEqual(errors,[]);
  console.log("Dashboard flow passed");
} finally {
  await browser.close();
  await server.close();
}

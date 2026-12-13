import { expect, it } from "vitest";
import { normalizeData } from "./model.js";
import { buildReport, planSteps } from "./reports.js";

const now = new Date(2026, 11, 12, 12).getTime();
const item = { id: 1, title: "整合報表", project: "開發", totalSec: 60 };
const data = normalizeData(
  {
    activeDate: "2026-12-12",
    currentId: 1,
    tasks: [{ ...item, steps: [{ text: "驗收" }] }],
    timer: { running: true, startedAt: now - 35000 },
    history: [
      {
        date: "2026-12-07",
        tasks: [
          item,
          { ...item, id: 2, title: "發佈", done: true, summary: "完成上線" },
        ],
        pauses: [{ reason: "電話" }],
      },
      {
        date: "2026-12-06",
        tasks: [{ ...item, title: "上週工作", done: true }],
      },
    ],
  },
  now,
);

it("includes live focus and pending steps in today's report only", () => {
  const report = buildReport(data, now, "day");
  expect(report).toContain("01:35");
  expect(report).toContain("驗收");
  expect(report).not.toContain("完成上線");
});

it("sums carried work once per local calendar week and preserves outcomes", () => {
  const report = buildReport(data, now, "week");
  expect(report).toContain("03:35");
  expect(report).toContain("02:35");
  expect(report.match(/整合報表/g)).toHaveLength(1);
  expect(report).toContain("完成上線");
  expect(report).toContain("電話");
  expect(report).not.toContain("上週工作");
});

it("converts edited bullet lines to unchecked, timestamped steps", () => {
  expect(planSteps("1. 規劃\n- [ ] 實作\n\n* 驗收 ", now)).toEqual([
    { text: "規劃", done: false, time: "12:00" },
    { text: "實作", done: false, time: "12:00" },
    { text: "驗收", done: false, time: "12:00" },
  ]);
});

it("clips AI wait to the report period and shows actual delivery status", () => {
  const start = new Date(2026, 11, 12).getTime();
  const cycle = {
    entries: [
      { stage: "waiting", at: start - 60000, until: start + 120000 },
      { stage: "code", at: start + 120000, until: start + 180000 },
      { stage: "push", at: start + 180000, until: start + 240000 },
    ],
    closedAt: start + 240000,
    deliveredAt: start + 240000,
  };
  const record = { ...data, tasks: [{ ...item, cycle }] };
  expect(buildReport(record, now, "day")).toContain("等待 AI 02:00");
  expect(buildReport(record, now, "week")).toContain("等待 AI 03:00");
  expect(buildReport(record, now, "day")).toContain("已交付");
});

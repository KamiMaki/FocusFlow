import { expect, it } from "vitest";
import { quickFields } from "./quick.js";
const now = new Date(2026, 11, 17, 12, 20).getTime();
const parse = (text) => quickFields(text, ["訂單", "Foo"], now);
it("uses a known hash project and keeps other tags", () => {
  expect(parse("明天下午三點找 David 確認 API #訂單 #API #API")).toEqual({
    project: "訂單",
    kind: "溝通",
    targetDate: "2026-12-18",
    remindAt: new Date(2026, 11, 18, 15).getTime(),
    tags: ["API"],
  });
  expect(parse("回覆客戶 #foo #備忘")).toEqual({
    kind: "溝通",
    project: "Foo",
    tags: ["備忘"],
  });
});
it("handles local weekdays and rollover", () => {
  expect(parse("下週一早上九點半 開會").remindAt).toBe(
    new Date(2026, 11, 21, 9, 30).getTime(),
  );
  expect(parse("後天 14:35 測試").remindAt).toBe(
    new Date(2026, 11, 19, 14, 35).getTime(),
  );
  expect(parse("2027-01-02 09:00 提交").targetDate).toBe("2027-01-02");
  expect(parse("明天")).toEqual({ targetDate: "2026-12-18" });
  expect(parse("今天上午八點")).toEqual({ targetDate: "2026-12-17" });
});
it("avoids inventing reminders for ambiguous input", () => {
  for (const text of [
    "https://site.net/path#foo",
    "測試 09:00",
    "2026-02-30 09:00",
    "打開 C# 專案",
    "測試案例 #123",
    "今天和明天",
  ])
    expect(parse(text)).toEqual({});
  expect(parse("明天 25:00")).toEqual({ targetDate: "2026-12-18" });
  expect(parse("明天凌晨十二點")).toEqual({
    targetDate: "2026-12-18",
    remindAt: new Date(2026, 11, 18, 0, 0).getTime(),
  });
});

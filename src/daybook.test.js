import { expect, it } from "vitest";
import { daybook } from "./daybook.js";
import { emptyTimer } from "./model.js";

const now = new Date(2026, 11, 17, 0, 5).getTime();
const base = { tasks: [], history: [], timer: emptyTimer() };

it("uses the last closed workday across gaps and excludes today's note and drafts", () => {
  const previous = {
    next: "讀規格",
    reason: "等回覆",
    closedAt: now - 86400000,
  };
  const result = daybook(
    {
      ...base,
      dayNotes: {
        "2026-12-12": previous,
        "2026-12-15": previous,
        "2026-12-16": { next: "草稿" },
        "2026-12-17": { closedAt: now },
      },
    },
    now,
  );
  expect(result.date).toBe("2026-12-17");
  expect(result.previous).toEqual({
    date: "2026-12-15",
    reason: "等回覆",
    next: "讀規格",
  });
  expect(result.last).toBeNull();
  expect(result.suggestion).toBe("");
});

it("shows at most three actionable tasks with urgency and verified reviews first", () => {
  const waiting = {
    id: 1,
    cycle: { entries: [{ stage: "waiting" }] },
    targetDate: "2026-12-01",
  };
  const review = {
    id: 2,
    reviewReady: { head: "abc", repo: "path" },
    repo: "path",
  };
  const tasks = [
    waiting,
    review,
    { id: 3, priority: "高" },
    { id: 4, targetDate: "2026-12-17" },
    {
      id: 5,
      targetDate: "2026-12-14",
      title: "付款",
      steps: [{ done: true, text: "完成" }, { text: "確認重送" }],
    },
    { ...review, id: 6, repo: "new" },
  ];
  const book = daybook({ ...base, tasks, currentId: 1 }, now);
  expect(book.priorities.map((p) => p.task.id)).toEqual([5, 4, 2]);
  expect(book.priorities[2].why).toMatch(/驗收/);
  expect(book.suggestion).toContain("確認重送");
  expect(book.previous).toBeNull();
});

it("counts active focus only once, and finds a carried task with real past effort", () => {
  const a = { id: "a", totalSec: 8, done: true };
  const b = { id: "b", title: "新標題", totalSec: 2 };
  const data = {
    ...base,
    tasks: [a, b, { id: "c", totalSec: 0 }],
    currentId: "b",
    timer: { ...emptyTimer(), running: true, startedAt: now - 5000 },
    history: [
      {
        date: "2026-12-16",
        tasks: [
          { id: "a", totalSec: 20 },
          { id: "b", totalSec: 10 },
        ],
      },
    ],
  };
  const book = daybook(data, now);
  expect(book.last).toEqual(b);
  expect(book.seconds).toBe(15);
  expect(book.completed).toEqual([a]);
  expect(book.unfinished.map((t) => t.id)).toEqual(["b"]);
  expect(
    daybook({ ...data, timer: { ...data.timer, phase: "break" } }, now).seconds,
  ).toBe(10);
});

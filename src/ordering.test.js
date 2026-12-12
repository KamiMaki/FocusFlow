import { describe, expect, it } from "vitest";
import { orderedTasks } from "./ordering.js";

const now = new Date(2026, 11, 12, 23, 59).getTime();
const tasks = [
  { id: 1, priority: "低" },
  { id: 2, priority: "高", targetDate: "2026-12-30" },
  { id: 3, priority: "低", targetDate: "2026-12-12" },
  { id: 4, priority: "低", targetDate: "2026-12-01" },
  { id: 5, priority: "高", targetDate: "2026-11-30", done: true },
  { id: 6, priority: "中", targetDate: "2026-12-13" },
  { id: 7, priority: "高", targetDate: "2026-12-12" },
  { id: 8, priority: "高", targetDate: "2026-12-25" },
];

describe("task queue", () => {
  it("keeps current first and then ranks overdue, today, priority and earliest target date", () => {
    expect(orderedTasks({ tasks, currentId: 1 }, now).map((t) => t.id)).toEqual(
      [1, 4, 7, 3, 8, 2, 6],
    );
    expect(tasks.map((t) => t.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});
it.each([
  ["manual", [1, 2, 3, 4, 6, 7, 8]],
  ["date", [4, 3, 7, 6, 8, 2, 1]],
  ["priority", [2, 7, 8, 6, 1, 3, 4]],
])(
  "honors %s ordering, preserving manual order on ties",
  (taskSort, expected) => {
    expect(
      orderedTasks({ tasks, settings: { taskSort } }, now).map((t) => t.id),
    ).toEqual(expected);
  },
);

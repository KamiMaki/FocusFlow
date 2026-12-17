import { expect, it } from "vitest";
import { capacity } from "./capacity.js";
import { defaultData } from "./seed.js";
import { normalizeData } from "./model.js";
const now = new Date(2026, 11, 17, 15, 30).getTime();
function sample() {
  return normalizeData(
    {
      ...defaultData(),
      settings: { dailyMinutes: 120, finishBy: "16:00" },
      currentId: "a",
      activeDate: "2026-12-17",
      tasks: [
        { id: "a", title: "A", estimateMin: 80, totalSec: 600 },
        { id: "b", title: "B", estimateMin: 20, targetDate: "2026-12-17" },
        {
          id: "c",
          title: "C",
          targetDate: "2026-12-16",
          cycle: { entries: [{ stage: "waiting", at: now }] },
        },
        { id: "d", title: "D", later: { until: now + 60000 } },
        { id: "e", title: "E", estimateMin: 30 },
        { id: "f", title: "F", totalSec: 600, done: true },
      ],
      history: [{ date: "2026-12-16", tasks: [{ id: "a", totalSec: 1200 }] }],
    },
    now,
  );
}
it("compares today with both clock time and focus budget, ignoring parallel or deferred work", () => {
  const data = sample(),
    result = capacity(data, now);
  expect(result.available).toBe(30);
  expect(result.required).toBe(70);
  expect(result.rows.map((r) => r.task.id)).toEqual(["a", "b", "e"]);
  expect(result.over).toBe(40);
  expect(capacity(data, now + 3600000).available).toBe(0);
});
it("scopes manual choices to today and subtracts active time exactly once", () => {
  const data = sample();
  data.settings.finishBy = "";
  data.timer = {
    ...data.timer,
    running: true,
    startedAt: now - 300000,
    duration: 1500,
  };
  data.dayNotes = { "2026-12-17": { choices: { b: false, e: true } } };
  const result = capacity(data, now);
  expect(result.required).toBe(75);
  expect(result.available).toBe(95);
  expect(capacity({ ...data, dayNotes: {} }, now).required).toBe(65);
});

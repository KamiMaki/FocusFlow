import { it, expect } from "vitest";
import { normalizeData, transition, dueTasks } from "./model.js";
import { daybook } from "./daybook.js";
import { defaultData } from "./seed.js";
import { isDeferred, laterTime, follow } from "./later.js";
const start = new Date(2026, 11, 17, 12).getTime();
const state = () =>
  normalizeData(
    {
      ...defaultData(),
      currentId: "a",
      tasks: [
        { id: "a", title: "確認", remindAt: start },
        { id: "b", title: "另一件" },
      ],
    },
    start,
  );
it("keeps time and hides deferred work until the chosen local time", () => {
  const until = laterTime("明天", start);
  expect(new Date(until).getHours()).toBe(9);
  expect(new Date(laterTime("下週一", start)).getDay()).toBe(1);
  const d = transition(
    transition(state(), { type: "start" }, start),
    { type: "defer", id: "a", until },
    start + 20000,
  );
  expect(d.tasks[0].totalSec).toBe(20);
  expect(d.currentId).toBe("b");
  expect(daybook(d, start).priorities.map((p) => p.task.id)).toEqual(["b"]);
  expect(dueTasks(d, start)).toHaveLength(0);
  expect(isDeferred(d.tasks[0], until)).toBe(false);
  expect(dueTasks(d, until)[0].id).toBe("a");
  expect(
    transition(d, { type: "select", id: "a" }, start).tasks[0].later,
  ).toBeNull();
});
it("tracks AI follow ups separately and stops when a report arrives", () => {
  const d = state();
  const task = d.tasks[1];
  task.cycle = { entries: [{ stage: "waiting", at: start }] };
  const now = start + 3600000;
  expect(follow(task).until).toBe(now);
  expect(dueTasks(d, now).length).toBe(2);
  const delayed = transition(d, { type: "taskSnooze", id: "b" }, now);
  expect(dueTasks(delayed, now).length).toBe(1);
  expect(dueTasks(delayed, now + 600000).length).toBe(2);
  delayed.tasks[1].cycle.entries.push({ stage: "ready", at: now });
  expect(dueTasks(delayed, now + 600000).length).toBe(1);
});
it("does not hide returned work when only its alert is snoozed", () => {
  const now = start + 60000;
  const d = transition(
    state(),
    { type: "defer", id: "b", person: "Amy", until: now },
    start,
  );
  const delayed = transition(d, { type: "taskSnooze", id: "b" }, now);
  expect(isDeferred(delayed.tasks[1], now)).toBe(false);
  expect(dueTasks(delayed, now)).toHaveLength(1);
  expect(dueTasks(delayed, now + 600000)[1].title).toContain("Amy");
});

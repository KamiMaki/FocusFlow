import { describe, expect, it } from "vitest";
import { moveCycle, finishCycle, cycleLabel, cycleRows } from "./cycle.js";

describe("development workflow", () => {
  it("preserves rework and does not infer a push from closing the task", () => {
    const plan = moveCycle(null, "plan", 1000, 0);
    const review = moveCycle(plan, "review", 2000, 1);
    const again = moveCycle(review, "plan", 3000, 2);
    expect(moveCycle(again, "plan", 3200, 2)).toBe(again);
    expect(again.entries.map((e) => e.stage)).toEqual([
      "plan",
      "review",
      "plan",
    ]);
    const closed = finishCycle(again, 4500);
    expect(cycleLabel(closed)).toBe("已結束，未記錄交付");
    expect(finishCycle(closed, 6000)).toBe(closed);
    expect(cycleLabel(moveCycle(closed, "review", 7000, 3))).toBe("審查計畫");
  });
});

it("requires an explicit delivery in the push stage and preserves delivery time", () => {
  const cycle = moveCycle(null, "plan", 1000, 0);
  expect(moveCycle(cycle, "delivered", 3000, 0)).toBe(cycle);
  const push = moveCycle(cycle, "push", 5000, 1);
  const delivered = moveCycle(push, "delivered", 6000, 2);
  expect(cycleLabel(delivered)).toBe("已交付");
  expect(finishCycle(delivered, 9000).deliveredAt).toBe(6000);
  expect(moveCycle(delivered, "code", 10000, 3).entries.at(-2).until).toBe(
    6000,
  );
});

it("merges daily work without duplicating snapshots, splitting waiting from timer effort", () => {
  const task = { id: 1, title: "Fix", project: "Web", totalSec: 100 };
  const cycle = moveCycle(null, "plan", 1000, 80);
  const waiting = moveCycle(cycle, "waiting", 41000, 110);
  const again = moveCycle(waiting, "code", 101000, 110);
  const data = {
    history: [{ tasks: [{ ...task, cycle }] }],
    currentId: 1,
    tasks: [
      { ...task, cycle: again, totalSec: 20 },
      { ...task, id: 2 },
    ],
  };
  const rows = cycleRows(data, 131000, 5);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    elapsed: 130,
    focus: 45,
    waiting: 60,
    title: "Fix",
  });
  expect(rows[0].timeline.map((t) => [t.stage, t.duration, t.focus])).toEqual([
    ["plan", 40, 30],
    ["waiting", 60, 0],
    ["code", 30, 15],
  ]);
});

it("retains archived deliveries without including subsequent timer time", () => {
  const push = moveCycle(null, "push", 1000, 20);
  const cycle = moveCycle(push, "delivered", 31000, 30);
  const task = { id: "ship", cycle, totalSec: 60 };
  const data = { tasks: [], history: [{ tasks: [task] }] };
  expect(cycleRows(data, 210000, 0)[0]).toMatchObject({
    elapsed: 30,
    focus: 10,
    waiting: 0,
    deliveredAt: 31000,
  });
});

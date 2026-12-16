import { it, expect } from "vitest";
import { undoFor } from "./undo.js";
import { transition, normalizeData } from "./model.js";
import { defaultData } from "./seed.js";
function seed() {
  return normalizeData({
    ...defaultData(),
    currentId: "a",
    tasks: [
      { id: "a", title: "A", steps: [], totalSec: 120 },
      { id: "b", title: "B" },
    ],
    ideas: [{ id: "c", text: "C" }],
  });
}
it("restores completion without overwriting new work, a running timer or a new day", () => {
  const data = seed(),
    action = { type: "complete", id: "a" },
    done = transition(data, action);
  const undo = undoFor(data, action, done);
  expect(undo.patch(done).currentId).toBe("a");
  const running = transition(transition(done, { type: "start" }), {
    type: "updateTask",
    id: "b",
    patch: { note: "changed" },
  });
  const restored = transition(running, {
    type: "patch",
    patch: undo.patch(running),
  });
  expect(restored.tasks[0].done).toBe(false);
  expect(restored.tasks[1].note).toBe("changed");
  expect(restored.timer.running).toBe(true);
  expect(restored.currentId).toBe("b");
  expect(undo.patch({ ...running, activeDate: "2099-01-01" })).toBeNull();
});
it("restores only the deleted idea", () => {
  const data = seed(),
    a = { type: "ideaRemove", id: "c" },
    after = transition(data, a);
  const patch = undoFor(data, a, after).patch({
    ...after,
    ideas: [{ id: "d" }],
  });
  expect(patch.ideas.map((i) => i.id).sort()).toEqual(["c", "d"]);
});
it("reverses moves and step removal without restoring a stale snapshot", () => {
  const data = seed();
  data.tasks[0].steps = [{ text: "1" }];
  for (const a of [
    { type: "moveTask", id: "a", otherId: "b" },
    { type: "updateTask", id: "a", patch: { steps: [] } },
  ]) {
    const after = transition(data, a);
    expect(undoFor(data, a, after).patch(after).tasks).toEqual(data.tasks);
  }
});

it("applies undo after the timer commits, not before", () => {
  const now = Date.now(),
    data = seed();
  data.tasks[0].steps = [{ text: "重試" }];
  data.timer = {
    ...data.timer,
    running: true,
    startedAt: now - 15000,
    duration: 15,
    elapsed: 0,
  };
  const action = { type: "updateTask", id: "a", patch: { steps: [] } };
  const next = transition(data, action, now - 500);
  const restored = transition(
    next,
    { type: "undo", undo: undoFor(data, action, next) },
    now,
  );
  expect(restored.tasks[0].steps).toEqual(data.tasks[0].steps);
  expect(restored.tasks[0].totalSec).toBe(135);
  expect(restored.tasks[0].focusSpans).toHaveLength(1);
});

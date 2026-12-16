import { expect, it } from "vitest";
import { normalizeData, transition, advanceTime } from "./model.js";
import { defaultData } from "./seed.js";
const at = +new Date(2026, 11, 16, 23, 58);
const base = () =>
  transition(
    normalizeData(defaultData(), at),
    { type: "addTask", title: "work" },
    at,
  );
it("keeps notes on their original date across midnight", () => {
  const data = transition(
    base(),
    { type: "dayNote", date: "2026-12-16", note: { next: "work" } },
    at,
  );
  expect(advanceTime(data, at + 180000).dayNotes?.["2026-12-16"]).toEqual({
    next: "work",
  });
});
it("stores only active spans across pause, midnight and timeout", () => {
  let d = transition(base(), { type: "start" }, at);
  d = transition(d, { type: "pause" }, at + 30000);
  d = transition(d, { type: "start" }, at + 90000);
  d = advanceTime(d, at + 1800000);
  expect(d.history[0].tasks[0].focusSpans).toEqual([
    { at, until: at + 30000 },
    { at: at + 90000, until: at + 120000 },
  ]);
  expect(d.tasks[0].focusSpans).toEqual([
    { at: at + 120000, until: at + 1560000 },
  ]);
});

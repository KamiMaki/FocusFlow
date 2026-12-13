import { expect, it } from "vitest";
import * as thinking from "./thinking.js";
import { normalizeData, transition } from "./model.js";
const now = Date.now();
const task = {
  id: "a",
  title: "補測訂單 API",
  project: "商店",
  kind: "工作",
  tags: ["訂單"],
  estimateMin: 25,
};
const prior = {
  ...task,
  id: "b",
  done: true,
  totalSec: 1800,
  adjust: "先補測試",
  cycle: { deliveredAt: 1 },
};
const data = normalizeData(
  {
    tasks: [task, prior],
    history: [{ tasks: [{ ...prior, done: false, totalSec: 900 }] }],
  },
  now,
);
it("counts only matching completed deliveries once, including prior-day time, with no estimate for sparse history", () => {
  const other = [
    { ...prior, id: "c", project: "別的" },
    { ...prior, id: "d", kind: "個人" },
    { ...prior, id: "e", cycle: null },
    { ...prior, id: "f", totalSec: 0 },
    { ...prior, id: "g", tags: ["退貨"], title: "退款" },
  ];
  const result = thinking.experience(
    { ...data, tasks: [...data.tasks, ...other] },
    task,
  );
  expect(result.cases).toMatchObject([
    { id: "b", minutes: 45, lesson: "先補測試" },
  ]);
  expect(result.median).toBeNull();
  expect(result.p80).toBeNull();
});
it("shows the median from three deliveries and P80 from ten using observed focus only", () => {
  const samples = Array.from({ length: 10 }, (_, i) => ({
    ...prior,
    id: i,
    totalSec: (i + 1) * 60,
    cycle: null,
    review: { acceptedAt: 1 },
  }));
  const summary = (n) =>
    thinking.experience({ tasks: samples.slice(0, n), history: [] }, task);
  expect(summary(3)).toMatchObject({ median: 2, p80: null });
  expect(summary(10)).toMatchObject({ median: 5.5, p80: 8 });
});
it("writes replies to their original tasks after navigation without overwriting unrelated notes", async () => {
  let state = normalizeData(
    {
      tasks: [task, { ...task, id: "c", title: "另一件" }],
      settings: { model: "test/mock" },
    },
    now,
  );
  const send = (a) => (state = transition(state, a, now));
  const request = async (path, body) => {
    expect(path).toEqual("generate");
    expect(body.prompt).toContain("如何驗收");
    expect(body.prompt).not.toContain("另一件");
    return { text: "先驗證付款" };
  };
  const done = thinking.discuss(send, request, task.id, "如何驗收");
  send({ type: "select", id: "c" });
  send({ type: "updateTask", id: "a", patch: { note: "保留" } });
  await done;
  expect(state.tasks[0]).toMatchObject({
    note: "保留",
    thoughts: [
      { question: "如何驗收", answer: "先驗證付款", model: "test/mock" },
    ],
  });
  expect(state.tasks[1].thoughts).toBeUndefined();
});
it("creates independent cycles only after a valid split, keeping the original record and blocking duplicate clicks", () => {
  const first = {
    ...task,
    steps: [{ text: "保留" }],
    session: { id: "a" },
    boardLink: { id: 123 },
    confirmedPlanId: "v1",
  };
  const before = normalizeData({ tasks: [first] }, now);
  const titles = "接收訂單\n驗證結帳";
  expect(thinking.splitPreview(before, first, "A\n A").error).toBeTruthy();
  expect(
    thinking.splitPreview(before, { ...first, reviewReady: {} }, titles).error,
  ).toBeTruthy();
  const split = thinking.splitCycles(before, first.id, titles, now);
  expect(split.tasks).toHaveLength(2);
  expect(split.tasks[0]).toMatchObject({
    title: "接收訂單",
    id: "a",
    steps: first.steps,
    boardLink: first.boardLink,
    confirmedPlanId: null,
  });
  expect(split.tasks[1]).toMatchObject({
    title: "驗證結帳",
    project: first.project,
    kind: first.kind,
    tags: first.tags,
    steps: [],
    totalSec: 0,
  });
  expect(split.tasks[1].boardLink).toBeUndefined();
  expect(split.tasks[1].session).toBeNull();
  expect(split.tasks[1].id).not.toEqual(first.id);
  expect(thinking.splitCycles(split, first.id, titles, now)).toBe(split);
  expect(before.tasks).toHaveLength(1);
});
it("keeps confirmed versions separate from new drafts and treats unentered estimates as unknown", () => {
  const first = { ...task, ...thinking.saveVersion(task, "A", "", now) };
  expect(first.confirmedPlanId).toBeUndefined();
  expect(first.planVersions[0].estimateMin).toBeNull();
  first.confirmedPlanId = first.planVersions[0].id;
  const next = { ...first, ...thinking.saveVersion(first, "B", "40", now + 1) };
  expect(next.confirmedPlanId).toBe(first.confirmedPlanId);
  expect(next.planVersions).toMatchObject([
    { text: "A" },
    { text: "B", estimateMin: 40 },
  ]);
  expect(thinking.saveVersion(next, "B", "40", now + 2)).toBeNull();
  expect(thinking.saveVersion(next, "C", "-2", now + 2)).toBeNull();
  expect(thinking.saveVersion(next, " ", "", now + 2)).toBeNull();
});
it("prevents duplicate submissions and preserves a failed question for retry", async () => {
  let state = normalizeData(
    { tasks: [task], settings: { model: "test/mock" } },
    now,
  );
  const send = (a) => (state = transition(state, a, now));
  const fail = async () => {
    throw Error("服務無回應");
  };
  const first = thinking.discuss(send, fail, "a", "為什麼");
  expect(thinking.inFlight(state.tasks[0].thoughts[0].id)).toBe(true);
  expect(thinking.discuss(send, fail, "a", "為什麼")).toBeUndefined();
  await first;
  expect(state.tasks[0].thoughts).toMatchObject([
    { error: "服務無回應", question: "為什麼" },
  ]);
  expect(thinking.inFlight(state.tasks[0].thoughts[0].id)).toBe(false);
});
it("leaves confirmed plan, task notes and selected memory separate from other materials", () => {
  const text = thinking.makePrompt(
    {
      ...task,
      note: "不分享",
      planVersions: [
        { id: 1, text: "確定方案" },
        { id: 2, text: "尚未採用" },
      ],
      confirmedPlanId: 1,
    },
    "請幫我規劃",
  );
  expect(text).toContain("確定方案");
  expect(text).not.toContain("尚未採用");
  expect(text).not.toContain("不分享");
});

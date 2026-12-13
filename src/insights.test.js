import { expect, it } from "vitest";
import * as reports from "./insights.js";
import { normalizeData, transition } from "./model.js";
const friday = new Date(2026, 11, 11, 18, 0).getTime();
const task = { id: "a", title: "付款紀錄", project: "商店", totalSec: 120 };
const settings = {
  autoInsights: {
    enabled: true,
    startedAt: friday - 3600000,
    dayTime: "17:30",
    weekTime: "17:40",
  },
};
const data = normalizeData({ settings, tasks: [task] }, friday);
it("opt-in drafts are due on workdays and Fridays, oldest first with one copy per local period", () => {
  expect(reports.dueDraft({ ...data, settings: {} }, friday)).toBeNull();
  expect(reports.dueDraft(data, friday - 31 * 60000)).toBeNull();
  expect(reports.dueDraft(data, friday)).toMatchObject({
    period: "day",
    date: "2026-12-11",
  });
  const docs = [{ insightKey: "day/2026-12-11" }];
  expect(reports.dueDraft({ ...data, documents: docs }, friday)).toMatchObject({
    period: "week",
    date: "2026-12-11",
  });
  expect(
    reports.dueDraft(
      { ...data, documents: [...docs, { insightKey: "week/2026-12-11" }] },
      friday + 86400000,
    ),
  ).toBeNull();
});
it("limits drafts to selected projects, sums time slices and keeps raw feedback out of model statistics", () => {
  const state = {
    ...data,
    tasks: [
      {
        ...task,
        done: true,
        review: { acceptedAt: friday - 60000 },
        adjust: "機密心得",
      },
      { ...task, id: "c", project: "個人", totalSec: 500, title: "秘密" },
    ],
    history: [{ date: "2026-12-10", tasks: [{ ...task, totalSec: 60 }] }],
    settings: { autoInsights: { ...settings.autoInsights, project: "商店" } },
  };
  const draft = reports.makeDraft(
    state,
    { key: "week/2026-12-11", period: "week", date: "2026-12-11" },
    friday,
  );
  expect(draft.insightStats).toMatchObject({
    focusSec: 180,
    done: 1,
    accepted: 1,
  });
  expect(draft.body).toContain("機密心得");
  expect(draft.body).not.toContain("秘密");
  expect(JSON.stringify(draft.insightStats)).not.toContain("機密");
});
it("writes one draft, never overwrites edits, and only passes numbers to a pinned model", async () => {
  let state = {
    ...data,
    settings: {
      ...settings,
      model: "intranet/local",
      autoInsights: {
        ...settings.autoInsights,
        analysis: true,
        model: "intranet/local",
      },
    },
  };
  const send = (a) => (state = transition(state, a, friday));
  let prompt = "";
  const request = async (path, body) => {
    prompt = body.prompt;
    return { text: "優先驗收" };
  };
  const run = reports.generateDue(send, friday, request);
  expect(state.documents.length).toBe(1);
  const concurrent = reports.generateDue(send, friday, request);
  send({
    type: "patch",
    patch: { documents: [{ ...state.documents[0], body: "我的修改" }] },
  });
  await Promise.all([concurrent, run]);
  expect(prompt).not.toContain(task.title);
  expect(prompt).toContain("focusSec");
  expect(state.documents[0].body).toBe("我的修改");
  expect(state.documents[0].insightStatus).toContain("保留");
  await reports.generateDue(send, friday, request);
  expect(state.documents).toHaveLength(2);
  expect(state.documents[0].body).toContain("優先驗收");
  await reports.generateDue(send, friday, request);
  expect(state.documents).toHaveLength(2);
});
it("keeps the local record when model is unavailable and caps waits at the start of the period", async () => {
  const config = {
    ...settings.autoInsights,
    analysis: true,
    model: "test/local",
  };
  let state = {
    ...data,
    tasks: [
      {
        ...task,
        cycle: { entries: [{ stage: "waiting", at: friday - 86400000 }] },
      },
    ],
    settings: { model: "test/local", autoInsights: config },
  };
  const send = (a) => (state = transition(state, a, friday));
  await reports.generateDue(send, friday, async () => {
    throw Error("offline");
  });
  expect(state.documents[0].insightStats.waitingSec).toBe(18 * 3600);
  expect(state.documents[0].insightStatus).toContain("保留數字版");
  state.settings.model = "different/model";
  await reports.generateDue(send, friday, async () => {
    throw Error("unexpected");
  });
  expect(state.documents[0].insightStatus).toContain("模型已變更");
});
it("does not save a draft for a project that is no longer available", () => {
  const stale = {
    ...data,
    settings: { autoInsights: { ...settings.autoInsights, project: "已取消" } },
  };
  expect(reports.dueDraft(stale, friday)).toBeNull();
});

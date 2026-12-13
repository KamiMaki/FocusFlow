import { describe, it, expect } from "vitest";
import {
  normalizeData,
  isWaiting,
  transition,
  timerElapsed,
  liveFocusSeconds,
  dueIdeas,
  dueTasks,
  createIdea,
  planSummary,
} from "./model.js";
import { defaultData } from "./seed.js";
const baseTime = new Date(2026, 8, 5, 10).getTime();
const setup = (mode = "pomodoro", now = baseTime) => {
  let d = normalizeData({ ...defaultData(), mode }, now);
  d = transition(
    d,
    { type: "addTask", title: "第一件事", estimateMin: 50 },
    now,
  );
  d = transition(
    d,
    { type: "addTask", title: "第二件事", estimateMin: 25 },
    now,
  );
  return d;
};
const start = (d, now = baseTime) => transition(d, { type: "start" }, now);

describe("focus time accounting", () => {
  it("credits work when switching tasks; switching back does not lose or double count it", () => {
    let d = start(setup());
    const first = d.currentId;
    d = transition(d, { type: "select", id: d.tasks[1].id }, baseTime + 90000);
    expect(d.tasks[0].totalSec).toBe(90);
    expect(d.timer.running).toBe(false);
    d = start(d, baseTime + 100000);
    d = transition(d, { type: "select", id: first }, baseTime + 160000);
    expect(d.tasks.map((t) => t.totalSec)).toEqual([90, 60]);
    expect(liveFocusSeconds(d, baseTime + 200000)).toBe(0);
  });
  it("caps a throttled pomodoro at its planned end and records it exactly once", () => {
    let d = start(setup());
    d = transition(d, { type: "tick" }, baseTime + 3600000);
    expect(d.timer.phase).toBe("focusDone");
    expect(d.timer.running).toBe(false);
    expect(d.tasks[0].totalSec).toBe(1500);
    expect(transition(d, { type: "tick" }, baseTime + 4000000)).toBe(d);
    d = start(d, baseTime + 4100000);
    d = transition(d, { type: "pause" }, baseTime + 4160000);
    expect(d.tasks[0].totalSec + liveFocusSeconds(d, baseTime + 4160000)).toBe(
      1560,
    );
  });
  it("excludes pauses and breaks from work, including completing a task during a break", () => {
    let d = start(setup());
    d = transition(d, { type: "pause" }, baseTime + 60000);
    d = start(d, baseTime + 600000);
    expect(timerElapsed(d, baseTime + 660000)).toBe(120);
    d = transition(d, { type: "break" }, baseTime + 660000);
    expect(d.tasks[0].totalSec).toBe(120);
    expect(liveFocusSeconds(d, baseTime + 720000)).toBe(0);
    d = transition(d, { type: "complete", id: d.currentId }, baseTime + 750000);
    expect(d.tasks[0].totalSec).toBe(120);
  });
  it("credits elapsed work before changing timer modes", () => {
    let d = start(setup("stopwatch"));
    d = transition(d, { type: "mode", mode: "pomodoro" }, baseTime + 300000);
    expect(d.tasks[0].totalSec).toBe(300);
    expect(d.timer.running).toBe(false);
    expect(timerElapsed(d, baseTime + 600000)).toBe(0);
  });
  it("recovers a running timer on reload using its original timestamp", () => {
    const d = start(setup());
    const restored = normalizeData(
      JSON.parse(JSON.stringify(d)),
      baseTime + 600000,
    );
    expect(timerElapsed(restored, baseTime + 600000)).toBe(600);
    expect(restored.timer.running).toBe(true);
  });
  it("never starts on an empty or completed task list", () => {
    let d = normalizeData(defaultData(), baseTime);
    expect(start(d).timer.running).toBe(false);
    d = transition(d, { type: "addTask", title: "唯一任務" }, baseTime);
    d = transition(d, { type: "complete", id: d.currentId }, baseTime);
    expect(start(d).timer.running).toBe(false);
  });
  it("stops breaks after their duration and does not auto-start work", () => {
    let d = transition(setup(), { type: "break" }, baseTime);
    d = transition(d, { type: "tick" }, baseTime + 600000);
    expect(d.timer.phase).toBe("breakDone");
    expect(d.timer.running).toBe(false);
    expect(d.tasks[0].totalSec).toBe(0);
  });
  it("splits a live stopwatch across local midnight and retains task notes", () => {
    const before = new Date(2026, 8, 5, 23, 59).getTime();
    const after = new Date(2026, 8, 6, 0, 1).getTime();
    let d = setup("stopwatch", before);
    d = transition(
      d,
      {
        type: "updateTask",
        id: d.currentId,
        patch: { note: "不要遺失", steps: [{ text: "下一步" }] },
      },
      before,
    );
    d = start(d, before);
    d = transition(d, { type: "tick" }, after);
    expect(d.history[0].tasks[0].totalSec).toBe(60);
    expect(d.history[0].tasks[0].note).toBe("不要遺失");
    expect(d.tasks[0].totalSec).toBe(0);
    expect(timerElapsed(d, after)).toBe(60);
    d = transition(d, { type: "select", id: d.tasks[1].id }, after);
    expect(d.tasks[0].totalSec).toBe(60);
  });
  it("splits a pomodoro at midnight without extending the original end", () => {
    const before = new Date(2026, 8, 5, 23, 50).getTime();
    const after = new Date(2026, 8, 6, 0, 30).getTime();
    let d = start(setup("pomodoro", before), before);
    d = transition(d, { type: "tick" }, after);
    expect(d.history[0].tasks[0].totalSec).toBe(600);
    expect(d.tasks[0].totalSec).toBe(900);
    expect(d.timer.phase).toBe("focusDone");
  });
  it("does not attribute an already finished pomodoro to a later day after sleep", () => {
    let d = start(setup());
    d = transition(d, { type: "tick" }, new Date(2026, 8, 7, 10).getTime());
    expect(
      d.history.find((h) => h.date === "2026-09-05").tasks[0].totalSec,
    ).toBe(1500);
    expect(d.tasks[0].totalSec).toBe(0);
  });
  it("keeps the remaining round when a paused pomodoro resumes after midnight", () => {
    const before = new Date(2026, 8, 5, 23, 50).getTime();
    const after = new Date(2026, 8, 6, 0, 5).getTime();
    let d = start(setup("pomodoro", before), before);
    d = transition(d, { type: "pause" }, before + 300000);
    d = transition(d, { type: "tick" }, after);
    d = start(d, after);
    d = transition(d, { type: "tick" }, after + 1200000);
    expect(d.history[0].tasks[0].totalSec).toBe(300);
    expect(d.tasks[0].totalSec).toBe(1200);
    expect(d.timer.phase).toBe("focusDone");
  });
});

describe("distraction reminders and planning", () => {
  it("snoozes a target day reminder and only re-arms it when the schedule changes", () => {
    let d = transition(
      setup(),
      {
        type: "addTask",
        title: "準備簡報",
        targetDate: "2026-09-05",
      },
      baseTime,
    );
    const id = d.tasks.at(-1).id;
    expect(dueTasks(d, baseTime).map((t) => t.id)).toEqual([id]);
    d = transition(d, { type: "taskNotified", ids: [id] }, baseTime);
    expect(dueTasks(d, baseTime)[0].notifiedAt).toBe(baseTime);
    d = transition(d, { type: "taskSnooze", id }, baseTime);
    expect(dueTasks(d, baseTime)).toHaveLength(0);
    const later = baseTime + 600000;
    expect(dueTasks(d, later)[0].notifiedAt).toBeNull();
    d = transition(d, { type: "taskDismiss", id }, later);
    d = transition(
      d,
      { type: "updateTask", id, patch: { note: "備忘" } },
      later,
    );
    expect(dueTasks(normalizeData(d, later), later)).toHaveLength(0);
    d = transition(
      d,
      { type: "updateTask", id, patch: { remindAt: later + 1 } },
      later,
    );
    expect(dueTasks(d, later)).toHaveLength(0);
    expect(dueTasks(d, later + 1)).toHaveLength(1);
    d = transition(d, { type: "complete", id }, later + 1);
    expect(dueTasks(d, later + 1)).toHaveLength(0);
  });
  it("also surfaces overdue ideas without an explicit reminder until dismissed", () => {
    const idea = {
      ...createIdea("買茶", "none", "", setup(), baseTime),
      targetDate: "2026-09-04",
    };
    const d = transition(setup(), { type: "capture", idea }, baseTime);
    expect(dueIdeas(d, baseTime)).toHaveLength(1);
    const next = transition(d, { type: "ideaDismiss", id: idea.id }, baseTime);
    expect(dueIdeas(next, baseTime)).toHaveLength(0);
  });
  it("keeps classification, source, timestamps and plan across promotion and completion", () => {
    let d = setup();
    const meta = {
      tags: ["客戶", "Q3"],
      kind: "溝通",
      priority: "高",
      targetDate: "2026-09-08",
    };
    const idea = createIdea("確認規格", "30", "", d, baseTime);
    d = transition(d, { type: "capture", idea }, baseTime);
    d = transition(
      d,
      {
        type: "ideaSchedule",
        id: idea.id,
        patch: { ...idea, ...meta, text: "回覆規格" },
      },
      baseTime,
    );
    const steps = [{ text: "確認交期", done: false }];
    const session = { id: "ses_a", title: "需求", directory: "/tmp" };
    d = transition(
      d,
      { type: "promote", id: idea.id, steps, session },
      baseTime + 100,
    );
    const task = d.tasks.at(-1);
    expect(task).toMatchObject({
      ...meta,
      title: "回覆規格",
      remindAt: idea.remindAt,
      sourceIdeaId: idea.id,
      createdAt: baseTime + 100,
      steps,
      session,
    });
    expect(d.ideas[0]).toMatchObject({
      createdAt: baseTime,
      completedAt: baseTime + 100,
    });
    d = transition(d, { type: "complete", id: task.id }, baseTime + 200);
    expect(d.tasks.at(-1).completedAt).toBe(baseTime + 200);
    d = transition(d, { type: "reopen", id: task.id }, baseTime + 300);
    expect(d.tasks.at(-1).completedAt).toBeNull();
    const old = normalizeData({ tasks: [{ id: "old" }] }, baseTime);
    expect(old.tasks[0]).toMatchObject({
      tags: [],
      priority: "中",
      kind: "工作",
      createdAt: null,
    });
  });
  it("keeps break reminders waiting, then releases them on pause without stopping capture time", () => {
    let d = start(setup());
    const idea = createIdea("晚點查資料", "break", "", d, baseTime + 30000);
    d = transition(d, { type: "capture", idea }, baseTime + 30000);
    expect(d.timer.running).toBe(true);
    expect(dueIdeas(d, baseTime + 60000)).toHaveLength(0);
    d = transition(d, { type: "pause" }, baseTime + 120000);
    expect(dueIdeas(d, baseTime + 120000)).toHaveLength(1);
    expect(liveFocusSeconds(d, baseTime + 120000)).toBe(120);
  });
  it("releases break reminders when a pomodoro expires", () => {
    let d = start(setup());
    d = transition(
      d,
      { type: "capture", idea: createIdea("回訊息", "break", "", d, baseTime) },
      baseTime,
    );
    d = transition(d, { type: "tick" }, baseTime + 1500000);
    expect(dueIdeas(d, baseTime + 1500000)).toHaveLength(1);
  });
  it("shows new break reminders immediately when already resting", () => {
    const d = transition(setup(), { type: "break" }, baseTime);
    expect(createIdea("泡茶", "break", "", d, baseTime).readyAt).toBe(baseTime);
  });
  it("keeps overdue timed reminders after reload, snoozes once, and cancels them", () => {
    let d = setup();
    const idea = createIdea("回信", "10", "", d, baseTime);
    d = transition(d, { type: "capture", idea }, baseTime);
    d = normalizeData(d, baseTime + 660000);
    expect(dueIdeas(d, baseTime + 660000)).toHaveLength(1);
    d = transition(d, { type: "ideaSnooze", id: idea.id }, baseTime + 660000);
    expect(dueIdeas(d, baseTime + 660000)).toHaveLength(0);
    expect(dueIdeas(d, baseTime + 1260000)).toHaveLength(1);
    d = transition(d, { type: "ideaDismiss", id: idea.id }, baseTime + 1260000);
    expect(dueIdeas(d, baseTime + 2000000)).toHaveLength(0);
  });
  it("rejects invalid or past custom reminders", () => {
    for (const value of ["", "not-a-date", "2020-01-01T10:00"])
      expect(() => createIdea("x", "custom", value, setup(), baseTime)).toThrow(
        "未來",
      );
  });
  it("promotes a distraction into a task once and stops its reminders", () => {
    let d = setup();
    const idea = createIdea("買東西", "break", "", d, baseTime);
    d = transition(d, { type: "capture", idea }, baseTime);
    d = transition(d, { type: "promote", id: idea.id }, baseTime);
    d = transition(d, { type: "promote", id: idea.id }, baseTime);
    expect(d.tasks.filter((t) => t.title === "買東西")).toHaveLength(1);
    expect(d.tasks.at(-1).project).toBe("未分類");
    expect(dueIdeas(d, baseTime)).toHaveLength(0);
  });
  it("migrates legacy ideas without inventing reminders or losing old elapsed time", () => {
    const d = normalizeData(
      {
        ...setup(),
        timer: undefined,
        elapsed: 180,
        ideas: [{ text: "舊想法", time: "09:00" }],
      },
      baseTime,
    );
    expect(d.ideas[0].text).toBe("舊想法");
    expect(d.ideas[0].id).toBeTruthy();
    expect(dueIdeas(d, baseTime)).toHaveLength(0);
    expect(liveFocusSeconds(d, baseTime)).toBe(180);
  });
  it("calculates remaining effort and shows time that exceeds the daily budget", () => {
    let d = setup();
    d.settings.dailyMinutes = 60;
    d = start(d);
    const summary = planSummary(d, baseTime + 600000);
    expect(summary).toEqual({ spent: 10, remaining: 65, budget: 60, over: 15 });
  });
});

it("stops timing for the completion dialog without counting an interruption", () => {
  const d = transition(
    start(setup()),
    { type: "pause", silent: true },
    baseTime + 60000,
  );
  expect(d.pauses).toHaveLength(0);
  expect(d.timer.running).toBe(false);
  expect(
    transition(d, { type: "complete", id: d.currentId }, baseTime + 90000)
      .tasks[0].totalSec,
  ).toBe(60);
});

describe("shared workspace options", () => {
  it("registers a new project and kind from the inbox, preserving both on promotion", () => {
    let data = setup();
    const idea = {
      ...createIdea("整理驗收清單", "none", "", data, baseTime),
      project: "帳務",
      kind: "驗收",
    };
    data = transition(data, { type: "capture", idea }, baseTime);
    expect(data.projects).toContain("帳務");
    expect(data.kinds).toContain("驗收");
    data = transition(data, { type: "promote", id: idea.id }, baseTime);
    expect(data.tasks.at(-1)).toMatchObject({ project: "帳務", kind: "驗收" });
    expect(data.projects).not.toContain("來自 Idea");
    data = transition(
      data,
      {
        type: "updateTask",
        id: data.currentId,
        patch: { project: "後台", kind: "維運" },
      },
      baseTime,
    );
    expect(data.projects).toContain("後台");
    expect(data.kinds).toContain("維運");
  });
});

it("reassigns active references when managing a project or category and preserves original history", () => {
  let data = setup();
  data = transition(
    data,
    { type: "addTask", title: "測試", project: "P", kind: "QA" },
    baseTime,
  );
  data = {
    ...data,
    documents: [{ title: "案例", project: "P", kind: "測試案例" }],
    ideas: [{ text: "草稿", project: "P", kind: "QA" }],
    history: [{ date: "2025-01-21", tasks: [{ project: "P" }] }],
  };
  data = transition(
    data,
    { type: "renameProject", oldName: "P", name: "Q" },
    baseTime,
  );
  expect(data.documents[0].project).toBe("Q");
  expect(data.ideas[0].project).toBe("Q");
  data = transition(
    data,
    { type: "renameKind", oldName: "QA", name: "品質" },
    baseTime,
  );
  expect(data.ideas[0].kind).toBe("品質");
  expect(data.tasks.at(-1).kind).toBe("品質");
  data = transition(data, { type: "removeProject", name: "Q" }, baseTime);
  data = transition(data, { type: "removeKind", name: "品質" }, baseTime);
  expect(data.documents[0]).toMatchObject({
    project: "未分類",
    kind: "測試案例",
  });
  expect(data.ideas[0]).toMatchObject({ project: "未分類", kind: "工作" });
  expect(data.history[0].tasks[0].project).toBe("P");
  expect(
    transition(data, { type: "removeKind", name: "個人" }, baseTime).kinds,
  ).toContain("個人");
});

it("keeps the current task while sorting, then picks the next ranked task and closes its cycle", () => {
  let data = start(setup());
  const id = data.currentId;
  data = transition(
    data,
    {
      type: "updateTask",
      id,
      patch: {
        cycle: { entries: [{ stage: "review", at: baseTime, focusSec: 0 }] },
      },
    },
    baseTime,
  );
  data = transition(
    data,
    { type: "addTask", title: "先處理", targetDate: "2025-01-01" },
    baseTime,
  );
  expect(data.currentId).toBe(id);
  data = transition(data, { type: "complete", id }, baseTime + 60000);
  expect(data.currentId).toBe(data.tasks.at(-1).id);
  expect(data.tasks[0].cycle).toMatchObject({
    closedAt: baseTime + 60000,
    entries: [{ endFocusSec: 60 }],
  });
  expect(data.timer.running).toBe(false);
});

it("swaps the two visible tasks without moving hidden records", () => {
  let data = setup();
  data = transition(data, { type: "addTask", title: "第三件" }, baseTime);
  const [first, second, last] = data.tasks;
  const moved = transition(
    data,
    { type: "moveTask", id: first.id, otherId: last.id },
    baseTime,
  );
  expect(moved.tasks).toEqual([last, second, first]);
  expect(moved.currentId).toBe(first.id);
});

describe("parallel AI work", () => {
  const wait = (d, seconds) =>
    transition(
      d,
      { type: "cycleStage", id: d.currentId, stage: "waiting" },
      baseTime + seconds * 1000,
    );
  it("tracks multiple waits without crediting AI time and switches only the reviewed task", () => {
    let d = wait(start(setup()), 10);
    expect(d.timer.running).toBe(false);
    const [a, b] = d.tasks;
    d = transition(d, { type: "select", id: b.id }, baseTime + 20000);
    d = wait(start(d, baseTime + 20000), 45);
    expect(d.tasks.filter(isWaiting)).toHaveLength(2);
    d = transition(d, { type: "addTask", title: "前景任務" }, baseTime + 49000);
    d = transition(d, { type: "select", id: d.tasks[2].id }, baseTime + 50000);
    d = transition(
      start(d, baseTime + 50000),
      { type: "reviewWaiting", id: a.id },
      baseTime + 120000,
    );
    expect(d.currentId).toBe(a.id);
    expect(d.tasks.map((t) => t.totalSec)).toEqual([10, 25, 70]);
    expect(d.tasks[0].cycle.entries).toMatchObject([
      {
        stage: "waiting",
        focusSec: 10,
        endFocusSec: 10,
        until: baseTime + 120000,
      },
      { stage: "code", focusSec: 10 },
    ]);
    expect(d.tasks.filter(isWaiting).map((t) => t.id)).toEqual([b.id]);
    expect(liveFocusSeconds(d, baseTime + 130000)).toBe(10);
    expect(
      transition(d, { type: "reviewWaiting", id: a.id }, baseTime + 130000),
    ).toBe(d);
  });
  it("resuming the same waiting task closes its wait before the timer restarts", () => {
    const d = start(wait(start(setup()), 8), baseTime + 90000);
    expect(d.tasks[0].cycle.entries.at(-1)).toMatchObject({
      stage: "code",
      focusSec: 8,
    });
    const end = transition(
      d,
      { type: "complete", id: d.currentId },
      baseTime + 92000,
    );
    expect(end.tasks[0].totalSec).toBe(10);
  });
  it("prefers actionable tasks before waiting tasks and ignores closed waits", () => {
    let d = wait(setup(), 0);
    const [a, b] = d.tasks;
    d = transition(
      d,
      { type: "addTask", title: "第三", priority: "低" },
      baseTime,
    );
    d = transition(d, { type: "select", id: b.id }, baseTime);
    d = transition(d, { type: "complete", id: b.id }, baseTime);
    expect(d.currentId).toBe(d.tasks[2].id);
    expect(normalizeData({ ...d, currentId: null }, baseTime).currentId).toBe(
      d.currentId,
    );
    d = transition(d, { type: "complete", id: d.currentId }, baseTime);
    expect(d.currentId).toBe(a.id);
    d = transition(d, { type: "complete", id: a.id }, baseTime);
    expect(d.tasks.filter(isWaiting)).toHaveLength(0);
    d = transition(d, { type: "reopen", id: a.id }, baseTime);
    expect(d.tasks.filter(isWaiting)).toHaveLength(0);
  });
});

it("can review the waiting current task while on a break", () => {
  let d = setup();
  d = transition(
    d,
    { type: "cycleStage", id: d.currentId, stage: "waiting" },
    baseTime,
  );
  d = transition(d, { type: "break" }, baseTime + 1000);
  d = transition(
    d,
    { type: "reviewWaiting", id: d.currentId },
    baseTime + 25000,
  );
  expect(d.timer).toMatchObject({ phase: "focus", running: true });
  expect(d.tasks[0].cycle.entries.at(-1)).toMatchObject({
    stage: "code",
    focusSec: 0,
  });
});

it("keeps archived reports intact when moving completed work on the project board", () => {
  const archived = { project: "P", done: true, boardLink: { id: 23 } };
  const oldName = { project: "P", boardProject: "X" };
  const d = {
    ...setup(),
    projects: ["P", "X", "未分類"],
    history: [{ tasks: [archived, oldName] }, { date: "2019-01-01" }],
  };
  const renamed = transition(
    d,
    { type: "renameProject", oldName: "P", name: "Q" },
    baseTime,
  );
  expect(renamed.history[0].tasks).toEqual([
    { ...archived, boardProject: "Q" },
    oldName,
  ]);
  const removed = transition(
    renamed,
    { type: "removeProject", name: "Q" },
    baseTime,
  );
  expect(removed.history[0].tasks).toEqual([
    { ...archived, boardProject: "未分類" },
    oldName,
  ]);
  expect(archived.boardProject).toBeUndefined();
  expect(removed.history[1]).toEqual(d.history[1]);
});
it("ends only the matching AI wait at report publication and measures time before review", () => {
  let d = setup();
  const id = d.currentId;
  d = transition(
    d,
    { type: "patch", patch: { projectRepos: { 未分類: "D:/repo" } } },
    baseTime,
  );
  d = transition(d, { type: "cycleStage", id, stage: "waiting" }, baseTime);
  const event = {
    type: "reviewReady",
    id,
    head: "abc",
    at: baseTime + 20000,
    repo: "D:/repo",
  };
  d = transition(d, event, baseTime + 30000);
  expect(d.tasks[0].cycle.entries.at(-1).stage).toBe("ready");
  expect(transition(d, event, baseTime + 31000)).toBe(d);
  d = transition(d, { type: "reviewWaiting", id }, baseTime + 40000);
  expect(d.tasks[0].cycle.entries.map((e) => e.stage)).toEqual([
    "waiting",
    "ready",
    "code",
  ]);
  expect(
    d.tasks[0].cycle.entries[1].until - d.tasks[0].cycle.entries[1].at,
  ).toBe(20000);
  expect(d.timer.running).toBe(true);
});
it("keeps project repository bindings through rename and discards them on removal", () => {
  const base = {
    ...setup(),
    projects: ["未分類", "A"],
    projectRepos: { A: "D:/A" },
  };
  const d = transition(
    base,
    { type: "renameProject", oldName: "A", name: "B" },
    baseTime,
  );
  expect(d.projectRepos).toEqual({ B: "D:/A" });
  expect(
    transition(d, { type: "removeProject", name: "B" }, baseTime).projectRepos,
  ).toEqual({});
});
it("stops active review time on acceptance and preserves each revision for later lookup", () => {
  let d = setup();
  const id = d.currentId;
  d = transition(d, { type: "cycleStage", id, stage: "code" }, baseTime);
  d = transition(d, { type: "start" }, baseTime);
  const review = {
    head: "first",
    reportKey: "{}",
    approved: ["first"],
    acceptedAt: baseTime + 30000,
  };
  d = transition(d, { type: "saveReview", id, review }, baseTime + 30000);
  expect(d.timer.running).toBe(false);
  expect(d.tasks[0].cycle.entries.at(-1).stage).toBe("push");
  d = transition(
    d,
    {
      type: "saveReview",
      id,
      review: { head: "another", reportKey: "new", approved: [] },
    },
    baseTime + 40000,
  );
  expect(d.tasks[0].reviewHistory[0]).toMatchObject(review);
});
it("carries board preferences through project changes without reusing removed pins", () => {
  const data = {
    ...setup(),
    projects: ["未分類", "A", "B"],
    settings: { boardPins: ["A", "B"], boardFolded: ["A"] },
  };
  const renamed = transition(
    data,
    { type: "renameProject", oldName: "A", name: "C" },
    baseTime,
  );
  expect(renamed.settings).toMatchObject({
    boardPins: ["C", "B"],
    boardFolded: ["C"],
  });
  const removed = transition(
    renamed,
    { type: "removeProject", name: "C" },
    baseTime,
  );
  expect(removed.settings).toMatchObject({ boardPins: ["B"], boardFolded: [] });
  expect(data.settings.boardPins).toEqual(["A", "B"]);
});

import { expect, it } from "vitest";
import { projectRows } from "./board.js";

const now = new Date(2026, 11, 13, 14).getTime();
const project = "結帳";
const task = { id: 1, project, title: "付款", targetDate: "2026-12-12" };
const base = {
  projects: [project, "畫面", "未分類"],
  tasks: [task],
  history: [],
};

it("counts one latest task per id and tracks work carried across midnight", () => {
  const prior = { ...task, project: "畫面", totalSec: 31 };
  const complete = { ...task, id: 2, done: true };
  const history = [
    { tasks: [prior, complete] },
    { tasks: [prior, { ...complete, done: false }] },
  ];
  const rows = projectRows({ ...base, history }, now);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({
    project,
    total: 2,
    done: 1,
    overdue: 1,
    active: [task],
    planned: [],
    percent: 50,
  });
  expect(rows[1]).toMatchObject({
    project: "畫面",
    total: 0,
    active: [],
    planned: [],
    percent: 0,
  });
});

it("shows the current work, distinguishes waiting and review, and ignores closed cycles", () => {
  const cycle = (stage) => ({ entries: [{ stage }] });
  const tasks = [
    { ...task, cycle: cycle("code") },
    { ...task, id: 2, targetDate: "2026-12-13", cycle: cycle("waiting") },
    { ...task, id: 3, project: "畫面", done: true, cycle: cycle("review") },
  ];
  const rows = projectRows({ ...base, tasks, currentId: 2 }, now);
  expect(rows[0]).toMatchObject({
    active: [tasks[1], tasks[0]],
    waiting: 1,
    review: 1,
    current: tasks[1],
    overdue: 1,
  });
  expect(rows[1]).toMatchObject({ active: [], planned: [], percent: 100 });
});
it("separates active work from ordered plans and ignores orphan snapshots", () => {
  const planned = { ...task, id: 2, priority: "高", targetDate: "" };
  const active = { ...task, id: 3, steps: [{ done: true }] };
  const data = {
    ...base,
    tasks: [planned, task, active],
    history: [{ tasks: [{ ...task, id: 4 }] }],
  };
  expect(projectRows(data, now)[0]).toMatchObject({
    active: [active],
    planned: [task, planned],
    total: 3,
  });
  expect(
    projectRows(
      { ...data, currentId: 2, timer: { running: true, phase: "focus" } },
      now,
    )[0].active,
  ).toEqual([planned, active]);
  expect(projectRows({ ...data, currentId: 2 }, now)[0].planned).toEqual([
    planned,
    task,
  ]);
});

it("uses the historical project mapping without changing archived reports", () => {
  const archived = { ...task, id: 99, done: true, boardProject: "畫面" };
  const rows = projectRows({ ...base, history: [{ tasks: [archived] }] }, now);
  expect(rows[1].done).toBe(1);
  expect(rows[0].done).toBe(0);
  expect(archived.project).toBe(project);
});

it("keeps delivered work active until the user closes it", () => {
  const shipped = {
    ...task,
    cycle: { entries: [{ stage: "push" }], closedAt: now, deliveredAt: now },
  };
  expect(projectRows({ ...base, tasks: [shipped] }, now)[0].active).toEqual([
    shipped,
  ]);
});

import { expect, it } from "vitest";
import { projectRows, updateStatus } from "./board.js";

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
    status: "doing",
    percent: 50,
  });
  expect(rows[1]).toMatchObject({
    project: "畫面",
    total: 0,
    status: "todo",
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
    status: "review",
    waiting: 1,
    review: 1,
    current: tasks[1],
    overdue: 1,
  });
  expect(rows[1]).toMatchObject({ status: "done", review: 0, percent: 100 });
  expect(projectRows({ ...base, tasks: [tasks[1]] }, now)[0].status).toBe(
    "doing",
  );
  expect(projectRows({ ...base, currentId: 1 }, now)[0].status).toBe("todo");
  expect(
    projectRows(
      { ...base, currentId: 1, timer: { phase: "focus", running: true } },
      now,
    )[0].status,
  ).toBe("doing");
});

it("uses an explicit local override until reset, without mutating cards or the Azure link", () => {
  const data = {
    ...base,
    boardLinks: { [project]: { id: 432, state: "Active" } },
  };
  const patch = updateStatus(data, project, "done");
  const next = { ...data, ...patch };
  expect(projectRows(next, now)[0]).toMatchObject({
    status: "done",
    automatic: "todo",
    manual: true,
    done: 0,
  });
  expect(next.boardLinks[project].state).toBe("Active");
  expect(data.projectStatus).toBeUndefined();
  expect(updateStatus(next, project, "auto")).toEqual({ projectStatus: {} });
  expect(updateStatus(data, project, "bogus")).toBeNull();
  expect(updateStatus(data, "不存在", "todo")).toBeNull();
});

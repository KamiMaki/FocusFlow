import { todayKey } from "./logic.js";

export const columns = {
  todo: "待開始",
  doing: "進行中",
  review: "待確認",
  done: "已完成",
};

export function projectRows(data, now = Date.now()) {
  const today = todayKey(new Date(now));
  // Active records win, followed by snapshots in reverse chronological order.
  const latest = new Map();
  const worked = new Set();
  for (const tasks of [
    data.tasks,
    ...data.history.map((day) => day.tasks || []),
  ]) {
    for (const task of tasks) {
      const key = task.id ?? task;
      if (!latest.has(key)) latest.set(key, task);
      if (task.totalSec > 0) worked.add(key);
    }
  }
  const groups = new Map(data.projects.map((name) => [name, []]));
  for (const task of latest.values())
    groups.get(task.project || "未分類")?.push(task);
  const rows = [];
  for (const [project, tasks] of groups) {
    const total = tasks.length;
    if (project === "未分類" && !total) continue;
    const open = tasks.filter((t) => !t.done);
    const done = total - open.length;
    const overdue = open.filter(
      (t) => t.targetDate && t.targetDate < today,
    ).length;
    const percent = total ? Math.round((done / total) * 100) : 0;
    const current = open.find((t) => t.id === data.currentId);
    const active =
      current &&
      data.timer?.phase === "focus" &&
      (data.timer.running || data.timer.elapsed > 0);
    const stages = open
      .filter((t) => t.cycle?.closedAt == null)
      .map((t) => t.cycle?.entries?.at(-1)?.stage);
    const waiting = stages.filter((s) => s === "waiting").length;
    const review = stages.filter((s) =>
      ["review", "code", "report", "push"].includes(s),
    ).length;
    const started =
      active ||
      stages.some(Boolean) ||
      done > 0 ||
      open.some((t) => worked.has(t.id ?? t) || t.steps?.some((s) => s.done));
    const automatic =
      total && !open.length
        ? "done"
        : review
          ? "review"
          : started
            ? "doing"
            : "todo";
    const override = data.projectStatus?.[project];
    const manual = Object.hasOwn(columns, override);
    const status = manual ? override : automatic;
    rows.push({
      project,
      total,
      done,
      overdue,
      percent,
      status,
      current,
      waiting,
      review,
      manual,
      automatic,
      nextDate: open
        .map((t) => t.targetDate)
        .filter(Boolean)
        .sort()[0],
    });
  }
  return rows;
}

export function updateStatus(data, project, status) {
  if (!data.projects.includes(project)) return null;
  if (status !== "auto" && !Object.hasOwn(columns, status)) return null;
  const projectStatus = { ...data.projectStatus, [project]: status };
  if (status === "auto") delete projectStatus[project];
  return { projectStatus };
}

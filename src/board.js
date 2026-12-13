import { todayKey } from "./logic.js";
import { orderedTasks } from "./ordering.js";

export function projectRows(data, now = Date.now()) {
  const today = todayKey(new Date(now));
  const groups = new Map(
    data.projects.map((project) => [
      project,
      {
        project,
        active: [],
        planned: [],
        done: 0,
        overdue: 0,
        waiting: 0,
        review: 0,
      },
    ]),
  );
  const seen = new Set(),
    worked = new Set();
  // Only completed snapshots contribute to totals. Unfinished work lives in today's queue.
  for (const tasks of [
    data.tasks,
    ...data.history.map((day) => day.tasks || []),
  ]) {
    for (const task of tasks) {
      const key = task.id ?? task;
      if (task.totalSec > 0) worked.add(key);
      if (seen.has(key)) continue;
      seen.add(key);
      const group = groups.get(task.boardProject || task.project || "未分類");
      if (group && task.done) group.done++;
    }
  }
  for (const task of orderedTasks(data, now)) {
    const row = groups.get(task.project || "未分類");
    if (!row) continue;
    const stage =
      task.cycle?.closedAt == null && task.cycle?.entries?.at(-1)?.stage;
    const selected = task.id === data.currentId;
    if (selected) row.current = task;
    if (stage === "waiting") row.waiting++;
    if (["review", "ready", "code", "report", "push"].includes(stage))
      row.review++;
    if (task.targetDate && task.targetDate < today) row.overdue++;
    const timing =
      selected &&
      data.timer?.phase === "focus" &&
      (data.timer.running || data.timer.elapsed > 0);
    const started =
      timing ||
      stage ||
      task.cycle?.deliveredAt != null ||
      worked.has(task.id ?? task) ||
      task.steps?.some((s) => s.done);
    row[started ? "active" : "planned"].push(task);
  }
  return [...groups.values()]
    .map((row) => {
      const total = row.done + row.active.length + row.planned.length;
      return {
        ...row,
        total,
        percent: total ? Math.round((row.done / total) * 100) : 0,
      };
    })
    .filter((row) => row.project !== "未分類" || row.total);
}

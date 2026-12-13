import { hasReview, repoFor } from "./reviewFlow.js";
import { todayKey } from "./logic.js";
import { orderedTasks } from "./ordering.js";

export function projectRows(data, now = Date.now()) {
  const today = todayKey(new Date(now));
  const groups = new Map(
    data.projects.map((project) => [
      project,
      {
        project,
        pinned:
          Array.isArray(data.settings?.boardPins) &&
          data.settings.boardPins.includes(project),
        folded:
          Array.isArray(data.settings?.boardFolded) &&
          data.settings.boardFolded.includes(project),
        ready: new Set(),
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
    else if (hasReview(task) && repoFor(data, task) === task.reviewReady.repo)
      row.ready.add(task.id);
    if (["review", "ready", "code", "report", "push"].includes(stage))
      row.review++;
    if (task.targetDate && task.targetDate < today) row.overdue++;
    const timing =
      selected &&
      data.timer?.phase === "focus" &&
      (data.timer.running || data.timer.elapsed > 0);
    const started =
      timing ||
      row.ready.has(task.id) ||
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

export const boardFilters = {
  all: "全部",
  active: "進行中",
  planned: "計畫要做",
  ready: "待我驗收",
  waiting: "等候 AI",
  overdue: "逾期",
};

export function boardView(rows, search, filter, now) {
  const query = search.trim().toLowerCase();
  const today = todayKey(new Date(now));
  const counts = {
    all: 0,
    active: 0,
    planned: 0,
    ready: 0,
    waiting: 0,
    overdue: 0,
  };
  const matches = [];
  for (const row of rows) {
    if (!row.project.toLowerCase().includes(query)) continue;
    counts.all += row.active.length + row.planned.length;
    counts.active += row.active.length;
    counts.planned += row.planned.length;
    counts.ready += row.ready.size;
    counts.waiting += row.waiting;
    counts.overdue += row.overdue;
    if (filter === "all") {
      matches.push(row);
      continue;
    }
    const include = (task) => {
      if (filter === "ready") return row.ready.has(task.id);
      if (filter === "waiting")
        return (
          task.cycle?.closedAt == null &&
          task.cycle?.entries?.at(-1)?.stage === "waiting"
        );
      if (filter === "overdue")
        return task.targetDate && task.targetDate < today;
      return true;
    };
    const active = filter === "planned" ? [] : row.active.filter(include);
    const planned = filter === "active" ? [] : row.planned.filter(include);
    if (active.length || planned.length)
      matches.push({ ...row, active, planned });
  }
  return {
    matches: matches.sort((a, b) => Number(b.pinned) - Number(a.pinned)),
    counts,
  };
}

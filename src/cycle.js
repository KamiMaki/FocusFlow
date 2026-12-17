export const stages = {
  plan: "撰寫計畫",
  review: "審查計畫",
  waiting: "等待 AI 開發",
  ready: "待我驗收",
  code: "審查程式碼",
  report: "驗收報告",
  push: "準備 Push",
};

export function cycleLabel(cycle) {
  if (!cycle?.entries.length) return "";
  if (cycle.deliveredAt != null) return "已交付";
  if (cycle.closedAt != null) return "已結束，未記錄交付";
  return stages[cycle.entries.at(-1).stage];
}

export function moveCycle(cycle, stage, now, focusSec) {
  const entries = cycle?.entries || [];
  const previous = entries.at(-1);
  const at = Math.max(now, cycle?.closedAt ?? previous?.at ?? now);
  if (stage === "delivered") {
    if (previous?.stage !== "push" || cycle.closedAt != null) return cycle;
    return { ...finishCycle(cycle, at, focusSec), deliveredAt: at };
  }
  if (
    !Object.hasOwn(stages, stage) ||
    (previous?.stage === stage && cycle.closedAt == null)
  )
    return cycle;
  const past = finishCycle(cycle, at, focusSec)?.entries ?? [];
  return { entries: [...past, { stage, at, focusSec }] };
}

export function finishCycle(cycle, now, focusSec) {
  if (!cycle?.entries.length || cycle.closedAt != null) return cycle;
  const entries = [...cycle.entries];
  const last = entries.pop();
  const closedAt = Math.max(now, last.at);
  entries.push({ ...last, until: closedAt, endFocusSec: focusSec });
  return { ...cycle, entries, closedAt };
}

// Snapshots contain a daily timer total but a cumulative stage log.
// Only the latest log is needed, while the daily timer totals must be summed.
export function collectTasks(data, live) {
  const totals = new Map();
  const latest = new Map();
  for (const tasks of [
    data.tasks,
    ...data.history.map((day) => day.tasks || []),
  ]) {
    for (const task of tasks) {
      if (!latest.has(task.id)) latest.set(task.id, task);
      totals.set(task.id, (totals.get(task.id) || 0) + (task.totalSec || 0));
    }
  }
  totals.set(data.currentId, (totals.get(data.currentId) || 0) + live);
  return { totals, latest };
}

export function focusAt(data, id, live) {
  return collectTasks(data, live).totals.get(id) || 0;
}

export function cycleRows(data, now, live = 0) {
  const { totals, latest } = collectTasks(data, live);
  const rows = [];
  for (const task of latest.values()) {
    const cycle = task.cycle;
    if (!cycle?.entries?.length) continue;
    const timeline = cycle.entries.map((entry, index) => {
      const duration = Math.max(0, ((entry.until ?? now) - entry.at) / 1000);
      const end =
        entry.endFocusSec ??
        cycle.entries[index + 1]?.focusSec ??
        totals.get(task.id);
      return { ...entry, duration, focus: Math.max(0, end - entry.focusSec) };
    });
    const start = timeline[0].at;
    rows.push({
      id: task.id,
      title: task.title,
      project: task.project,
      label: cycleLabel(cycle),
      start,
      elapsed: Math.max(0, ((cycle.closedAt ?? now) - start) / 1000),
      focus: timeline.reduce((sum, t) => sum + t.focus, 0),
      waiting: timeline.reduce(
        (sum, t) => sum + (t.stage === "waiting" ? t.duration : 0),
        0,
      ),
      deliveredAt: cycle.deliveredAt,
      timeline,
    });
  }
  return rows.sort((a, b) => b.timeline.at(-1).at - a.timeline.at(-1).at);
}

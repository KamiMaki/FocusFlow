import { computeToday, fmtTime, nowHM, todayKey } from "./logic.js";
import { liveFocusSeconds } from "./model.js";

import { cycleLabel } from "./cycle.js";

function taskLine(task, from, now) {
  const wait =
    task.cycle?.entries
      .filter((e) => e.stage === "waiting")
      .reduce(
        (total, e) =>
          total +
          Math.max(0, Math.min(e.until ?? now, now) - Math.max(e.at, from)),
        0,
      ) || 0;
  const next = task.steps?.find((s) => !s.done);
  const details = [
    task.cycle && cycleLabel(task.cycle),
    wait > 0 && "等待 AI " + fmtTime(wait / 1000),
    task.done ? task.summary : next && "下一步 " + next.text,
    task.adjust && "待調整 " + task.adjust,
    !task.done && task.targetDate && "目標 " + task.targetDate,
  ].filter(Boolean);
  return [
    `- [${task.project}] ${task.title}（${fmtTime(task.totalSec)}）`,
    ...details,
  ].join(" · ");
}

export function buildReport(data, now, period) {
  const end = todayKey(new Date(now));
  const live = computeToday(
    data.tasks,
    data.pauses,
    data.currentId,
    liveFocusSeconds(data, now),
  );
  const week = period === "week";
  const monday = new Date(now);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const start = week ? todayKey(monday) : end;
  const from = new Date(start + "T00:00:00").getTime();
  const line = (t) => taskLine(t, from, now);
  const days = [
    ...data.history
      .filter((d) => d.date >= start && d.date < end)
      .sort((a, b) => a.date.localeCompare(b.date)),
    live,
  ];
  // Keep the most recent state of each task while adding its daily time slices.
  const merged = new Map();
  for (const day of days) {
    for (const task of day.tasks || []) {
      const id = task.id ?? task;
      const totalSec = (merged.get(id)?.totalSec || 0) + (task.totalSec || 0);
      merged.set(id, { ...task, totalSec });
    }
  }
  const tasks = [...merged.values()];
  const pauses = days.flatMap((d) => d.pauses || []);
  const seconds = tasks.reduce((sum, task) => sum + task.totalSec, 0);
  const done = tasks.filter((task) => task.done);
  const open = tasks.filter((task) => !task.done);
  return [
    week ? `# 工作週報 · ${start} 至 ${end}` : `# 工作日報 · ${end}`,
    `專注 ${fmtTime(seconds)} · 完成 ${done.length} 件 · 中斷 ${pauses.length} 次`,
    "",
    "## 已完成",
    ...(done.length ? done.map(line) : ["- 無"]),
    "",
    "## 待跟進",
    ...(open.length ? open.map(line) : ["- 無"]),
    "",
    "## 中斷原因",
    ...(pauses.length ? pauses.map((p) => "- " + p.reason) : ["- 無"]),
  ].join("\n");
}

export function planSteps(text, now = Date.now()) {
  const time = nowHM(new Date(now));
  return text
    .split("\n")
    .map((line) =>
      line
        .trim()
        .replace(/^(?:[-*•]|\d+[.、)])\s+/, "")
        .replace(/^\[[ xX]\]\s+/, "")
        .trim(),
    )
    .filter(Boolean)
    .map((text) => ({ text, done: false, time }));
}

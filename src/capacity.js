import { collectTasks } from "./cycle.js";
import { isWaiting, liveFocusSeconds } from "./model.js";
import { todayKey } from "./logic.js";
import { isDeferred } from "./later.js";
import { orderedTasks } from "./ordering.js";

export function capacity(data, now = Date.now()) {
  const date = todayKey(new Date(now)),
    choices = data.dayNotes?.[date]?.choices || {};
  const live = liveFocusSeconds(data, now);
  const { totals } = collectTasks(data, live);
  const spent =
    (data.tasks.reduce((sum, t) => sum + t.totalSec, 0) + live) / 60;
  const { finishBy, dailyMinutes } = data.settings;
  const end = /^([01]\d|2[0-3]):[0-5]\d$/.test(finishBy)
    ? new Date(date + "T" + finishBy).getTime()
    : Infinity;
  const available = Math.max(
    0,
    Math.floor(Math.min((end - now) / 60000, dailyMinutes - spent)),
  );
  const rows = orderedTasks(data, now)
    .filter((t) => !isWaiting(t) && !isDeferred(t, now))
    .map((task) => {
      const due = !!task.targetDate && task.targetDate <= date;
      const active = task.id === data.currentId;
      const selected = choices[task.id] ?? (active || due);
      const remaining = Math.max(
        0,
        task.estimateMin - (totals.get(task.id) || 0) / 60,
      );
      return {
        task,
        selected,
        remaining,
        reason: active
          ? "目前任務"
          : due
            ? "已到期"
            : task.targetDate || "未排日期",
      };
    });
  const chosen = rows.filter((r) => r.selected);
  const required = Math.ceil(chosen.reduce((sum, r) => sum + r.remaining, 0));
  return {
    date,
    rows,
    available,
    required,
    spent,
    budget: dailyMinutes,
    over: Math.max(0, required - available),
    unestimated: chosen.filter((r) => !r.remaining).length,
    count: chosen.length,
  };
}

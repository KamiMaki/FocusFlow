import { isDeferred } from "./later.js";
import { computeToday, todayKey } from "./logic.js";
import { isWaiting, liveFocusSeconds } from "./model.js";
import { orderedTasks } from "./ordering.js";
import { hasReview, repoFor } from "./reviewFlow.js";

function previousNote(notes = {}, date) {
  const key = Object.keys(notes)
    .filter((d) => d < date && notes[d]?.closedAt)
    .sort()
    .at(-1);
  if (!key) return null;
  const { reason = "", next = "" } = notes[key];
  return { date: key, reason, next };
}

// Daily archives lack session end timestamps. Prefer the carried selection,
// then the open task with most focus on the most recent active day.
function carriedTask(data, queue) {
  const open = new Map(queue.map((task) => [task.id, task]));
  for (const day of data.history || []) {
    const worked = (day.tasks || []).filter(
      (t) => !t.done && t.totalSec > 0 && open.has(t.id),
    );
    if (!worked.length) continue;
    const best =
      worked.find((t) => t.id === data.currentId) ||
      worked.sort((a, b) => b.totalSec - a.totalSec)[0];
    return open.get(best.id);
  }
  return null;
}

export function daybook(data, now = Date.now()) {
  const date = todayKey(new Date(now));
  const queue = orderedTasks(data, now).filter(
    (task) => !isWaiting(task) && !isDeferred(task, now),
  );
  const last = carriedTask(data, queue);
  const reasons = [
    "已逾期",
    "今天到期",
    "待驗收",
    "接續上次",
    "高優先",
    "依清單順序",
  ];
  function rank(task) {
    if (task.targetDate && task.targetDate < date) return 0;
    if (task.targetDate === date) return 1;
    if (hasReview(task) && task.reviewReady.repo === repoFor(data, task))
      return 2;
    if (task === last) return 3;
    if (task.priority === "高") return 4;
    return 5;
  }
  const priorities = queue
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 3)
    .map((task) => ({ task, why: reasons[rank(task)] }));
  const first = priorities[0]?.task;
  const step = first?.steps?.find((s) => !s.done)?.text;
  const today = computeToday(
    data.tasks,
    data.pauses,
    data.currentId,
    data.timer ? liveFocusSeconds(data, now) : 0,
  );
  return {
    date,
    previous: previousNote(data.dayNotes, date),
    last,
    priorities,
    completed: today.tasks.filter((t) => t.done),
    unfinished: today.tasks.filter((t) => !t.done && t.totalSec > 0),
    seconds: today.tasks.reduce((n, t) => n + t.totalSec, 0),
    suggestion: first ? [first.title, step].filter(Boolean).join(" · ") : "",
  };
}

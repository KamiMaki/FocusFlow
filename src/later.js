export function laterTime(label, now) {
  const d = new Date(now);
  if (label === "一小時後") return now + 3600000;
  if (label === "今天下午") return d.setHours(15, 0, 0, 0);
  d.setDate(d.getDate() + (label === "明天" ? 1 : (8 - d.getDay()) % 7 || 7));
  return d.setHours(9, 0, 0, 0);
}
export function follow(task) {
  if (task.done) return null;
  const entry = task.cycle?.entries?.at(-1);
  if (!task.cycle?.closedAt && entry?.stage === "waiting") {
    return task.later?.aiAt === entry.at
      ? task.later
      : { aiAt: entry.at, until: entry.at + 3600000 };
  }
  return task.later?.aiAt == null ? task.later : null;
}
export function isDeferred(task, now) {
  const info = follow(task);
  return info?.aiAt == null && info?.until > now;
}
export function dueFollow(task, now) {
  const info = follow(task);
  return info && !info.dismissedAt && (info.alertAt ?? info.until) <= now
    ? info
    : null;
}

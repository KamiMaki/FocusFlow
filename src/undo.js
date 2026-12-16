// Revert only the fields owned by this action. Background writes must survive.
export function undoFor(before, action, after) {
  const { type, id } = action;
  const guard = (message, patch) => ({
    message,
    patch: (live) =>
      live.activeDate === before.activeDate ? patch(live) : null,
  });
  if (type === "ideaRemove") {
    const index = before.ideas.findIndex((i) => i.id === id);
    if (index < 0) return;
    const item = before.ideas[index];
    return guard("已刪除想法", (live) => {
      if (live.ideas.some((i) => i.id === id)) return null;
      const ideas = [...live.ideas];
      ideas.splice(index, 0, item);
      return { ideas };
    });
  }
  if (type === "moveTask") {
    const a = before.tasks.findIndex((t) => t.id === id),
      b = after.tasks.findIndex((t) => t.id === id);
    if (a === b || a < 0 || b < 0) return;
    return guard("已調整順序", (live) => {
      const tasks = [...live.tasks];
      if (tasks[b]?.id !== id || tasks[a]?.id !== before.tasks[b].id)
        return null;
      [tasks[a], tasks[b]] = [tasks[b], tasks[a]];
      return { tasks };
    });
  }
  const idea = type === "ideaDone";
  if (
    !idea &&
    type !== "complete" &&
    !(type === "updateTask" && action.patch.steps)
  )
    return;
  const key = idea ? "ideas" : "tasks";
  const find = (data) => data[key].find((t) => t.id === id);
  const original = find(before),
    changed = find(after);
  if (!original || !changed || original === changed) return;
  const steps = type === "updateTask";
  if (steps && original.steps.length <= changed.steps.length) return;
  const fields = steps
    ? ["steps"]
    : idea
      ? ["done", "completedAt"]
      : ["done", "completedAt", "summary", "adjust", "cycle"];
  return guard(
    steps ? "已移除步驟" : idea ? "已更新想法" : "已完成任務",
    (live) => {
      const current = find(live);
      if (!current || fields.some((k) => current[k] !== changed[k]))
        return null;
      const restored = { ...current };
      for (const k of fields)
        restored[k] = k === "done" ? !!original[k] : original[k];
      const patch = {
        [key]: live[key].map((t) => (t === current ? restored : t)),
      };
      if (
        type === "complete" &&
        before.currentId === id &&
        after.currentId === live.currentId &&
        !live.timer.running &&
        !live.timer.elapsed &&
        live.timer.phase === "focus"
      )
        patch.currentId = id;
      return patch;
    },
  );
}

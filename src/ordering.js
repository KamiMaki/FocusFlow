import { todayKey } from "./logic.js";

const priority = (item) => ({ 高: 0, 中: 1, 低: 2 })[item.priority] ?? 1;
const dateOrder = (a, b) =>
  (a.targetDate || "9999-12-32").localeCompare(b.targetDate || "9999-12-32");

export function orderedTasks(data, now = Date.now()) {
  const mode = data.settings?.taskSort ?? "smart";
  const today = todayKey(new Date(now));
  const urgency = (t) =>
    t.targetDate && t.targetDate < today ? 0 : t.targetDate === today ? 1 : 2;
  return data.tasks
    .filter((t) => !t.done)
    .sort((a, b) => {
      const currentFirst =
        Number(b.id === data.currentId) - Number(a.id === data.currentId);
      if (currentFirst || mode === "manual") return currentFirst;
      if (mode === "date") return dateOrder(a, b);
      if (mode === "priority") return priority(a) - priority(b);
      return (
        urgency(a) - urgency(b) || priority(a) - priority(b) || dateOrder(a, b)
      );
    });
}

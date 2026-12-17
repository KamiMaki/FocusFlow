import { projectRows } from "./board.js";
import { cycleLabel } from "./cycle.js";
import { dueFollow, follow, isDeferred } from "./later.js";
const ciNames = {
  pending: "排隊中",
  running: "執行中",
  failed: "失敗",
  partial: "部分成功",
  canceled: "已取消",
  succeeded: "成功",
};
const states = { idle: "閒置", busy: "執行中", retry: "重試中" };
export function operations(data, now, snapshot) {
  return projectRows(data, now)
    .map((group) => {
      const rows = [];
      for (const task of data.tasks) {
        if ((task.project || "未分類") !== group.project) continue;
        const later = follow(task),
          person = later?.person;
        if (!person && isDeferred(task, now)) continue;
        const ready = group.ready.has(task.id);
        const ci = task.delivery?.ci?.state;
        const build = ciNames[ci] ? "CI " + ciNames[ci] : null;
        const session = snapshot?.[task.session?.id];
        const state = !task.session
          ? null
          : !snapshot
            ? "未同步"
            : states[session?.status] || "狀態未知";
        const active =
          task.cycle?.closedAt == null ? task.cycle?.entries?.at(-1) : null;
        const selected = task.id === data.currentId;
        const ciIssue = ["failed", "partial", "canceled"].includes(ci);
        if (task.done && !ciIssue && !["running", "pending"].includes(ci))
          continue;
        const due = !!dueFollow(task, now);
        if (
          !selected &&
          !active &&
          !ready &&
          !due &&
          !build &&
          !person &&
          !group.active.includes(task) &&
          !["busy", "retry"].includes(session?.status)
        )
          continue;
        const label = person
          ? "等 " + person + " 回覆"
          : ready
            ? "待我驗收"
            : active
              ? cycleLabel(task.cycle)
              : build || (selected ? "目前任務" : "進行中");
        const attention = ready || ciIssue || due;
        rows.push({
          task,
          label,
          state,
          attention,
          build: build === label ? null : build,
          at: person
            ? null
            : ready
              ? task.reviewReady.at
              : (active?.at ?? session?.started),
          until:
            person && !later.dismissedAt
              ? (later.alertAt ?? later.until)
              : null,
          page:
            ready ||
            build ||
            ["code", "report", "push", "ready"].includes(active?.stage)
              ? "review"
              : active?.stage === "waiting"
                ? "work"
                : "plan",
        });
      }
      return {
        project: group.project,
        rows: rows.sort(
          (a, b) => Number(!!b.attention) - Number(!!a.attention),
        ),
      };
    })
    .filter((g) => g.rows.length);
}

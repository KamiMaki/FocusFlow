import { newId, liveFocusSeconds } from "./model.js";
import { todayKey, fmtTime } from "./logic.js";
export const defaults = {
  enabled: false,
  dayTime: "17:30",
  weekTime: "17:40",
  analysis: false,
  project: "",
};
export function dueDraft(data, now) {
  const config = data.settings.autoInsights;
  if (!config?.enabled || !config.startedAt) return null;
  if (config.project && !data.projects.includes(config.project)) return null;
  const known = new Set(data.documents.map((d) => d.insightKey));
  const dates = new Set([data.activeDate, ...data.history.map((d) => d.date)]);
  const slots = [];
  for (const date of dates) {
    const weekday = new Date(date + "T12:00:00").getDay();
    if (weekday === 0 || weekday === 6) continue;
    for (const period of weekday === 5 ? ["day", "week"] : ["day"]) {
      const at = new Date(date + "T" + config[period + "Time"]).getTime();
      const key = period + "/" + date;
      if (at <= now && at >= config.startedAt && !known.has(key))
        slots.push({ period, date, key, at });
    }
  }
  return slots.sort((a, b) => a.at - b.at)[0] || null;
}

export function makeDraft(data, slot, now) {
  const { period, date, key } = slot;
  const label = period === "week" ? "週報" : "日報";
  const start = new Date(date + "T00:00:00");
  if (period === "week") start.setDate(start.getDate() - 4);
  const first = todayKey(start);
  const end = new Date(date + "T00:00:00");
  end.setDate(end.getDate() + 1);
  const until = Math.min(now, +end);
  const project = data.settings.autoInsights.project;
  const tasks = new Map();
  const live = liveFocusSeconds(data, now);
  for (const day of [
    { date: data.activeDate, tasks: data.tasks },
    ...data.history,
  ]) {
    if (day.date < first || day.date > date) continue;
    for (const task of day.tasks || []) {
      if (project && project !== (task.project || "未分類")) continue;
      const prior = tasks.get(task.id);
      const seconds =
        (task.totalSec || 0) +
        (day.date === data.activeDate && data.currentId === task.id ? live : 0);
      tasks.set(task.id, {
        task: prior?.task || task,
        seconds: (prior?.seconds || 0) + seconds,
      });
    }
  }
  const stats = { focusSec: 0, done: 0, accepted: 0, open: 0, waitingSec: 0 };
  const lines = [],
    feedback = [];
  for (const { task, seconds } of tasks.values()) {
    stats.focusSec += seconds;
    if (task.done) stats.done++;
    else stats.open++;
    const accepted = task.review?.acceptedAt;
    if (accepted >= +start && accepted <= until) stats.accepted++;
    for (const entry of task.cycle?.entries || []) {
      if (entry.stage === "waiting")
        stats.waitingSec +=
          Math.max(
            0,
            Math.min(until, entry.until ?? until) - Math.max(entry.at, +start),
          ) / 1000;
    }
    lines.push(
      "- " +
        (task.done ? "已完成" : "待跟進") +
        " · " +
        task.title +
        " · " +
        fmtTime(seconds),
    );
    if (task.adjust) feedback.push("- " + task.title + " · " + task.adjust);
  }
  stats.focusSec = Math.floor(stats.focusSec);
  stats.waitingSec = Math.floor(stats.waitingSec);
  const title = date + " 工作" + label + "草稿";
  return {
    id: newId(),
    insightKey: key,
    insightStats: stats,
    title,
    project: project || "未分類",
    tags: [label, "草稿"],
    kind: "工作報表",
    createdAt: now,
    updatedAt: now,
    body: [
      "# " + title,
      first + " 至 " + date,
      "人工專注 " +
        fmtTime(stats.focusSec) +
        " · 已驗收 " +
        stats.accepted +
        " 件 · 完成 " +
        stats.done +
        " 件",
      "等候 AI 合計 " + fmtTime(stats.waitingSec) + "（各卡可能重疊）",
      "",
      ...lines,
      "",
      "## 驗收與調整",
      ...(feedback.length ? feedback : ["- 尚無紀錄"]),
    ].join("\n"),
  };
}

let busy = false;
export async function generateDue(send, now, request) {
  if (busy) return;
  const data = send({ type: "tick" });
  const slot = dueDraft(data, now);
  if (!slot) return;
  const draft = makeDraft(data, slot, now);
  const { analysis, model } = data.settings.autoInsights;
  const analyze = analysis && model && model === data.settings.model;
  draft.insightStatus = analyze
    ? "數字版已保存"
    : analysis
      ? "模型已變更，請重新勾選分析"
      : "已保存數字版";
  send({ type: "patch", patch: { documents: [draft, ...data.documents] } });
  if (!analyze) return;
  busy = true;
  let result;
  try {
    result = await request("generate", {
      model,
      prompt:
        "只依這份工作" +
        (slot.period === "week" ? "週報" : "日報") +
        "的彙總數字，用繁體中文給一項具體的流程改善建議與下次如何驗證。focusSec 是人工投入秒數，waitingSec 是可能重疊的等候秒數。不要杜撰原因。\n" +
        JSON.stringify(draft.insightStats),
    });
  } catch {
    result = null;
  } finally {
    busy = false;
  }
  const current = send({ type: "tick" });
  const documents = current.documents.map((d) => {
    if (d.id !== draft.id) return d;
    if (d.body !== draft.body || d.updatedAt !== draft.updatedAt || d.archived)
      return { ...d, insightStatus: "保留手動變更" };
    if (!result?.text)
      return { ...d, insightStatus: "分析未完成，已保留數字版" };
    return {
      ...d,
      body: d.body + "\n\n## 改善建議\n" + result.text,
      updatedAt: Date.now(),
      insightStatus: "已附分析",
    };
  });
  send({ type: "patch", patch: { documents } });
}

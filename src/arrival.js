import { isWaiting } from "./model.js";
import { localPost, repoFor } from "./reviewFlow.js";

export function waitingReports(data) {
  return data.tasks.filter(isWaiting).flatMap((task) => {
    const repo = repoFor(data, task);
    if (!repo) return [];
    const at = task.cycle.entries.at(-1).at;
    return [{ task, repo, at, key: JSON.stringify([task.id, repo, at]) }];
  });
}

export async function checkArrival(
  { task, repo, at },
  getData,
  read = localPost,
) {
  let result;
  try {
    result = await read("review/inspect", { repo, taskId: task.id });
  } catch (error) {
    const kind =
      {
        404: "waiting",
        400: "binding",
        409: "invalid",
        413: "invalid",
        422: "invalid",
      }[error.status] || "offline";
    return { kind };
  }
  const data = getData();
  const current = data.tasks.find((t) => t.id === task.id);
  const { report, publishedAt, head } = result;
  if (
    !isWaiting(current) ||
    repoFor(data, current) !== repo ||
    current.cycle.entries.at(-1).at !== at ||
    (current.reviewReady?.head === head && current.reviewReady?.repo === repo)
  )
    return { kind: "discard" };
  if (
    !head ||
    report?.taskId !== task.id ||
    report.units?.at(-1)?.sha !== head ||
    !Number.isFinite(publishedAt) ||
    publishedAt < at ||
    current.review?.returnedHead === head
  )
    return { kind: "stale" };
  return {
    kind: "ready",
    action: { type: "reviewReady", id: task.id, head, at: publishedAt, repo },
  };
}

export function waitLabel(at, now = Date.now()) {
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) return "剛剛";
  if (minutes < 60) return minutes + " 分鐘前";
  if (minutes < 1440) return Math.floor(minutes / 60) + " 小時前";
  return Math.floor(minutes / 1440) + " 天前";
}

export function repoFor(data, task) {
  const repo = task.repo || data.projectRepos?.[task.project];
  return typeof repo === "string" ? repo.trim() : "";
}
export function reviewState(review, context) {
  const { branch, remote, head, repo, report } = context;
  const reportKey = JSON.stringify(report);
  if (
    review?.reportKey === reportKey &&
    review.branch === branch &&
    review.remote === remote &&
    review.head === head &&
    review.repo === repo
  )
    return review;
  return { branch, remote, head, repo, reportKey, approved: [], feedback: "" };
}
export function reviewProgress(saved, context) {
  const review = reviewState(saved, context);
  const { report, branch, head, remote, clean } = context;
  const count = report.units.filter((u) =>
    review.approved.includes(u.sha),
  ).length;
  const complete = count === report.units.length;
  const failures = report.tests.some((t) => t.result === "failed");
  const current = report.units.at(-1).sha === head;
  const releasable = Boolean(
    complete &&
      review.acceptedAt &&
      current &&
      clean &&
      branch &&
      remote &&
      !failures,
  );
  return { count, complete, failures, current, releasable };
}
export function splitDiff(patch) {
  return patch.split(/(?=^diff --git )/m);
}
export async function localPost(path, payload) {
  const response = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(result.error || "請確認本機服務。"), {
      status: response.status,
    });
  return result;
}
export function hasReview(task) {
  return (
    !!task.reviewReady &&
    task.reviewReady.head !== task.review?.returnedHead &&
    !(task.review?.acceptedAt && task.review?.head === task.reviewReady.head)
  );
}
export function handoff(task) {
  const plan = task.planVersions?.find((v) => v.id === task.confirmedPlanId);
  return [
    "請使用 focusflow-review，每一個 commit 為一個可獨立理解的 review unit。",
    "如果技能清單未列出，請直接讀取 ~/.config/opencode/skills/focusflow-review/SKILL.md 或專案 .opencode/skills/focusflow-review/SKILL.md，依該目錄下 scripts/publish.mjs 驗證。",
    "任務 ID " + task.id,
    task.title,
    plan?.text || task.steps.map((s) => "- " + s.text).join("\n"),
    task.review?.feedback && "修正意見 " + task.review.feedback,
    task.review?.base
      ? "沿用原本 base " + task.review.base
      : "開發前記下完整 base SHA。",
    "本輪完成後請依技能發布 review.html 與 cycle.json。不要自行推送。",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function diffRows(patch) {
  const rows = [];
  let before = 0,
    after = 0,
    content = false;
  for (const line of patch.split("\n")) {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      before = Number(hunk[1]);
      after = Number(hunk[2]);
      content = true;
      rows.push({
        kind: "hunk",
        text: line.slice(hunk[0].length).trim() || "第 " + after + " 行附近",
      });
    } else if (content && line.length) {
      const kind = line[0];
      if (![" ", "+", "-"].includes(kind)) {
        rows.push({ kind: "hunk", text: line });
        continue;
      }
      rows.push({
        kind,
        before: kind === "+" ? null : before++,
        after: kind === "-" ? null : after++,
        text: line.slice(1),
      });
    }
  }
  return rows.length ? rows : [{ kind: "hunk", text: patch }];
}

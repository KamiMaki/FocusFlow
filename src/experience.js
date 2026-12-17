// A daily snapshot contains incremental focus time and a cumulative cycle log.
export function evidence(data) {
  const totals = new Map(),
    latest = new Map();
  for (const list of [
    data.tasks,
    ...(data.history || []).map((day) => day.tasks || []),
  ]) {
    for (const task of list) {
      if (task.id == null) continue;
      if (!latest.has(task.id)) latest.set(task.id, task);
      totals.set(task.id, (totals.get(task.id) || 0) + (task.totalSec || 0));
    }
  }
  const rows = [];
  for (const item of latest.values()) {
    const seconds = totals.get(item.id);
    if (
      !item.done ||
      !(
        item.review?.acceptedAt ||
        item.cycle?.deliveredAt ||
        item.delivery?.at
      ) ||
      !(seconds > 0)
    )
      continue;
    const plan =
      item.confirmedPlanId != null
        ? item.planVersions?.find((v) => v.id === item.confirmedPlanId)
        : null;
    const stages = item.cycle?.entries || [];
    const review = stages.filter(
      (e) =>
        ["review", "code", "report"].includes(e.stage) &&
        Number.isFinite(e.endFocusSec) &&
        Number.isFinite(e.focusSec),
    );
    const returns = [...(item.reviewHistory || []), item.review]
      .filter((r) => r?.returnedHead)
      .map((r) => r.feedback || "未填退回原因");
    rows.push({
      id: item.id,
      title: item.title,
      project: item.boardProject ?? item.project,
      kind: item.kind || "工作",
      tags: item.tags || [],
      minutes: Math.max(1, Math.round(seconds / 60)),
      seconds,
      estimated: plan?.estimateMin > 0 ? plan.estimateMin : null,
      plan: plan?.text,
      reviewMin: review.length
        ? Math.round(
            review.reduce(
              (n, e) => n + Math.max(0, e.endFocusSec - e.focusSec),
              0,
            ) / 60,
          )
        : null,
      returns,
      summary: item.summary,
      lesson: item.adjust || item.summary || "",
      at:
        item.completedAt ||
        item.delivery?.at ||
        item.review?.acceptedAt ||
        item.cycle?.deliveredAt,
    });
  }
  return rows.sort((a, b) => (b.at || 0) - (a.at || 0));
}
export function calibration(rows) {
  const ratios = rows
    .filter((r) => r.estimated)
    .map((r) => r.seconds / 60 / r.estimated)
    .sort((a, b) => a - b);
  const count = ratios.length;
  const ratio =
    count < 3
      ? null
      : (ratios[Math.floor((count - 1) / 2)] + ratios[Math.floor(count / 2)]) /
        2;
  return {
    count,
    ratio,
    returned: rows.filter((r) => r.returns.length).length,
  };
}
export function findEvidence(rows, project, query) {
  const terms = query.trim().toLowerCase().split(/\s+/);
  return rows.filter((r) => {
    if (project && r.project !== project) return false;
    const text = [
      r.title,
      r.project,
      r.kind,
      ...r.tags.map((t) => "#" + t),
      r.lesson,
      r.summary,
      r.plan,
      ...r.returns,
    ]
      .join(" ")
      .toLowerCase();
    return terms.every((t) => text.includes(t));
  });
}

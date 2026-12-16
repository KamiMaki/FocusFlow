const hour = 3600000;
export function timeline(day, data, now) {
  const today = day.date === "今天";
  const date = today ? new Date(now) : new Date(day.date + "T00:00:00");
  const start = date.setHours(0, 0, 0, 0);
  const end = Math.min(now, date.setDate(date.getDate() + 1));
  const rows = ["一般專注", "審查驗收", "溝通", "等待 AI"].map((label) => ({
    label,
    spans: [],
    seconds: 0,
  }));
  for (const task of day.tasks) {
    const entries = task.cycle?.entries || [];
    const add = (row, a, b) => {
      const at = Math.max(start, a),
        until = Math.min(end, b);
      if (until > at) rows[row].spans.push({ at, until, title: task.title });
    };
    for (const e of entries)
      if (e.stage === "waiting") add(3, e.at, e.until ?? end);
    const spans = [...(task.focusSpans || [])];
    const t = data.timer;
    if (
      today &&
      task.id === data.currentId &&
      t?.phase === "focus" &&
      t.running &&
      t.startedAt != null
    )
      spans.push({
        at: t.startedAt,
        until:
          data.mode === "pomodoro"
            ? Math.min(now, t.startedAt + (t.duration - t.elapsed) * 1000)
            : now,
      });
    for (const span of spans) {
      let cursor = span.at;
      const normal = task.kind === "溝通" ? 2 : 0;
      for (const e of entries) {
        if (
          !["review", "code", "report"].includes(e.stage) ||
          e.at >= span.until ||
          (e.until ?? end) <= cursor
        )
          continue;
        add(normal, cursor, e.at);
        const stop = Math.min(span.until, e.until ?? end);
        add(1, Math.max(cursor, e.at), stop);
        cursor = stop;
      }
      add(normal, cursor, span.until);
    }
  }
  let first = end,
    last = start;
  for (const row of rows) {
    row.spans.sort((a, b) => a.at - b.at);
    let cursor = start;
    for (const { at, until } of row.spans) {
      first = Math.min(first, at);
      last = Math.max(last, until);
      row.seconds += Math.max(0, until - Math.max(cursor, at)) / 1000;
      cursor = Math.max(cursor, until);
    }
  }
  const from = start + Math.floor((first - start) / hour) * hour;
  const to = start + Math.ceil((last - start) / hour) * hour;
  return { rows, from, to };
}

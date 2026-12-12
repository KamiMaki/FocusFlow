import React, { useState } from "react";
import { Icon } from "./Icon.jsx";
import { liveFocusSeconds } from "./model.js";
import { cycleLabel, cycleRows, focusAt, moveCycle, stages } from "./cycle.js";
import "./cycle.css";

const stageKeys = Object.keys(stages);
const formatTime = new Intl.DateTimeFormat("zh-TW", {
  dateStyle: "short",
  timeStyle: "medium",
  hour12: false,
});
function duration(seconds) {
  const whole = Math.floor(Math.max(0, seconds));
  if (whole < 60) return whole + " 秒";
  if (whole < 3600)
    return Math.floor(whole / 60) + " 分 " + (whole % 60) + " 秒";
  return (
    Math.floor(whole / 3600) + " 時 " + Math.floor((whole % 3600) / 60) + " 分"
  );
}

export function Cycle({ data, task, send, now }) {
  const cycle = task.cycle;
  const entry = cycle?.entries.at(-1);
  const closed = cycle?.closedAt != null;
  function change(stage) {
    const at = Date.now();
    const focus = focusAt(data, task.id, liveFocusSeconds(data, at));
    const updated = moveCycle(cycle, stage, at, focus);
    if (updated === cycle) return;
    if (
      (stage === "waiting" || stage === "delivered") &&
      data.timer.phase === "focus" &&
      data.timer.running
    ) {
      send({ type: "pause", silent: true });
    }
    send({ type: "updateTask", id: task.id, patch: { cycle: updated } });
  }
  if (!entry) {
    return (
      <button
        className="text-button cycle-start"
        onClick={() => change("plan")}
      >
        <Icon name="plus" size={16} />
        啟用開發流程
      </button>
    );
  }
  const next = stageKeys[stageKeys.indexOf(entry.stage) + 1];
  return (
    <section className="panel cycle-track" aria-label="開發流程">
      <div className="cycle-line">
        <span className="cycle-tag">
          <Icon name="history" size={16} />
          開發流程
        </span>
        <select
          aria-label="切換開發階段"
          value={closed ? "" : entry.stage}
          onChange={(e) => change(e.target.value)}
        >
          {closed && (
            <option disabled value="">
              重新選擇階段
            </option>
          )}
          {stageKeys.map((k) => (
            <option key={k} value={k}>
              {stages[k]}
            </option>
          ))}
        </select>
        <span className="muted">
          {closed ? cycleLabel(cycle) : duration((now - entry.at) / 1000)}
        </span>
        {!closed && (
          <button
            className="text-button cycle-next"
            onClick={() => change(next || "delivered")}
          >
            {next ? (
              <>
                <Icon name="arrow" size={16} />
                {stages[next]}
              </>
            ) : (
              "已 Push，記錄交付"
            )}
          </button>
        )}
      </div>
      {!closed &&
        (entry.stage === "waiting" || next === "waiting" || !next) && (
          <p className="help">
            {!next
              ? "請自行完成 Push，再記錄交付。系統不會執行 Git 操作。"
              : entry.stage === "waiting"
                ? "等待期間可切換任務。收到結果後，請切換到審查程式碼。"
                : "進入等待階段會自動暫停專注計時。"}
          </p>
        )}
    </section>
  );
}

function Timeline({ row }) {
  return (
    <details className="cycle-log">
      <summary>
        <span>
          <strong>{row.title}</strong>
          <small>
            {row.project} · {row.label}
          </small>
        </span>
        <span>
          經過 {duration(row.elapsed)}
          <small>專注 {duration(row.focus)}</small>
        </span>
      </summary>
      <ol>
        {row.timeline.map((e, i) => (
          <li key={i}>
            <span>
              <strong>{stages[e.stage]}</strong>
              <small>
                {formatTime.format(e.at)} 至{" "}
                {e.until != null ? formatTime.format(e.until) : "現在"}
              </small>
            </span>
            <span>
              經過 {duration(e.duration)}
              <small>專注 {duration(e.focus)}</small>
            </span>
          </li>
        ))}
      </ol>
      {row.deliveredAt != null && (
        <p className="cycle-delivered">
          已記錄交付 · {formatTime.format(row.deliveredAt)}
        </p>
      )}
    </details>
  );
}

export function CycleStats({ data, now }) {
  const [filter, setFilter] = useState("");
  const rows = cycleRows(data, now, liveFocusSeconds(data, now));
  const projects = [...new Set(rows.map((row) => row.project))];
  const active = projects.includes(filter) ? filter : "";
  const list = active ? rows.filter((row) => row.project === active) : rows;
  const delivered = list.filter((row) => row.deliveredAt != null);
  const summary = [
    ["已交付", delivered.length + " / " + list.length + " 件"],
    [
      "平均交付週期",
      delivered.length
        ? duration(
            delivered.reduce((n, r) => n + r.elapsed, 0) / delivered.length,
          )
        : "尚無交付",
    ],
    ["累計專注", duration(list.reduce((n, r) => n + r.focus, 0))],
    ["累計等待 AI", duration(list.reduce((n, r) => n + r.waiting, 0))],
  ];
  const totals = stageKeys.map((key) => ({
    key,
    label: stages[key],
    duration: 0,
    focus: 0,
  }));
  for (const row of list) {
    for (const e of row.timeline) {
      const stat = totals[stageKeys.indexOf(e.stage)];
      stat.duration += e.duration;
      stat.focus += e.focus;
    }
  }
  const max = Math.max(1, ...totals.map((t) => t.duration));
  return (
    <main id="main-content" tabIndex={-1} className="cycle-report">
      <header>
        <h1>開發統計</h1>
        <select
          aria-label="開發統計專案"
          value={active}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">所有專案</option>
          {projects.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </header>
      {!rows.length ? (
        <section className="panel cycle-empty">
          <Icon name="history" size={30} />
          <h2>從第一個開發任務開始</h2>
          <p>
            回到今日專注，選擇任務後按「啟用開發流程」。切換階段後，這裡會自動累計每一段的經過時間與專注時間。
          </p>
          <p className="help">{Object.values(stages).join(" → ")} → 已交付</p>
        </section>
      ) : (
        <>
          <div className="panel cycle-summary">
            {summary.map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <div className="cycle-columns">
            <section className="panel">
              <h2>各階段時間</h2>
              {totals.map((t) => (
                <div key={t.key} className="cycle-bar">
                  <div>
                    <span>{t.label}</span>
                    <span>{duration(t.duration)}</span>
                  </div>
                  <progress
                    aria-label={t.label + "經過時間（秒）"}
                    max={max}
                    value={t.duration}
                  />
                  <small>專注 {duration(t.focus)}</small>
                </div>
              ))}
            </section>
            <section className="panel">
              <h2>任務歷程</h2>
              <p className="help">展開任務查看各次切換與重做紀錄。</p>
              {list.map((row) => (
                <Timeline key={row.id} row={row} />
              ))}
            </section>
          </div>
          <p className="help">
            交付週期從啟用流程算到手動確認
            Push。經過時間包含離線和等待，多個任務可能重疊。專注僅累計流程期間由計時器記錄的投入。
          </p>
        </>
      )}
    </main>
  );
}

import React, { useState } from "react";
import { computeToday, computeAnalytics } from "./logic.js";
import { liveFocusSeconds } from "./model.js";
import { Metadata } from "./Queue.jsx";
import { Icon } from "./Icon.jsx";
import { FocusTimeline } from "./FocusTimeline.jsx";
export const minutes = (sec) => `${Math.round(sec / 60)} 分`;
export function Artifacts({ task }) {
  if (!task.artifacts?.length) return null;
  return (
    <div className="references">
      {task.artifacts.map((value, i) =>
        /^https?:\/\//i.test(value) ? (
          <a
            key={i}
            href={value}
            title={value}
            target="_blank"
            rel="noopener noreferrer"
          >
            產物 {i + 1}
          </a>
        ) : (
          <span key={i}>{value}</span>
        ),
      )}
    </div>
  );
}

export function History({ data, now }) {
  const [selected, setSelected] = useState(0);
  const days = [
    computeToday(
      data.tasks,
      data.pauses,
      data.currentId,
      liveFocusSeconds(data, now),
    ),
    ...data.history,
  ];
  const day = days[Math.min(selected, days.length - 1)];
  const note =
    data.dayNotes?.[day.date === "今天" ? data.activeDate : day.date];
  const analytics = computeAnalytics(days);
  const total = (d) => Object.values(d.byProj || {}).reduce((a, b) => a + b, 0);
  return (
    <main className="history-layout" id="main-content" tabIndex={-1}>
      <section className="panel history-days">
        <div className="panel-heading">
          <h2>每日紀錄</h2>
        </div>
        {days.map((d, i) => (
          <button
            key={d.date}
            className={`day-button ${i === selected ? "selected" : ""}`}
            onClick={() => setSelected(i)}
            aria-pressed={i === selected}
          >
            <span>{d.date}</span>
            <span className="muted">
              {minutes(total(d))} · 完成 {d.done} 件
            </span>
          </button>
        ))}
      </section>
      <section className="panel day-detail">
        <div className="panel-heading">
          <h2>{day.date}</h2>
          <span className="muted">專注 {minutes(total(day))}</span>
        </div>
        {note?.closedAt && (note.next || note.reason) && (
          <aside className="day-recap">
            <strong>收工紀錄</strong>
            {note.reason && <div>未完成的原因 · {note.reason}</div>}
            {note.next && <div>下次第一步 · {note.next}</div>}
          </aside>
        )}
        <FocusTimeline key={day.date} {...{ day, data, now }} />
        {!day.tasks.length && (
          <p className="empty-copy">還沒有紀錄，從一小段專注開始。</p>
        )}
        {day.tasks.map((t, i) => (
          <div className="history-task" key={i}>
            <Icon name={t.done ? "check" : "note"} />
            <div className="grow">
              <strong>{t.title}</strong>
              <span className="muted">
                {t.project} · {t.done ? "已完成" : "進行中"}
              </span>
              <Metadata item={t} />
              <Artifacts task={t} />
              {t.steps?.map((step, i) => (
                <p key={i}>
                  {step.done ? "✓" : "○"} {step.text}
                </p>
              ))}
              {t.summary && <p>{t.summary}</p>}
              {t.adjust && <p>待調整 · {t.adjust}</p>}
              {t.note && <p className="preserve-lines">{t.note}</p>}
            </div>
            <span className="muted">{minutes(t.totalSec)}</span>
          </div>
        ))}
        <details className="disclosure">
          <summary>中斷紀錄 · {(day.pauses || []).length}</summary>
          <div className="detail-body">
            {(day.pauses || []).map((p, i) => (
              <p className="log-line" key={i}>
                <time>{p.time}</time>
                <span>
                  {p.reason} · {p.task}
                </span>
              </p>
            ))}
            {!day.pauses?.length && <p className="help">這天沒有中斷紀錄。</p>}
          </div>
        </details>
      </section>
      <section className="panel analytics">
        <div className="panel-heading">
          <h2>最近 7 天</h2>
        </div>
        <p className="metric">
          {minutes(analytics.avgSec)}
          <span>每日平均專注</span>
        </p>
        <div
          className="trend"
          role="img"
          aria-label={analytics.trend
            .map(({ day: d, total: t }) => `${d.date}：${minutes(t)}`)
            .join("；")}
        >
          {analytics.trend.map(({ day: d, total: t }) => (
            <div className="trend-day" key={d.date}>
              <span>{Math.round(t / 60)}</span>
              <div className="trend-track">
                <div style={{ height: `${(t / analytics.maxDay) * 100}%` }} />
              </div>
              <span>{d.date === "今天" ? "今天" : d.date.slice(5)}</span>
            </div>
          ))}
        </div>
        <h3>專案投入</h3>
        {analytics.projStats.map((p) => (
          <div className="bar-item" key={p.name}>
            <div>
              <span>{p.name}</span>
              <span>{minutes(p.sec)}</span>
            </div>
            <progress max="1" value={p.ratio} />
          </div>
        ))}
        <h3>中斷原因</h3>
        {analytics.reasonStats.map((r) => (
          <div className="bar-item" key={r.reason}>
            <div>
              <span>{r.reason}</span>
              <span>{r.count} 次</span>
            </div>
            <progress max="1" value={r.ratio} />
          </div>
        ))}
        <p className="help">{analytics.insight}</p>
      </section>
    </main>
  );
}

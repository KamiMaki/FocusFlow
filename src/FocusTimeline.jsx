import React from "react";
import { timeline } from "./timeline.js";
import "./timeline.css";
function clock(ms) {
  return new Date(ms).toTimeString().slice(0, 5);
}
export function FocusTimeline({ day, data, now }) {
  const { rows, from, to } = timeline(day, data, now);
  if (!(to > from))
    return <p className="help">有計時或 AI 等待區間後，這裡會顯示時間軸。</p>;
  const pct = (ms) => (ms / (to - from)) * 100 + "%";
  return (
    <section className="ff-timeline" aria-label="專注時間軸">
      <div>
        <strong>時間軸</strong>
        <div className="ff-scale">
          {[0, 1, 2, 3, 4].map((i) => (
            <time key={i}>{clock(from + ((to - from) * i) / 4)}</time>
          ))}
        </div>
      </div>
      {rows.map(({ label, spans, seconds }, i) => (
        <div key={label}>
          <span>{label}</span>
          <div className="ff-track">
            {spans.map(({ at, until, title }, j) => (
              <i
                key={j}
                title={title + "　" + clock(at) + " – " + clock(until)}
                style={{ left: pct(at - from), width: pct(until - at) }}
              />
            ))}
          </div>
          <b>
            {seconds > 0 && seconds < 60 ? "<1" : Math.round(seconds / 60)} 分
          </b>
        </div>
      ))}
      <details>
        <summary>查看時段 · 同時等待只算一次，與專注分開計算</summary>
        {rows
          .flatMap((row) => row.spans.map((s) => ({ ...s, label: row.label })))
          .sort((a, b) => a.at - b.at)
          .map((s, i) => (
            <p key={i}>
              {clock(s.at)} – {clock(s.until)}　{s.label}　{s.title}
            </p>
          ))}
      </details>
    </section>
  );
}

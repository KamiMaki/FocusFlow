import React from "react";
import { capacity } from "./capacity.js";
import { Icon } from "./Icon.jsx";
import "./capacity.css";

export function Capacity({ data, now, send, setModal, edit = false }) {
  const {
    date,
    rows,
    required,
    available,
    spent,
    budget,
    over,
    unestimated,
    count,
  } = capacity(data, now);
  const note = data.dayNotes?.[date] || {};
  const choose = (choices) =>
    send({ type: "dayNote", date, note: { ...note, choices } });
  const summary = (
    <>
      <div className="load-heading">
        <strong>今日容量</strong>
        <button
          className="text-button"
          onClick={() => setModal({ type: edit ? "settings" : "capacity" })}
        >
          {edit ? "調整時間" : "安排今天"}{" "}
          <Icon name={edit ? "settings" : "arrow"} size={15} />
        </button>
      </div>
      <div className="load-numbers">
        <span>
          可用 <b>{available}</b> 分
        </span>
        <span>
          預計還需 <b>{required}</b> 分
        </span>
      </div>
      <div className="load-meter" aria-hidden="true">
        <i style={{ width: Math.min(100, (spent / budget) * 100) + "%" }} />
        <i
          style={{
            width:
              Math.min(100, (Math.min(required, available) / budget) * 100) +
              "%",
          }}
        />
      </div>
      <small>
        已專注 {Math.round(spent)} / {budget} 分鐘
        {data.settings.finishBy ? " · " + data.settings.finishBy + " 收工" : ""}
      </small>
      <p className={over ? "load-excess" : ""}>
        {over
          ? "超出 " + over + " 分鐘，建議先移出較不急的任務。"
          : count
            ? count +
              " 件已排入，還有 " +
              (available - required) +
              " 分鐘餘裕。"
            : "今天還沒排入工作。"}
      </p>
      {!!unestimated && (
        <small>{unestimated} 件已用完估時，若還有工作請調整預估。</small>
      )}
    </>
  );
  if (!edit)
    return (
      <section className="panel load-panel" aria-label="今日容量">
        {summary}
      </section>
    );
  return (
    <div className="load-editor">
      <section className="load-panel">{summary}</section>
      <p className="help">
        預選目前任務與今天到期、逾期的工作。勾選只影響今天的容量，不改到期日。已扣除歷日投入，略過等待
        AI 和稍後處理。
      </p>
      <div className="load-items">
        {rows.map(({ task, selected, remaining, reason }) => (
          <label key={task.id}>
            <input
              type="checkbox"
              checked={selected}
              onChange={(e) =>
                choose({ ...note.choices, [task.id]: e.target.checked })
              }
            />
            <span>
              {task.title}
              <small>
                {task.project} · {reason}
              </small>
            </span>
            <b>{Math.ceil(remaining)} 分</b>
          </label>
        ))}
        {!rows.length && <p className="help">目前沒有可以排入的任務。</p>}
      </div>
      <button className="text-button" onClick={() => choose({})}>
        恢復預選
      </button>
    </div>
  );
}

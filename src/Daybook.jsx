import { hasReview, repoFor } from "./reviewFlow.js";
import React from "react";
import { daybook } from "./daybook.js";
import { Icon } from "./Icon.jsx";
import "./daybook.css";

export function Morning({ data, now, send, expanded, toggle, openStudio }) {
  if (!expanded || data.timer.running) return null;
  const { priorities, last, previous } = daybook(data, now);
  const next = previous?.next || last?.title;

  return (
    <section className="morning" aria-label="開工摘要">
      <div className="morning-note">
        <strong>
          <Icon name="sun" size={17} />
          開工摘要
        </strong>
        <span title={next}>
          {previous?.next
            ? "上次留給自己 · " + next
            : last
              ? "上次投入 · " + last.title
              : priorities.length
                ? "先選一件事開始"
                : "目前沒有可開始的任務"}
        </span>
        {previous?.reason && (
          <small title={previous.reason}>上次卡在 · {previous.reason}</small>
        )}
      </div>
      <div className="morning-choices">
        {!priorities.length && (
          <small>
            {data.tasks.some((t) => !t.done)
              ? "待辦都在等待 AI，收到報告後會列在待驗收。"
              : "可以先記下想法，或新增一件任務。"}
          </small>
        )}
        {priorities.map(({ task, why }, index) => (
          <button
            type="button"
            key={task.id}
            title={task.title}
            onClick={() => {
              toggle(false);
              if (
                hasReview(task) &&
                task.reviewReady.repo === repoFor(data, task)
              )
                openStudio(task, "review");
              else send({ type: "select", id: task.id });
            }}
          >
            <span>0{index + 1}</span>
            <div>
              <small>
                {why}　·　{task.project || "未分類"}
              </small>
              <strong>{task.title}</strong>
            </div>
          </button>
        ))}
      </div>
      <button
        className="icon-button"
        aria-label="收起開工摘要"
        onClick={() => toggle(false)}
      >
        <Icon name="close" size={16} />
      </button>
    </section>
  );
}

export function Closing({ data, now, send, finish }) {
  const { date, seconds, completed, unfinished, suggestion } = daybook(
    data,
    now,
  );
  const note = data.dayNotes?.[date] || {};
  const next = note.next ?? suggestion;
  const save = (patch) =>
    send({ type: "dayNote", date, note: { ...note, ...patch } });
  return (
    <form
      className="day-close"
      onSubmit={(e) => {
        e.preventDefault();
        if (data.timer.running) send({ type: "pause", reason: "收工" });
        save({
          closedAt: Date.now(),
          next: next.trim(),
          reason: note.reason?.trim() || "",
          collapsed: true,
        });
        finish();
      }}
    >
      <div className="day-total">
        <Icon name="moon" />
        <strong>已專注 {Math.round(seconds / 60)} 分鐘</strong>
        <span>完成 {completed.length} 件</span>
      </div>
      {[
        ["今天完成", completed],
        ["投入過，還在進行", unfinished],
      ].map(
        ([label, tasks]) =>
          tasks.length > 0 && (
            <details key={label} open={tasks.length <= 3}>
              <summary>
                {label} · {tasks.length}
              </summary>
              <ul>
                {tasks.map((t) => (
                  <li key={t.id}>
                    <span>{t.title}</span>
                    <small>{Math.round(t.totalSec / 60)} 分</small>
                  </li>
                ))}
              </ul>
            </details>
          ),
      )}
      <label>
        未完成的原因
        <textarea
          rows={2}
          placeholder="選填，例如等對方確認規格"
          value={note.reason || ""}
          onChange={(e) => save({ reason: e.target.value })}
        />
      </label>
      <label>
        下次第一步
        <input
          placeholder="明天打開工作區時提醒自己"
          value={next}
          onChange={(e) => save({ next: e.target.value })}
        />
      </label>
      <p className="help">
        未完成的任務會保留。下次開工時，會顯示你留下的提醒。
      </p>
      <div className="dialog-actions">
        <button
          className="secondary"
          type="button"
          onClick={() => finish(false)}
        >
          稍後再說
        </button>
        <button className="primary" type="submit">
          {data.timer.running
            ? "暫停計時並收工"
            : note.closedAt
              ? "更新收工紀錄"
              : "確認收工"}
        </button>
      </div>
    </form>
  );
}

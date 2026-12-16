import { LaterButton } from "./Later.jsx";
import { follow, dueFollow } from "./later.js";
import React, { useState } from "react";
import { Icon } from "./Icon.jsx";
import { isWaiting } from "./model.js";
import { duration } from "./Cycle.jsx";
import "./parallel.css";

export function Parallel({ data, send, now }) {
  const [pending, setPending] = useState(null);
  const waiting = data.tasks
    .filter(isWaiting)
    .sort((a, b) => a.cycle.entries.at(-1).at - b.cycle.entries.at(-1).at);
  if (!waiting.length) return null;
  const { timer } = data;
  function review(id) {
    setPending(null);
    send({ type: "reviewWaiting", id });
  }
  return (
    <section className="parallel panel" aria-label="等待 AI">
      <h2 className="panel-heading">
        <Icon name="spark" size={17} />
        等待 AI<span className="count">{waiting.length}</span>
      </h2>
      <div className="parallel-list">
        {waiting.map((task) => {
          const track = follow(task);
          const overdue = !!dueFollow(task, now);
          const confirm =
            timer.running &&
            pending?.id === task.id &&
            pending.startedAt === timer.startedAt &&
            pending.currentId === data.currentId;
          return (
            <article key={task.id} aria-label={task.title}>
              <div className="parallel-task">
                <div className="parallel-info">
                  <strong title={task.title}>{task.title}</strong>
                  <div>
                    <span title={task.project}>{task.project}</span> · 已等{" "}
                    {duration((now - task.cycle.entries.at(-1).at) / 1000)}
                  </div>
                  {!track.dismissedAt && (
                    <span className={"ai-follow" + (overdue ? " overdue" : "")}>
                      {overdue
                        ? "已到追蹤時間"
                        : new Date(track.alertAt ?? track.until).toLocaleString(
                            "zh-TW",
                            {
                              month: "numeric",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                              hour12: false,
                            },
                          ) + " 追蹤"}
                    </span>
                  )}
                </div>
                {!confirm && (
                  <LaterButton item={task} {...{ data, send, now }} />
                )}
                {!confirm && (
                  <button
                    className="text-button"
                    onClick={() =>
                      timer.running
                        ? setPending({
                            id: task.id,
                            startedAt: timer.startedAt,
                            currentId: data.currentId,
                          })
                        : review(task.id)
                    }
                  >
                    開始審查
                  </button>
                )}
              </div>
              {confirm && (
                <div className="parallel-confirm">
                  <p>
                    {timer.phase === "break"
                      ? "將結束休息並開始審查。"
                      : "將儲存目前的專注時間並切換任務。"}
                  </p>
                  <button
                    className="text-button"
                    onClick={() => setPending(null)}
                  >
                    取消
                  </button>
                  <button
                    className="text-button"
                    onClick={() => review(task.id)}
                  >
                    切換並審查
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

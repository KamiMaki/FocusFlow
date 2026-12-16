import React, { useRef, useState } from "react";
import { isDeferred, laterTime } from "./later.js";
import { Icon } from "./Icon.jsx";
import { isWaiting } from "./model.js";
import "./later.css";

export function LaterButton({ item, data, send, now }) {
  const ref = useRef(null);
  const [opened, setOpened] = useState(false);
  React.useLayoutEffect(() => {
    if (opened) ref.current.showModal();
  }, [opened]);
  const [person, edit] = useState("");
  const [custom, setCustom] = useState("");
  const ai = isWaiting(item);
  const name = ai ? "追蹤 AI" : "稍後處理";
  const apply = (until) => {
    if (until <= Date.now()) return;
    send({ type: "defer", id: item.id, until, person: ai ? "" : person });
    ref.current.close();
  };
  return (
    <>
      <button
        type="button"
        title={name}
        aria-label={name + " " + item.title}
        className="icon-button"
        onClick={() => {
          edit(item.later?.person || "");
          setCustom("");
          setOpened(true);
        }}
      >
        <Icon name="history" size={16} />
      </button>
      {opened && (
        <dialog
          onClose={() => setOpened(false)}
          ref={ref}
          className="dialog later-dialog"
          aria-label={name}
        >
          <div className="dialog-head">
            <h2>{name}</h2>
            <button
              className="icon-button"
              aria-label="取消稍後處理"
              onClick={() => ref.current.close()}
            >
              <Icon name="close" />
            </button>
          </div>
          <p>{item.title}</p>
          <p className="help">
            {ai
              ? "等待滿一小時會提醒，可另選追蹤時間。"
              : (item.id === data.currentId ? "會結算目前專注時間。" : "") +
                "到時自動回到待辦並提醒。"}
          </p>
          {!ai && (
            <label>
              等待誰回覆
              <input
                value={person}
                onChange={(e) => edit(e.target.value)}
                placeholder="選填，例如 David"
              />
            </label>
          )}
          <div className="later-options">
            {["一小時後", "今天下午", "明天", "下週一"].map((label) => {
              const time = laterTime(label, now);
              return (
                time > now && (
                  <button
                    key={label}
                    type="button"
                    className="secondary"
                    onClick={() => apply(time)}
                  >
                    {label} · {format(time)}
                  </button>
                )
              );
            })}
          </div>
          <label>
            自訂時間
            <input
              type="datetime-local"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
            />
          </label>
          <div className="dialog-actions">
            <button
              type="button"
              className="primary"
              disabled={!(Date.parse(custom) > now)}
              onClick={() => apply(Date.parse(custom))}
            >
              設定提醒
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
const format = (at) =>
  new Date(at).toLocaleString("zh-TW", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
export function LaterList({ data, send, now }) {
  const tasks = data.tasks
    .filter((t) => isDeferred(t, now))
    .sort((a, b) => a.later.until - b.later.until);
  if (!tasks.length) return null;
  return (
    <section className="panel later-list" aria-label="稍後與待回覆">
      <h2>
        <Icon name="history" size={17} />
        稍後與待回覆 <span className="count">{tasks.length}</span>
      </h2>
      {tasks.map((item) => (
        <div className="later-item" key={item.id}>
          <div>
            <strong>{item.title}</strong>
            <small>
              {item.later.person
                ? "等 " + item.later.person + " 回覆"
                : "稍後處理"}{" "}
              · {format(item.later.until)}
            </small>
          </div>
          <LaterButton {...{ item, data, send, now }} />
          <button
            className="text-button"
            onClick={() =>
              send({ type: "updateTask", id: item.id, patch: { later: null } })
            }
          >
            回到待辦
          </button>
        </div>
      ))}
    </section>
  );
}

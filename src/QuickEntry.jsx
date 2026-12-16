import React, { useState } from "react";
import { createIdea } from "./model.js";
import { nowHM } from "./logic.js";
import { Icon } from "./Icon.jsx";
import { quickFields } from "./quick.js";
import "./quick.css";

export function QuickEntry({
  quick,
  setQuick,
  setCaptureDraft,
  setToast,
  setModal,
  data,
  send,
  now,
}) {
  const [plain, setPlain] = useState(false);
  const [error, setError] = useState("");
  const fields = quickFields(quick, data.projects, now);
  const { project, kind, tags, targetDate, remindAt } = fields;
  const labels = [
    targetDate &&
      (remindAt
        ? targetDate + " " + nowHM(new Date(remindAt)) + " 提醒"
        : targetDate + " 到期"),
    project && "專案 · " + project,
    kind,
    ...(tags || []).map((t) => "#" + t),
  ].filter(Boolean);
  function reset() {
    setQuick("");
    setPlain(false);
    setError("");
  }
  function submit(event) {
    event.preventDefault();
    if (!quick.trim()) return;
    let idea;
    try {
      idea = createIdea(
        quick,
        !plain && remindAt ? "custom" : "none",
        remindAt,
        data,
      );
    } catch (e) {
      setError(e.message);
      return;
    }
    send({ type: "capture", idea: plain ? idea : { ...idea, ...fields } });
    reset();
    setToast("已放進收件匣。");
  }
  return (
    <form className="capture-strip panel smart-entry" onSubmit={submit}>
      <Icon name="ideas" />
      <input
        aria-label="快速收件"
        maxLength={2000}
        placeholder="隨手記下想法、待辦或要回覆的事…"
        value={quick}
        onChange={(e) => {
          setQuick(e.target.value);
          setError("");
          if (!e.target.value.trim()) setPlain(false);
        }}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            (e.nativeEvent.isComposing || e.keyCode === 229)
          )
            e.preventDefault();
        }}
      />
      {quick.trim() ? (
        <button className="primary">存入收件匣</button>
      ) : (
        <kbd>Ctrl ⇧ K</kbd>
      )}
      <button
        className="icon-button"
        type="button"
        aria-label="設定分類與提醒"
        title="手動設定分類與提醒"
        onClick={() => {
          if (quick.trim()) {
            setCaptureDraft(quick);
            reset();
          }
          setModal({ type: "capture", project: plain ? undefined : project });
        }}
      >
        <Icon name="bell" size={18} />
      </button>
      {!!labels.length && (
        <div role="group" aria-label="辨識結果" className="quick-preview">
          <Icon name="spark" size={15} />
          {plain
            ? "這筆只保留原文"
            : labels.map((label, i) => <span key={i}>{label}</span>)}
          <button
            type="button"
            onClick={() => {
              setError("");
              setPlain(!plain);
            }}
          >
            {plain ? "套用辨識" : "只存文字"}
          </button>
        </div>
      )}
      {error && <small role="alert">{error}</small>}
    </form>
  );
}

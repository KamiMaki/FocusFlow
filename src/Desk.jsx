import React, { useState } from "react";
import { Icon } from "./Icon.jsx";
export function Modes({ mode, setMode }) {
  return (
    <div className="desk-modes" role="group" aria-label="工作區顯示方式">
      {[
        ["overview", "總覽", "board", "顯示全部任務、等待和收件匣"],
        ["work", "工作", "tasks", "只看手上的任務、接續備忘與待處理的回覆"],
        ["focus", "專注", "focus", "沉浸計時，只留下當前步驟和快速收件"],
      ].map(([id, label, icon, title]) => (
        <button
          key={id}
          aria-pressed={mode === id}
          aria-label={
            id === "overview"
              ? mode === "overview"
                ? "總覽模式"
                : "回到總覽"
              : label + "模式"
          }
          title={title}
          onClick={() => setMode(id)}
        >
          <Icon name={icon} size={15} />
          {label}
        </button>
      ))}
    </div>
  );
}
export function Resume({ task, send, always = false }) {
  const [editing, edit] = useState(false);
  if (!task) return null;
  if (!editing && !always && !task.resumeNote)
    return (
      <button className="text-button resume-add" onClick={() => edit(true)}>
        <Icon name="note" size={15} />
        留一句話
      </button>
    );
  return (
    <div className="resume-note">
      <label>
        <span>
          <Icon name="note" size={16} />
          接續備忘
        </span>
        <input
          aria-label="接續備忘"
          value={task.resumeNote || ""}
          autoFocus={editing}
          maxLength={300}
          placeholder="離開前記下進度，回來就能接著做…"
          onChange={(e) =>
            send({
              type: "updateTask",
              id: task.id,
              patch: { resumeNote: e.target.value },
            })
          }
        />
      </label>
      {(task.resumeNote || editing) && (
        <button
          className="icon-button"
          aria-label="清除接續備忘"
          onClick={() => {
            send({
              type: "updateTask",
              id: task.id,
              patch: { resumeNote: "" },
            });
            edit(false);
          }}
        >
          <Icon name="close" size={15} />
        </button>
      )}
    </div>
  );
}

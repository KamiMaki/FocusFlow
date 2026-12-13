import React, { useState } from "react";
import { nowHM, todayKey } from "./logic.js";
import { createIdea } from "./model.js";
import "./forms.css";

const isComposing = (e) =>
  e.nativeEvent?.isComposing || e.isComposing || e.keyCode === 229;

function localTime(ms) {
  if (!ms) return "";
  const date = new Date(ms);
  return `${todayKey(date)}T${nowHM(date)}`;
}

function readPlanning(form) {
  const fields = new FormData(form);
  const tags = fields
    .get("tags")
    .split(/[\s,，、#]+/)
    .filter(Boolean);
  return {
    project: fields.get("project").trim(),
    kind: fields.get("kind").trim(),
    priority: fields.get("priority"),
    tags: [...new Set(tags)],
    targetDate: fields.get("targetDate"),
  };
}

function NamedChoice({ name, label, options, initial }) {
  const [creating, setCreating] = useState(false);
  const [value, setValue] = useState(initial);
  const [draft, setDraft] = useState("");
  const id = React.useId();
  return (
    <div className="planning-choice">
      <div>
        <label htmlFor={id}>{label}</label>
        <button
          type="button"
          className="text-button"
          aria-label={creating ? "選擇既有" + label : "新增" + label}
          onClick={() => setCreating(!creating)}
        >
          {creating ? "選擇既有" : "＋ 新增"}
        </button>
      </div>
      {creating ? (
        <input
          autoFocus
          name={name}
          id={id}
          required
          maxLength={60}
          pattern=".*\S.*"
          title="請輸入名稱，不可只填空白"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={"輸入新" + label + "名稱"}
        />
      ) : (
        <select
          name={name}
          id={id}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        >
          {[...new Set([...(options || []), initial])].map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      )}
    </div>
  );
}

function PlanningFields({ item, kinds, children, project }) {
  return (
    <div className="planning-fields">
      {project}
      <NamedChoice
        name="kind"
        label="類別"
        options={["工作", "個人", "溝通", ...(kinds || [])]}
        initial={item?.kind || "工作"}
      />
      <label>
        優先度
        <select name="priority" defaultValue={item?.priority || "中"}>
          <option>高</option>
          <option>中</option>
          <option>低</option>
        </select>
      </label>
      <label className="planning-tags">
        標籤
        <input
          name="tags"
          defaultValue={item?.tags?.join(" ")}
          placeholder="用空格或逗號分隔，例如 設計、待回覆"
        />
      </label>
      <label>
        目標日期
        <input type="date" name="targetDate" defaultValue={item?.targetDate} />
      </label>
      {children}
      <p className="help">
        只填目標日期會在當天提醒，有指定時間則依指定時間提醒。
      </p>
    </div>
  );
}

export function TaskForm({
  projects,
  kinds,
  task,
  initialProject = "未分類",
  onSave,
  onClose,
}) {
  const [title, setTitle] = useState(task?.title || "");
  const [error, setError] = useState("");
  function submit(e) {
    e.preventDefault();
    if (!title.trim()) return;
    const fields = new FormData(e.currentTarget);
    const custom = fields.get("reminderTime");
    let remindAt = task?.remindAt ?? null;
    if (custom !== localTime(remindAt)) {
      remindAt = custom ? new Date(custom).getTime() : null;
      if (custom && !(remindAt > Date.now())) {
        setError("請選擇未來的提醒時間。");
        return;
      }
    }
    onSave({
      title: title.trim(),
      estimateMin: Number(fields.get("estimate")),
      ...readPlanning(e.currentTarget),
      remindAt,
    });
  }
  return (
    <form onSubmit={submit}>
      <label>
        想完成什麼？
        <input
          autoFocus
          required
          maxLength={2000}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="例如：完成報告的第一段"
          onKeyDown={(e) => {
            if (e.key === "Enter" && isComposing(e)) e.preventDefault();
          }}
        />
      </label>
      <div className="form-grid">
        <NamedChoice
          name="project"
          label="專案"
          options={projects}
          initial={task?.project || initialProject}
        />
        <label>
          預留時間（分鐘）
          <input
            name="estimate"
            type="number"
            min="1"
            max="480"
            required
            defaultValue={task?.estimateMin || 25}
          />
        </label>
      </div>
      <PlanningFields item={task} kinds={kinds}>
        <label>
          指定提醒時間
          <input
            type="datetime-local"
            name="reminderTime"
            defaultValue={localTime(task?.remindAt)}
            onChange={() => setError("")}
          />
        </label>
      </PlanningFields>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <button type="button" className="secondary" onClick={onClose}>
          取消
        </button>
        <button className="primary" disabled={!title.trim()}>
          {task ? "儲存修改" : "新增任務"}
        </button>
      </div>
    </form>
  );
}

export function CaptureForm({
  data,
  idea,
  draft,
  setDraft,
  onSave,
  initialProject = "未分類",
}) {
  const [text, setText] = useState(idea?.text || draft || "");
  const [choice, setChoice] = useState(
    idea?.reminder === "time" ? "custom" : idea?.reminder || "none",
  );
  const [custom, setCustom] = useState(localTime(idea?.remindAt));
  const [error, setError] = useState("");
  function submit(e) {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      const keepSchedule =
        idea &&
        ((choice === "custom" &&
          idea.remindAt &&
          custom === localTime(idea.remindAt)) ||
          choice === idea.reminder);
      const record = keepSchedule
        ? idea
        : createIdea(text, choice, custom, data);
      onSave({
        ...record,
        text: text.trim(),
        ...readPlanning(e.currentTarget),
      });
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <form onSubmit={submit}>
      <label>
        {idea ? "記下的事" : "腦中想到什麼？"}
        <textarea
          autoFocus
          required
          maxLength={2000}
          rows={3}
          value={text}
          placeholder="要回的訊息、突然想到的事、晚點再查的問題…"
          onChange={(e) => {
            setText(e.target.value);
            if (!idea) setDraft(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !isComposing(e)) {
              e.preventDefault();
              e.currentTarget.form.requestSubmit();
            }
          }}
        />
      </label>
      <label>
        什麼時候提醒？
        <select
          value={choice}
          onChange={(e) => {
            setChoice(e.target.value);
            setError("");
          }}
        >
          <option value="none">不指定時間</option>
          <option value="break">下次暫停或休息時</option>
          <option value="10">10 分鐘後</option>
          <option value="30">30 分鐘後</option>
          <option value="60">1 小時後</option>
          <option value="custom">指定時間</option>
        </select>
      </label>
      {choice === "custom" && (
        <label>
          提醒日期與時間
          <input
            type="datetime-local"
            required
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
          />
        </label>
      )}
      <details className="capture-options" open={!!idea}>
        <summary>專案、類別、優先度、標籤與目標日期</summary>
        <PlanningFields
          item={idea}
          kinds={data.kinds}
          project={
            <NamedChoice
              name="project"
              label="專案"
              options={data.projects}
              initial={idea?.project || initialProject}
            />
          }
        />
      </details>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <p className="help">
        {data.settings.quietDuringFocus && "專注中的提醒會留到暫停或休息時。"}
        頁面關閉時無法通知，重開後會補列。
      </p>
      <div className="dialog-actions">
        <span className="help">Enter 儲存 · Shift + Enter 換行</span>
        <button className="primary" disabled={!text.trim()}>
          {idea ? "儲存修改" : "記下，回到專注"}
        </button>
      </div>
    </form>
  );
}

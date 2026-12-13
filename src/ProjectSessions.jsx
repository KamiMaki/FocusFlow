import React, { useState, useEffect, useId } from "react";
import { request } from "./Assistant.jsx";
import {
  normalizeRepo,
  matchingSessions,
  sessionURL,
} from "./projectSessions.js";
import { Icon } from "./Icon.jsx";
import "./sessions.css";

export function ProjectSessions({ data, send, project, task }) {
  const name = task?.project || project;
  const shared = Object.hasOwn(data.projectRepos || {}, name)
    ? data.projectRepos[name]
    : "";
  const current = task?.repo || shared;
  function save(path) {
    if (task) send({ type: "updateTask", id: task.id, patch: { repo: path } });
    else {
      const projectRepos = { ...data.projectRepos, [name]: path };
      if (!path) delete projectRepos[name];
      send({ type: "patch", patch: { projectRepos } });
    }
  }
  function bind(session) {
    send({ type: "updateTask", id: task.id, patch: { session } });
  }
  return (
    <SessionList
      key={JSON.stringify([name, task?.id, current, task?.repo])}
      {...{ save, bind, task, current }}
    />
  );
}

function OpenSession({ session }) {
  return (
    <a
      className="ff-session-link"
      href={sessionURL(session.id)}
      title={"在 OpenChamber 開啟 · " + session.directory}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span>{session.title || session.id}</span> ↗
    </a>
  );
}

function SessionList({ save, bind, task, current }) {
  const listId = useId();
  const [draft, setDraft] = useState(current || "");
  const [edit, setEdit] = useState(!current);
  const [sessions, setSessions] = useState([]);
  const [revision, refresh] = useState(0);
  const [status, setStatus] = useState("loading");
  useEffect(() => {
    let ignored = false;
    setStatus("loading");
    request("sessions")
      .then(({ sessions }) => {
        if (ignored) return;
        setSessions(sessions);
        setStatus("ready");
      })
      .catch(() => {
        if (!ignored) setStatus("error");
      });
    return () => {
      ignored = true;
    };
  }, [revision]);
  const associated = task?.session;
  const matches = matchingSessions(sessions, current).filter(
    (s) => s.id !== associated?.id,
  );
  const directories = [
    ...new Set(sessions.map((s) => normalizeRepo(s.directory)).filter(Boolean)),
  ];
  const normalized = normalizeRepo(draft);
  const label = task ? "任務 Git 根目錄" : "專案 Git 根目錄";
  const commit = () => {
    if (normalized) {
      save(normalized);
      setEdit(false);
    }
  };
  return (
    <section className="ff-sessions" aria-label="OpenChamber 對話">
      <header>
        <Icon name="code" size={17} />
        <strong>OpenChamber</strong>
        <button
          className="text-button"
          type="button"
          onClick={() => refresh((r) => r + 1)}
          disabled={status === "loading"}
        >
          {status === "loading" ? "讀取中…" : "更新對話"}
        </button>
      </header>
      {edit ? (
        <div className="ff-repo-editor">
          <label>
            {label}
            <input
              value={draft}
              list={listId}
              placeholder="輸入完整路徑或選近期目錄"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  commit();
                }
              }}
            />
          </label>
          <datalist id={listId}>
            {directories.map((path) => (
              <option key={path} value={path} />
            ))}
          </datalist>
          <small>
            {draft && !normalized
              ? "請使用本機絕對路徑，例如 D:/work/orders。"
              : task
                ? "只套用於這項任務。請確認選取的是 Git 根目錄。"
                : "請選 Git 根目錄，子目錄內的對話會一併列出。"}
          </small>
          <div>
            <button
              type="button"
              className="secondary"
              disabled={!normalized}
              onClick={commit}
            >
              儲存路徑
            </button>
            {current && (
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setEdit(false);
                  setDraft(current);
                }}
              >
                取消
              </button>
            )}
            {current && (!task || task.repo) && (
              <button
                type="button"
                className="text-button"
                onClick={() => save("")}
              >
                {task ? "沿用專案設定" : "移除專案路徑"}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="ff-session-row">
          <span title={current}>
            {task && !task.repo ? "沿用專案" : "Git"} · {current}
          </span>
          <button
            type="button"
            className="text-button"
            onClick={() => setEdit(true)}
          >
            {task && !task.repo ? "指定任務路徑" : "變更路徑"}
          </button>
        </div>
      )}
      {associated && (
        <div>
          <small>
            已關聯對話
            {current && !matchingSessions([associated], current).length
              ? " · 來自其他目錄"
              : ""}
          </small>
          <div className="ff-session-row">
            <OpenSession session={associated} />
            <button
              className="text-button"
              type="button"
              onClick={() => bind(null)}
            >
              取消關聯
            </button>
          </div>
        </div>
      )}
      {status === "error" && (
        <small role="status">
          對話清單無法更新，請確認本機服務。既有關聯仍保留。
        </small>
      )}
      {current && status === "ready" && !matches.length && !associated && (
        <small>近期 50 筆主對話中沒有符合的項目。</small>
      )}
      {!!matches.length && (
        <div className="ff-session-list">
          {matches.map((s) => (
            <div key={s.id} className="ff-session-row">
              <OpenSession session={s} />
              {task && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => bind(s)}
                >
                  {associated ? "改用這筆" : "關聯任務"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

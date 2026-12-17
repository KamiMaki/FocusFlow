import { Operations } from "./Operations.jsx";
import { Experience } from "./Experience.jsx";
import { Capacity } from "./Capacity.jsx";
import { Guide } from "./Guide.jsx";
import { Modes, Resume } from "./Desk.jsx";
import { undoFor } from "./undo.js";
import { QuickEntry } from "./QuickEntry.jsx";
import { LaterButton, LaterList } from "./Later.jsx";
import { Morning, Closing } from "./Daybook.jsx";
import { Studio, Ready, ReviewWatcher } from "./Studio.jsx";
import { Insights } from "./Insights.jsx";
import { ProjectSessions } from "./ProjectSessions.jsx";
import React, { useEffect, useRef, useState } from "react";
import { loadData, createSaver } from "./api.js";
import { fmtTime, nowHM, buildExport, buildIdeaPrompt } from "./logic.js";
import {
  normalizeData,
  advanceTime,
  transition,
  timerElapsed,
  liveFocusSeconds,
  dueIdeas,
  dueTasks,
  planSummary,
} from "./model.js";
import "./styles.css";
import { Icon } from "./Icon.jsx";
import { TaskForm, CaptureForm } from "./Forms.jsx";
import { Reports, Planner } from "./Assistant.jsx";
import { Queue, Metadata } from "./Queue.jsx";
import { History, Artifacts, minutes } from "./History.jsx";
import { ProjectManager, Settings, Backup } from "./Settings.jsx";
import { sceneLight } from "./sceneLight.js";
import { Scenery, EmptyArt } from "./Scenery.jsx";
import { Search } from "./Search.jsx";
import { Library } from "./Library.jsx";
import { Cycle, CycleStats } from "./Cycle.jsx";

import { Parallel } from "./Parallel.jsx";
import { isWaiting } from "./model.js";
import { AzureDialog } from "./Azure.jsx";
import { Board, WorkItemButton } from "./Board.jsx";
import "./dashboard.css";
import "./workspace.css";
import "./paper.css";
import "./scenery.css";
import "./desk.css";

const isComposing = (e) =>
  e.nativeEvent?.isComposing || e.isComposing || e.keyCode === 229;
function Modal({ title, children, onClose, wide = false }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    dialog.showModal();
    // React autofocus runs before the native dialog becomes focusable.
    dialog
      .querySelector(
        'input[type="search"], form input:not([type]), form textarea, .ai-stack textarea',
      )
      ?.focus({ preventScroll: true });
    const cancel = (e) => {
      e.preventDefault();
      closeRef.current();
    };
    dialog.addEventListener("cancel", cancel);
    return () => {
      dialog.removeEventListener("cancel", cancel);
      dialog.close();
      previous?.focus?.();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`dialog ${wide ? "dialog-wide" : ""}`}
      aria-labelledby="dialog-title"
    >
      <div className="dialog-head">
        <h2 id="dialog-title">{title}</h2>
        <button className="icon-button" aria-label="關閉視窗" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

function FinishForm({ task, elapsed, onSave }) {
  const [summary, setSummary] = useState(task.summary || "");
  const [adjust, setAdjust] = useState(task.adjust || "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(summary, adjust);
      }}
    >
      <p className="dialog-intro">
        {task.title} · {minutes(task.totalSec + elapsed)}
      </p>
      <label>
        完成了什麼？ <span className="muted">選填</span>
        <textarea
          autoFocus
          rows={3}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="記下一點進展，或直接完成。"
        />
      </label>
      <label>
        下次可以調整的地方 <span className="muted">選填</span>
        <textarea
          rows={2}
          value={adjust}
          onChange={(e) => setAdjust(e.target.value)}
        />
      </label>
      <div className="dialog-actions">
        <button className="primary">完成任務</button>
      </div>
    </form>
  );
}

function NoteArea({ data, current, send }) {
  const [tab, setTab] = useState("task");
  const [reply, setReply] = useState("");
  return (
    <details className="panel notes-panel">
      <summary>
        筆記與待回覆{" "}
        <span className="muted">
          {data.replies.filter((r) => !r.done).length
            ? `${data.replies.filter((r) => !r.done).length} 則待回覆`
            : "需要時再展開"}
        </span>
      </summary>
      <div className="detail-body">
        <div className="segmented" aria-label="筆記種類">
          {[
            ["task", "任務筆記"],
            ["global", "隨手筆記"],
            ["replies", "待回覆"],
          ].map(([id, label]) => (
            <button
              key={id}
              className={tab === id ? "selected" : ""}
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "task" && (
          <label>
            {current?.title || "先選一件任務"}
            <textarea
              disabled={!current}
              rows={5}
              value={current?.note || ""}
              placeholder="連結、進度、參考資料…"
              onChange={(e) =>
                send({
                  type: "updateTask",
                  id: current.id,
                  patch: { note: e.target.value },
                })
              }
            />
          </label>
        )}
        {tab === "global" && (
          <label>
            隨手筆記
            <textarea
              rows={5}
              value={data.globalNote}
              onChange={(e) =>
                send({ type: "patch", patch: { globalNote: e.target.value } })
              }
            />
          </label>
        )}
        {tab === "replies" && (
          <>
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (reply.trim()) {
                  send({
                    type: "patch",
                    patch: {
                      replies: [
                        ...data.replies,
                        { text: reply.trim(), done: false },
                      ],
                    },
                  });
                  setReply("");
                }
              }}
            >
              <input
                aria-label="新增待回覆"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="要回覆誰、什麼事？"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && isComposing(e)) e.preventDefault();
                }}
              />
              <button className="secondary" disabled={!reply.trim()}>
                加入
              </button>
            </form>
            {data.replies.map((r, i) => (
              <label className="checkbox-line" key={i}>
                <input
                  type="checkbox"
                  checked={r.done}
                  onChange={() =>
                    send({
                      type: "patch",
                      patch: {
                        replies: data.replies.map((x, j) =>
                          j === i ? { ...x, done: !x.done } : x,
                        ),
                      },
                    })
                  }
                />
                <span className={r.done ? "completed-text" : ""}>{r.text}</span>
              </label>
            ))}
          </>
        )}
      </div>
    </details>
  );
}

export default function App() {
  const [data, setData] = useState(null);
  const dataRef = useRef(null);
  const [loadError, setLoadError] = useState(false);
  const [saveStatus, setSaveStatus] = useState("saved");
  const [now, setNow] = useState(Date.now());
  const [studio, setStudio] = useState(null);
  const openStudio = (task, page = "plan", match) => {
    setStudio({
      revision: (studio?.revision || 0) + 1,
      id: task.id,
      page,
      match,
      scroll: studio?.scroll ?? window.scrollY,
    });
    window.scrollTo(0, 0);
  };
  const [view, setView] = useState("today");
  const [queueRevision, resetQueue] = useState(0);
  const [libraryProject, setLibraryProject] = useState("");
  const [libraryTarget, setLibraryTarget] = useState({ id: null, revision: 0 });
  const navigate = (target, project = "", id = null) => {
    if (target === "library")
      setLibraryTarget((previous) => ({ id, revision: previous.revision + 1 }));
    setLibraryProject(project);
    setStudio(null);
    setView(target);
    window.scrollTo(0, 0);
  };
  const [deskMode, setDeskMode] = useState("overview");
  const focusMode = deskMode === "focus",
    working = deskMode === "work",
    overview = deskMode === "overview";
  const [linkBusy, setLinkBusy] = useState(false);
  const [modal, setModal] = useState(null);
  const [undo, setUndo] = useState(null);
  const [toast, setToast] = useState("");
  const [captureDraft, setCaptureDraft] = useState("");
  const [tab, setTab] = useState("tasks");
  const [quick, setQuick] = useState("");

  const [idleDismissed, setIdleDismissed] = useState(false);
  const idleSince = useRef(Date.now());
  const [breakDismissed, setBreakDismissed] = useState(false);
  const [copied, setCopied] = useState(false);
  const saver = useRef(null);
  if (!saver.current) saver.current = createSaver(500, setSaveStatus);
  const send = (action) => {
    if (!dataRef.current) return;
    const stamp = Date.now();
    const before =
      action.type === "undo"
        ? advanceTime(dataRef.current, stamp)
        : dataRef.current;
    const next = transition(before, action, stamp);
    if (action.type === "undo")
      setToast(next !== before ? "已復原" : "內容已更新，無法復原這次操作。");
    if (next !== before) {
      const inverse = undoFor(before, action, next);
      if (inverse) {
        setUndo(inverse);
        setToast("");
      }
    }
    if (next !== dataRef.current) {
      dataRef.current = next;
      setData(next);
      saver.current.schedule(next);
    }
    return next;
  };
  const load = async () => {
    setLoadError(false);
    try {
      const next = normalizeData(await loadData());
      dataRef.current = next;
      setData(next);
      saver.current.schedule(next);
    } catch {
      setLoadError(true);
    }
  };
  useEffect(() => {
    let active = true;
    loadData()
      .then((raw) => {
        if (active) {
          const next = normalizeData(raw);
          dataRef.current = next;
          setData(next);
          if (JSON.stringify(raw) !== JSON.stringify(next))
            saver.current.schedule(next);
        }
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    const tick = () => {
      setNow(Date.now());
      send({ type: "tick" });
    };
    const timer = setInterval(tick, 1000);
    const visibility = () => {
      if (document.visibilityState === "hidden") saver.current.flush();
      else tick();
    };
    const flush = (e) => {
      saver.current.flush();
      if (saver.current.hasPending()) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const shortcut = (e) => {
      if (
        e.key === "F1" &&
        !e.repeat &&
        dataRef.current &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        setModal({ type: "guide" });
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        e.code === "KeyK" &&
        !e.repeat &&
        !e.isComposing &&
        dataRef.current &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        setModal({ type: e.shiftKey ? "capture" : "search" });
      }
    };
    const retry = () => saver.current.retry();
    window.addEventListener("keydown", shortcut);
    window.addEventListener("beforeunload", flush);
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("keydown", shortcut);
      window.removeEventListener("beforeunload", flush);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", visibility);
      saver.current.flush();
    };
  }, []);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 9000);
    return () => clearTimeout(timer);
  }, [undo]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!data) return;
    document.documentElement.dataset.theme = data.settings.theme;
  }, [data?.settings.theme]);
  useEffect(() => {
    idleSince.current = Date.now();
    setIdleDismissed(false);
    setBreakDismissed(false);
  }, [data?.timer.running, data?.currentId, data?.timer.phase]);

  const notify = (title, body) => {
    if (
      !dataRef.current?.settings.desktopNotifications ||
      typeof Notification === "undefined" ||
      Notification.permission !== "granted"
    )
      return false;
    try {
      const notification = new Notification(title, {
        body,
        tag: "focusflow",
        silent: true,
      });
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
      return true;
    } catch {
      return false;
    }
  };
  useEffect(() => {
    const event = data?.lastTimerEvent;
    if (!event || event.notified) return;
    notify(
      "FocusFlow",
      event.phase === "focus"
        ? "這段專注結束了，休息一下。"
        : "休息結束，準備好再開始。",
    );
    send({
      type: "patch",
      patch: { lastTimerEvent: { ...event, notified: true } },
    });
  }, [data?.lastTimerEvent?.id]);
  useEffect(() => {
    if (
      !data ||
      (data.timer.running &&
        data.timer.phase === "focus" &&
        data.settings.quietDuringFocus)
    )
      return;
    const ideas = dueIdeas(data, now).filter((i) => !i.notifiedAt);
    const tasks = dueTasks(data, now).filter((i) => !i.notifiedAt);
    const due = [...ideas, ...tasks];
    if (
      due.length &&
      notify(
        "FocusFlow 提醒",
        due.length === 1
          ? due[0].text || due[0].title
          : due.length + " 件事等你查看。",
      )
    ) {
      if (ideas.length) send({ type: "notified", ids: ideas.map((i) => i.id) });
      if (tasks.length)
        send({ type: "taskNotified", ids: tasks.map((i) => i.id) });
    }
  }, [data, now]);

  if (!data)
    return (
      <div className="loading-screen">
        <img src="/focusflow.svg" width="36" height="36" alt="" />
        <h1>FocusFlow</h1>
        {loadError ? (
          <>
            <p>暫時讀不到你的資料，請確認本機服務仍在執行。</p>
            <button className="primary" onClick={load}>
              重新載入
            </button>
          </>
        ) : (
          <p role="status">正在準備你的工作空間…</p>
        )}
      </div>
    );
  const retrospect = ["history", "reports", "cycle", "experience"].includes(
    view,
  );
  const reading = studio && data.tasks.find((t) => t.id === studio.id);
  const current = data.tasks.find((t) => t.id === data.currentId && !t.done);
  const step = current?.stepDraft || "";
  const setStep = (value) =>
    send({ type: "updateTask", id: current.id, patch: { stepDraft: value } });
  const nextStep = current?.steps.find((s) => !s.done);
  const toggleStep = (step) => {
    send({
      type: "updateTask",
      id: current.id,
      patch: {
        steps: current.steps.map((s) =>
          s === step
            ? { ...s, done: !s.done, completedAt: s.done ? null : Date.now() }
            : s,
        ),
      },
    });
  };
  const elapsed = timerElapsed(data, now);
  const live = liveFocusSeconds(data, now);
  const plan = planSummary(data, now);
  const isBreak = data.timer.phase === "break";
  const isRunning = data.timer.running;
  const isFocusing = isRunning && data.timer.phase === "focus";
  const focusDone = data.timer.phase === "focusDone";
  const breakDone = data.timer.phase === "breakDone";
  const due = dueIdeas(data, now);
  const dayNote = data.dayNotes?.[data.activeDate] || {};
  const expanded = !dayNote.collapsed;
  const toggleBrief = (visible) =>
    send({
      type: "dayNote",
      date: data.activeDate,
      note: { ...dayNote, collapsed: !visible },
    });
  const quiet = isFocusing && data.settings.quietDuringFocus;
  const reminders = [...dueTasks(data, now), ...due];
  const dark = data.settings.theme === "dark";
  const completed = data.tasks.filter((t) => t.done);
  const close = () => {
    if (linkBusy) return;
    setModal(null);
    setCopied(false);
  };
  const pause = () => {
    send({ type: "pause" });
    setModal({ type: "pause" });
  };
  const start = () => {
    send({ type: "start" });
    setIdleDismissed(false);
  };
  const taskTotal = (t) => t.totalSec + (t.id === data.currentId ? live : 0);
  const timerDisplay =
    isBreak || data.mode === "pomodoro"
      ? fmtTime(
          Math.max(
            0,
            (data.timer.phase === "focus" && !data.timer.hasStarted
              ? data.settings.focusMinutes * 60
              : data.timer.duration) - elapsed,
          ),
        )
      : fmtTime(elapsed);
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setToast("無法自動複製，請在文字框中全選後複製。");
    }
  };
  const exportText =
    modal?.type === "export"
      ? buildExport({
          tasks: data.tasks,
          pauses: data.pauses,
          ideas: data.ideas.filter((i) => !i.done),
          globalNote: data.globalNote,
          currentId: data.currentId,
          elapsed: live,
          now: new Date(now),
        })
      : "";

  return (
    <div
      className="app-shell"
      data-motion={data.settings.softMotion === false ? "still" : "soft"}
    >
      <a className="skip-link" href="#main-content">
        跳到主要內容
      </a>
      <header className="app-header">
        <div className="brand">
          <img src="/focusflow.svg" width="36" height="36" alt="" />
          <span>FocusFlow</span>
        </div>
        <nav className="main-nav" aria-label="主要導覽">
          {[
            ["today", "今日專注", "focus"],
            ["board", "專案看板", "board"],
            ["operations", "開發台", "code"],
            ["library", "文件庫", "note"],
            ["history", "回顧", "history"],
          ].map(([id, name, icon]) => (
            <button
              key={id}
              className={
                (retrospect ? "history" : view) === id ? "selected" : ""
              }
              aria-current={
                (retrospect ? "history" : view) === id ? "page" : undefined
              }
              onClick={() => navigate(id)}
            >
              <Icon name={icon} size={17} />
              {name}
            </button>
          ))}
        </nav>
        <div className="header-end">
          <button
            className="workspace-search"
            title="搜尋工作區 (Ctrl + K)"
            aria-label="搜尋工作區"
            aria-keyshortcuts="Control+K Meta+K"
            onClick={() => setModal({ type: "search" })}
          >
            <Icon name="search" size={18} />
            <kbd>Ctrl K</kbd>
          </button>{" "}
          <button
            className="header-capture secondary"
            title="快速記下 (Ctrl + Shift + K)"
            aria-label="快速記下"
            onClick={() => setModal({ type: "capture" })}
            aria-keyshortcuts="Control+Shift+K Meta+Shift+K"
          >
            <Icon name="plus" size={18} />
            <span>快速記下</span>
          </button>
          {view !== "today" && isFocusing && (
            <button
              className="text-button header-timer"
              onClick={() => navigate("today")}
            >
              <Icon name="focus" size={16} />
              <span>專注中 {timerDisplay}</span>
            </button>
          )}
          <button
            className="icon-button"
            aria-label={dark ? "切換天空藍" : "切換藍黑"}
            title={dark ? "切換天空藍" : "切換藍黑"}
            onClick={() =>
              send({
                type: "settings",
                patch: { theme: dark ? "light" : "dark" },
              })
            }
          >
            <Icon name={dark ? "sun" : "moon"} />
          </button>
          <button
            className="icon-button reminder-icon"
            aria-label="查看提醒"
            title="查看提醒"
            onClick={() => setModal({ type: "reminders" })}
          >
            <Icon name="bell" />
            {!focusMode && !quiet && reminders.length > 0 && <i />}
          </button>
          <button
            className="icon-button"
            title="使用教學 (F1)"
            aria-label="使用教學"
            aria-keyshortcuts="F1"
            onClick={() => setModal({ type: "guide" })}
          >
            <Icon name="help" />
          </button>
          <button
            className="icon-button"
            title="偏好設定"
            aria-label="偏好設定"
            onClick={() => setModal({ type: "settings" })}
          >
            <Icon name="settings" />
          </button>
        </div>
      </header>
      {(saveStatus === "error" || saveStatus === "stale") && (
        <div className="save-error" role="alert">
          <span>
            {saveStatus === "stale"
              ? "其他分頁或本機檔案有更新，已停止存檔。請下載本頁備份，再重新載入。"
              : "目前尚未存檔，內容仍保留在頁面中。"}
          </span>
          <Backup data={data} />
          {saveStatus === "error" && (
            <button className="secondary" onClick={() => saver.current.retry()}>
              重試儲存
            </button>
          )}
        </div>
      )}
      {retrospect && !reading && (
        <nav className="ff-reflect" aria-label="回顧分類">
          {[
            ["history", "歷史回顧", "history"],
            ["cycle", "開發統計", "code"],
            ["experience", "經驗庫", "spark"],
            ["reports", "工作報表", "reports"],
          ].map(([id, title, icon]) => (
            <button
              key={id}
              onClick={() => navigate(id)}
              aria-pressed={view === id}
            >
              <Icon name={icon} size={17} />
              {title}
            </button>
          ))}
        </nav>
      )}
      <ReviewWatcher
        {...{ data, send }}
        quiet={quiet || (view === "today" && focusMode && !reading)}
      >
        <Insights
          {...{ data, send, now }}
          visible={!reading && view === "reports"}
        />
        {reading ? (
          <Studio
            key={JSON.stringify([reading.id, studio.revision])}
            match={studio.match}
            {...{ data, send, saveStatus }}
            task={reading}
            page={studio.page}
            back={() => {
              setStudio(null);
              requestAnimationFrame(() => window.scrollTo(0, studio.scroll));
            }}
          />
        ) : view === "today" ? (
          <>
            <div className="workspace-heading">
              <div>
                <h1>{focusMode ? "專注模式" : "今日專注"}</h1>
                <span className="date-label">
                  {new Date(now).toLocaleDateString("zh-TW", {
                    month: "long",
                    day: "numeric",
                    weekday: "long",
                  })}
                </span>
              </div>
              {overview && (
                <span className="summary">
                  待辦 <b>{data.tasks.length - completed.length} 件</b>　已專注{" "}
                  <b>{minutes(plan.spent * 60)}</b>　完成{" "}
                  <b>{completed.length} 件</b>
                </span>
              )}
              {overview && (
                <>
                  {!isRunning && (
                    <button
                      className="text-button day-action"
                      aria-expanded={expanded}
                      onClick={() => toggleBrief(!expanded)}
                    >
                      <Icon name="sun" size={16} />
                      開工摘要
                    </button>
                  )}
                  <button
                    className="text-button day-action"
                    onClick={() => setModal({ type: "closing" })}
                  >
                    <Icon name="moon" size={16} />
                    {dayNote.closedAt ? "查看收工紀錄" : "收工整理"}
                  </button>
                </>
              )}
              <Modes mode={deskMode} setMode={setDeskMode} />
            </div>
            {overview && (
              <Morning
                {...{ data, now, send, expanded, openStudio }}
                toggle={toggleBrief}
              />
            )}
            {!focusMode && !quiet && reminders.length > 0 && (
              <div className="reminder-banner" role="status">
                <Icon name="bell" />
                <span>{reminders.length} 件事到了提醒時間</span>
                <button
                  className="text-button"
                  onClick={() => setModal({ type: "reminders" })}
                >
                  查看
                </button>
              </div>
            )}
            <main
              id="main-content"
              tabIndex={-1}
              data-desk={deskMode}
              className={`workspace ${focusMode ? "focus-only" : ""}`}
            >
              <section className="focus-column" aria-label="當前專注">
                <section className="panel spotlight">
                  <div
                    data-light={sceneLight(data.settings.sceneLight, now)}
                    data-scene={data.settings.scene || "summit"}
                    data-running={isRunning}
                    className={`focus-card ${focusDone || breakDone ? "end-round" : ""} ${isBreak ? "break-card" : ""}`}
                  >
                    <Scenery scene={data.settings.scene} />
                    <div className="focus-card-top">
                      <span className="eyebrow">
                        <i />
                        {isBreak
                          ? "休息時間"
                          : focusDone
                            ? "完成一段專注"
                            : breakDone
                              ? "休息結束"
                              : isFocusing
                                ? "正在專注"
                                : elapsed > 0
                                  ? "已暫停"
                                  : "目前任務"}
                      </span>
                      {!isBreak && !focusDone && !breakDone && (
                        <div className="segmented" aria-label="計時模式">
                          <button
                            className={
                              data.mode === "pomodoro" ? "selected" : ""
                            }
                            aria-pressed={data.mode === "pomodoro"}
                            onClick={() =>
                              send({ type: "mode", mode: "pomodoro" })
                            }
                          >
                            番茄鐘
                          </button>
                          <button
                            className={
                              data.mode === "stopwatch" ? "selected" : ""
                            }
                            aria-pressed={data.mode === "stopwatch"}
                            onClick={() =>
                              send({ type: "mode", mode: "stopwatch" })
                            }
                          >
                            碼表
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="focus-title" key={current?.id}>
                      <h2 title={current?.title}>
                        {isBreak
                          ? "走走、喝口水。"
                          : current?.title || "想把注意力放在哪裡？"}
                      </h2>
                      {current && !isBreak && (
                        <span className="project-label">
                          {current.project} · {current.estimateMin} 分鐘
                          {current.targetDate &&
                            " · 目標 " + current.targetDate}
                          <button
                            className="ff-edit"
                            title="編輯目前任務"
                            aria-label={"編輯 " + current.title}
                            onClick={() =>
                              setModal({ type: "editTask", id: current.id })
                            }
                          >
                            <Icon name="edit" size={15} />
                          </button>
                        </span>
                      )}
                    </div>
                    {!current && !isBreak ? (
                      <div className="focus-empty">
                        <EmptyArt />
                        <p>加一件小任務，讓接下來的時間有個方向。</p>
                        <button
                          className="primary"
                          onClick={() => setModal({ type: "task" })}
                        >
                          <Icon name="plus" size={18} />
                          安排第一件事
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="timer-area">
                          <div
                            className={`timer ${focusDone || breakDone ? "timer-message" : ""}`}
                            role="timer"
                            aria-label={
                              focusDone || breakDone
                                ? "計時已結束"
                                : isBreak
                                  ? "休息剩餘時間"
                                  : "專注計時"
                            }
                          >
                            {focusDone ? (
                              "辛苦了。"
                            ) : breakDone ? (
                              "準備好了嗎？"
                            ) : (
                              <>
                                {focusMode &&
                                  (data.mode === "pomodoro" || isBreak) && (
                                    <svg
                                      className="focus-dial"
                                      viewBox="0 0 100 100"
                                      aria-hidden="true"
                                    >
                                      <circle cx="50" cy="50" r="48" />
                                      <circle
                                        cx="50"
                                        cy="50"
                                        r="48"
                                        pathLength="100"
                                        strokeDasharray="100"
                                        strokeDashoffset={
                                          100 -
                                          Math.min(
                                            100,
                                            (100 * elapsed) /
                                              data.timer.duration,
                                          )
                                        }
                                      />
                                    </svg>
                                  )}
                                {timerDisplay.split("").map((digit, index) => (
                                  <span
                                    key={index + "-" + digit}
                                    className="clock-digit"
                                  >
                                    {digit}
                                  </span>
                                ))}
                              </>
                            )}
                          </div>
                          {(focusDone || breakDone || isBreak) && (
                            <p>
                              {focusDone
                                ? "這段時間已記下，休息後再繼續。"
                                : breakDone
                                  ? "準備好再開始下一段。"
                                  : "休息不計入專注時間"}
                            </p>
                          )}
                        </div>
                        {(data.mode === "pomodoro" || isBreak) &&
                          !focusDone &&
                          !breakDone && (
                            <progress
                              className="focus-progress"
                              aria-label={isBreak ? "休息進度" : "本段專注進度"}
                              value={elapsed}
                              max={data.timer.duration}
                            />
                          )}
                        <div className="timer-actions">
                          {isBreak ? (
                            <>
                              <button
                                className="primary"
                                onClick={() =>
                                  send({
                                    type: isRunning ? "pause" : "resumeBreak",
                                  })
                                }
                              >
                                <Icon
                                  name={isRunning ? "pause" : "play"}
                                  size={18}
                                />
                                {isRunning ? "暫停休息" : "繼續休息"}
                              </button>
                              <button
                                className="text-button"
                                onClick={() => send({ type: "endBreak" })}
                              >
                                結束休息
                              </button>
                            </>
                          ) : focusDone ? (
                            <>
                              <button
                                className="primary"
                                onClick={() => send({ type: "break" })}
                              >
                                <Icon name="cup" size={18} />
                                休息 {data.settings.breakMinutes} 分鐘
                              </button>
                              <button className="secondary" onClick={start}>
                                繼續專注
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                className="primary"
                                onClick={isFocusing ? pause : start}
                              >
                                <Icon
                                  name={isFocusing ? "pause" : "play"}
                                  size={18}
                                />
                                {isFocusing
                                  ? "暫停一下"
                                  : isWaiting(current)
                                    ? "開始專注並審查"
                                    : elapsed > 0
                                      ? "繼續專注"
                                      : "開始專注"}
                              </button>
                            </>
                          )}
                          {!isBreak && current && (
                            <button
                              className="secondary"
                              onClick={() => {
                                send({ type: "pause", silent: true });
                                setModal({ type: "finish", id: current.id });
                              }}
                            >
                              <Icon name="check" size={18} />
                              完成任務
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                  {current && !isBreak && (!focusMode || nextStep) && (
                    <div className="next-action">
                      {nextStep ? (
                        <button
                          className="do-next"
                          aria-label={"完成下一步 " + nextStep.text}
                          title={"勾選完成 · " + nextStep.text}
                          onClick={() => toggleStep(nextStep)}
                        >
                          <Icon name="circle" size={19} />
                          <span>下一步</span>
                          <strong>{nextStep.text}</strong>
                        </button>
                      ) : current.steps.length ? (
                        <span className="steps-finished">
                          <Icon name="check" size={18} />
                          步驟已全數完成
                        </span>
                      ) : (
                        <button
                          className="text-button"
                          onClick={() =>
                            document.getElementById("step-input")?.focus()
                          }
                        >
                          <Icon name="plus" size={17} />
                          加入第一個步驟
                        </button>
                      )}
                      <span className="action-time">
                        今日投入 {minutes(taskTotal(current))}
                      </span>
                    </div>
                  )}
                </section>
                {overview && current && !isBreak && (
                  <Resume key={current.id} task={current} send={send} />
                )}
                {current && !isBreak && current.cycle && !focusMode && (
                  <div className="work-tools">
                    <Cycle data={data} send={send} now={now} task={current} />
                  </div>
                )}
                {current && !focusMode && (
                  <div className="ff-tools">
                    <button
                      className="text-button"
                      onClick={() => openStudio(current)}
                    >
                      <Icon name="spark" size={16} />
                      思考與計畫
                    </button>
                    <button
                      className="text-button"
                      onClick={() => openStudio(current, "work")}
                    >
                      <Icon name="arrow" size={16} />
                      交接開發
                    </button>
                    <button
                      className="text-button"
                      onClick={() => openStudio(current, "review")}
                    >
                      <Icon name="code" size={16} />
                      開啟驗收
                    </button>
                    {!current.cycle && (
                      <>
                        <Cycle
                          data={data}
                          send={send}
                          now={now}
                          task={current}
                        />
                        <button
                          className="text-button"
                          onClick={() => navigate("library", current.project)}
                        >
                          <Icon name="note" size={16} />
                          本專案文件
                        </button>
                      </>
                    )}
                  </div>
                )}
                {isFocusing &&
                  data.mode === "stopwatch" &&
                  elapsed >= 50 * 60 &&
                  !breakDismissed && (
                    <div className="gentle-prompt">
                      <span>已經投入一段時間了，要休息一下嗎？</span>
                      <button
                        className="text-button"
                        onClick={() => send({ type: "break" })}
                      >
                        休息 {data.settings.breakMinutes} 分鐘
                      </button>
                      <button
                        className="icon-button"
                        aria-label="稍後再休息"
                        onClick={() => setBreakDismissed(true)}
                      >
                        <Icon name="close" size={16} />
                      </button>
                    </div>
                  )}
                {current &&
                  !isRunning &&
                  data.timer.phase === "focus" &&
                  now - idleSince.current >= 5 * 60000 &&
                  !idleDismissed && (
                    <div className="gentle-prompt">
                      <span>準備好回到「{current.title}」了嗎？</span>
                      <button className="text-button" onClick={start}>
                        繼續
                      </button>
                      <button
                        className="text-button"
                        onClick={() => setIdleDismissed(true)}
                      >
                        稍後
                      </button>
                    </div>
                  )}
                <QuickEntry
                  {...{
                    quick,
                    setQuick,
                    setCaptureDraft,
                    setToast,
                    setModal,
                    data,
                    send,
                    now,
                  }}
                />
                {current && !focusMode && (
                  <section className="panel next-step">
                    <div className="panel-heading">
                      <Icon name="tasks" size={19} />
                      <h2>執行步驟</h2>
                      <span className="count">
                        {current.steps.filter((s) => s.done).length} /{" "}
                        {current.steps.length}
                      </span>
                      <button
                        className="text-button ai-link"
                        onClick={() =>
                          setModal({ type: "planner", taskId: current.id })
                        }
                      >
                        <Icon name="spark" size={17} />
                        AI 規劃
                      </button>
                      <LaterButton item={current} {...{ data, send, now }} />
                      <WorkItemButton task={current} setModal={setModal} />
                    </div>
                    <form
                      className="inline-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (step.trim()) {
                          send({
                            type: "updateTask",
                            id: current.id,
                            patch: {
                              stepDraft: "",
                              steps: [
                                ...(current.steps || []),
                                { text: step.trim(), time: nowHM() },
                              ],
                            },
                          });
                        }
                      }}
                    >
                      <input
                        id="step-input"
                        aria-label="新增下一步"
                        value={step}
                        onChange={(e) => setStep(e.target.value)}
                        placeholder="寫下一個小動作…"
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && isComposing(e))
                            e.preventDefault();
                        }}
                      />
                      <button
                        className="icon-button"
                        aria-label="加入下一步"
                        disabled={!step.trim()}
                      >
                        <Icon name="plus" size={18} />
                      </button>
                    </form>
                    <Artifacts task={current} />
                    {!focusMode && current.cycle && (
                      <button
                        className="text-button project-files"
                        onClick={() => navigate("library", current.project)}
                      >
                        <Icon name="note" size={16} />
                        本專案文件
                      </button>
                    )}
                    {(current.steps || []).map((s, i) => (
                      <div className="step-row" key={i}>
                        <label>
                          <input
                            type="checkbox"
                            checked={!!s.done}
                            onChange={() => toggleStep(s)}
                          />
                          <span>{s.text}</span>
                        </label>
                        <time>{s.time}</time>
                        <button
                          className="icon-button"
                          aria-label={`移除步驟：${s.text}`}
                          onClick={() =>
                            send({
                              type: "updateTask",
                              id: current.id,
                              patch: {
                                steps: current.steps.filter((_, j) => i !== j),
                              },
                            })
                          }
                        >
                          <Icon name="close" size={16} />
                        </button>
                      </div>
                    ))}
                  </section>
                )}
                {overview && (
                  <NoteArea data={data} current={current} send={send} />
                )}
                {overview && (
                  <details className="panel interruption-panel">
                    <summary>
                      今日中斷紀錄{" "}
                      <span className="muted">{data.pauses.length} 次</span>
                    </summary>
                    <div className="detail-body">
                      {!data.pauses.length && (
                        <p className="help">
                          還沒有紀錄。需要暫停時，隨時可以停下來。
                        </p>
                      )}
                      {data.pauses.map((p, i) => (
                        <p className="log-line" key={i}>
                          <time>{p.time}</time>
                          <span>
                            {p.reason} · {p.task}
                          </span>
                        </p>
                      ))}
                    </div>
                  </details>
                )}
              </section>
              {!focusMode && (
                <div className="rail">
                  <Ready {...{ data, send }} open={openStudio} />
                  <LaterList {...{ data, send, now, quiet }} />
                  <Parallel {...{ data, send, now }} />
                  {working && (
                    <>
                      {current && (
                        <section className="panel work-note">
                          <Resume
                            key={current.id}
                            task={current}
                            send={send}
                            always
                          />
                        </section>
                      )}
                      <NoteArea data={data} current={current} send={send} />
                      <button
                        className="secondary"
                        onClick={() => setDeskMode("overview")}
                      >
                        查看全部待辦
                      </button>
                    </>
                  )}
                  {overview && (
                    <>
                      <Queue
                        key={JSON.stringify([
                          tab,
                          libraryProject,
                          queueRevision,
                        ])}
                        initialProject={libraryProject}
                        openStudio={openStudio}
                        {...{ data, send, setModal, tab, setTab, now, quiet }}
                      />
                      <Capacity {...{ data, now, send, setModal }} />
                    </>
                  )}
                </div>
              )}
            </main>
            {!focusMode && (
              <footer className="daily-footer">
                <button
                  className="text-button"
                  onClick={() => setModal({ type: "export" })}
                >
                  匯出今日紀錄
                </button>
                <span className="save-status" role="status">
                  {saveStatus === "saved" && <Icon name="check" size={14} />}
                  {saveStatus === "saved"
                    ? "已儲存"
                    : saveStatus === "saving"
                      ? "儲存中…"
                      : "尚未儲存"}
                </span>
              </footer>
            )}
          </>
        ) : view === "operations" ? (
          <Operations {...{ data, send, now, openStudio, setModal }} />
        ) : view === "board" ? (
          <Board
            openStudio={openStudio}
            {...{ data, send, now, setModal }}
            onOpenProject={(project) => {
              setDeskMode("overview");
              setTab("tasks");
              navigate("today", project);
            }}
          />
        ) : view === "library" ? (
          <Library
            key={libraryTarget.revision}
            initialId={libraryTarget.id}
            initialProject={libraryProject}
            {...{ data, send, now, saveStatus }}
          />
        ) : view === "experience" ? (
          <Experience {...{ data, send, now, openStudio }} />
        ) : view === "cycle" ? (
          <CycleStats data={data} now={now} />
        ) : view === "reports" ? (
          <Reports data={data} now={now} send={send} />
        ) : (
          <History data={data} now={now} />
        )}
        <div
          className={`toast ${toast || undo ? "visible" : ""}`}
          role="status"
        >
          {undo?.message || toast}
          {undo && (
            <button
              className="text-button"
              style={{ pointerEvents: "auto", marginLeft: 14 }}
              onClick={() => {
                send({ type: "undo", undo });
                setUndo(null);
              }}
            >
              復原
            </button>
          )}
        </div>
        {modal && (
          <Modal
            key={modal.type}
            title={
              {
                capacity: "安排今天",
                guide: "使用教學",
                closing: "收工整理",
                sessions: modal.project + " · 開發連線",
                azure: "Azure DevOps 工作項目",
                search: "搜尋工作區",
                task: "新增任務",
                editTask: "編輯任務",
                capture: "快速記下",
                schedule: "編輯想法",
                record: "項目紀錄",
                planner: "拆解計畫",
                reminders: "到期提醒",
                finish: "完成這件事",
                pause: "已暫停，喘口氣。",
                settings: "偏好設定",
                projects: "專案與類別",
                export: "今日紀錄",
                prompt: "把想法整理成任務",
                deleteIdea: "刪除這則紀錄？",
              }[modal.type]
            }
            onClose={close}
            wide={["guide", "export", "prompt"].includes(modal.type)}
          >
            {modal.type === "capacity" && (
              <Capacity edit {...{ data, now, send, setModal }} />
            )}
            {modal.type === "guide" && (
              <Guide
                data={data}
                go={(target) => {
                  if (
                    [
                      "projects",
                      "capacity",
                      "settings",
                      "capture",
                      "closing",
                      "search",
                      "task",
                    ].includes(target)
                  )
                    return setModal({ type: target });
                  close();
                  if (["plan", "review"].includes(target) && current)
                    return openStudio(current, target);
                  if (target === "today") setDeskMode("overview");
                  navigate(target);
                }}
              />
            )}
            {modal.type === "closing" && (
              <Closing
                {...{ data, now, send }}
                finish={(confirmed = true) => {
                  close();
                  if (confirmed) setToast("已整理今天的工作，辛苦了。");
                }}
              />
            )}
            {modal.type === "sessions" && (
              <ProjectSessions {...{ data, send }} project={modal.project} />
            )}
            {modal.type === "azure" && (
              <AzureDialog
                {...{ data, send }}
                taskId={modal.taskId}
                setBusy={setLinkBusy}
              />
            )}
            {modal.type === "search" && (
              <Search
                {...{ data, navigate, send, setModal, openStudio }}
                notice={setToast}
                showProject={(project) => {
                  setDeskMode("overview");
                  setTab("tasks");
                  resetQueue((n) => n + 1);
                  navigate("today", project);
                }}
                onClose={close}
              />
            )}
            {(modal.type === "task" || modal.type === "editTask") && (
              <TaskForm
                projects={data.projects}
                kinds={data.kinds}
                initialProject={modal.project || data.newTaskProj}
                task={data.tasks.find((t) => t.id === modal.id)}
                onClose={close}
                onSave={(values) => {
                  send(
                    modal.type === "editTask"
                      ? { type: "updateTask", id: modal.id, patch: values }
                      : { type: "addTask", ...values },
                  );
                  close();
                }}
              />
            )}
            {(modal.type === "capture" || modal.type === "schedule") && (
              <CaptureForm
                initialProject={modal.project || "未分類"}
                data={data}
                idea={data.ideas.find((i) => i.id === modal.id)}
                draft={captureDraft}
                setDraft={setCaptureDraft}
                onSave={(idea) => {
                  send(
                    modal.type === "schedule"
                      ? {
                          type: "ideaSchedule",
                          id: modal.id,
                          patch: idea,
                        }
                      : { type: "capture", idea },
                  );
                  if (modal.type === "capture") setCaptureDraft("");
                  close();
                  setToast(
                    modal.type === "schedule"
                      ? "想法已更新。"
                      : "記下了，回到眼前的事。",
                  );
                }}
              />
            )}
            {modal.type === "finish" &&
              data.tasks.some((t) => t.id === modal.id) && (
                <FinishForm
                  task={data.tasks.find((t) => t.id === modal.id)}
                  elapsed={modal.id === data.currentId ? live : 0}
                  onSave={(summary, adjust) => {
                    send({ type: "complete", id: modal.id, summary, adjust });
                    close();
                  }}
                />
              )}
            {modal.type === "pause" && (
              <>
                <Resume task={current} send={send} always />
                <p className="dialog-intro">想記下原因嗎？可以直接略過。</p>
                <div className="reason-options">
                  {[
                    "會議",
                    "訊息回覆",
                    "被打斷",
                    "分心了",
                    "休息",
                    "換任務",
                  ].map((reason) => (
                    <button
                      key={reason}
                      className="secondary"
                      onClick={() => {
                        send({ type: "reason", reason });
                        close();
                      }}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
                <div className="dialog-actions">
                  <button className="text-button" onClick={close}>
                    略過
                  </button>
                  <button
                    className="primary"
                    onClick={() => {
                      send({ type: "break" });
                      close();
                    }}
                  >
                    休息 {data.settings.breakMinutes} 分鐘
                  </button>
                </div>
              </>
            )}
            {modal.type === "deleteIdea" && (
              <>
                <p className="dialog-intro">
                  {data.ideas.find((i) => i.id === modal.id)?.text}
                </p>
                <p className="help">
                  刪除後有 9 秒可以復原。關閉視窗會把它留在已處理中。
                </p>
                <div className="dialog-actions">
                  <button className="secondary" onClick={close}>
                    保留
                  </button>
                  <button
                    className="primary"
                    onClick={() => {
                      send({ type: "ideaRemove", id: modal.id });
                      close();
                    }}
                  >
                    刪除紀錄
                  </button>
                </div>
              </>
            )}
            {modal.type === "planner" && (
              <Planner
                data={data}
                send={send}
                task={data.tasks.find((t) => t.id === modal.taskId)}
                idea={data.ideas.find((i) => i.id === modal.ideaId)}
                onClose={() => {
                  if (modal.ideaId) setTab("tasks");
                  close();
                }}
              />
            )}
            {modal.type === "record" && (
              <div className="record">
                <h2>{modal.item.title || modal.item.text}</h2>
                <Metadata item={modal.item} />
                <Artifacts task={modal.item} />
                {modal.item.steps?.map((s, i) => (
                  <p key={i}>
                    {s.done ? "✓" : "○"} {s.text}
                  </p>
                ))}
                <p>{modal.item.note}</p>
                <p>{modal.item.summary}</p>
                <p>{modal.item.adjust}</p>
                {modal.item.completedAt && (
                  <p>
                    完成於{" "}
                    {new Date(modal.item.completedAt).toLocaleString("zh-TW")}
                  </p>
                )}
              </div>
            )}
            {modal.type === "reminders" &&
              (!reminders.length ? (
                <p>目前沒有到期的提醒。</p>
              ) : (
                reminders.map((item) => {
                  const kind = due.includes(item) ? "idea" : "task";
                  return (
                    <article key={kind + item.id} className="idea-item">
                      <p>{item.title || item.text}</p>
                      <div className="idea-actions">
                        <button
                          className="text-button"
                          onClick={() =>
                            setModal({
                              type: kind === "idea" ? "schedule" : "editTask",
                              id: item.id,
                            })
                          }
                        >
                          編輯
                        </button>
                        <button
                          className="text-button"
                          onClick={() =>
                            send({ type: kind + "Snooze", id: item.id })
                          }
                        >
                          10 分後
                        </button>
                        <button
                          className="text-button"
                          onClick={() =>
                            send({ type: kind + "Dismiss", id: item.id })
                          }
                        >
                          關閉提醒
                        </button>
                      </div>
                    </article>
                  );
                })
              ))}
            {modal.type === "settings" && (
              <Settings data={data} send={send} notice={setToast} />
            )}
            {modal.type === "projects" && (
              <ProjectManager data={data} send={send} />
            )}
            {(modal.type === "export" || modal.type === "prompt") && (
              <>
                <p className="help">複製後可以直接貼給 AI 整理。</p>
                <textarea
                  className="export-text"
                  aria-label="可複製文字"
                  readOnly
                  rows={13}
                  value={
                    modal.type === "export"
                      ? exportText
                      : buildIdeaPrompt(modal.text)
                  }
                />
                <div className="dialog-actions">
                  <button
                    className="primary"
                    onClick={() =>
                      copy(
                        modal.type === "export"
                          ? exportText
                          : buildIdeaPrompt(modal.text),
                      )
                    }
                  >
                    {copied ? "已複製" : "複製文字"}
                  </button>
                </div>
              </>
            )}
          </Modal>
        )}
      </ReviewWatcher>
    </div>
  );
}

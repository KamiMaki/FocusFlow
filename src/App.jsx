import React, { useEffect, useRef, useState } from "react";
import { loadData, createSaver } from "./api.js";
import {
  fmtTime,
  nowHM,
  computeToday,
  computeAnalytics,
  buildExport,
  buildIdeaPrompt,
} from "./logic.js";
import {
  normalizeData,
  transition,
  timerElapsed,
  liveFocusSeconds,
  createIdea,
  dueIdeas,
  planSummary,
} from "./model.js";
import "./styles.css";
import {Icon} from "./Icon.jsx";
import {TaskForm,CaptureForm} from "./Forms.jsx";
import {Reports,Planner,ModelSettings} from "./Assistant.jsx";
import {Queue,Metadata} from "./Queue.jsx";
import {dueTasks} from "./model.js";
import {Lake} from "./Lake.jsx";import "./dashboard.css";

const minutes = (sec) => `${Math.round(sec / 60)} 分`;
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

function Artifacts({task}){
  if(!task.artifacts?.length) return null;
  return <div className="references">{task.artifacts.map((value,i)=>
    /^https?:\/\//i.test(value)?<a key={i} href={value} title={value} target="_blank" rel="noopener noreferrer">產物 {i+1}</a>:<span key={i}>{value}</span>)}</div>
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

function ProjectManager({ data, send }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  return (
    <>
      <p className="help">移除專案時，任務會保留在「未分類」。</p>
      <div className="project-list">
        {data.projects.map((project) => (
          <ProjectRow
            key={project}
            project={project}
            projects={data.projects}
            send={send}
          />
        ))}
      </div>
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          const value = name.trim();
          if (!value) return;
          if (data.projects.includes(value)) {
            setError("已經有這個專案了。");
            return;
          }
          send({
            type: "patch",
            patch: { projects: [...data.projects, value], newTaskProj: value },
          });
          setName("");
          setError("");
        }}
      >
        <label className="grow">
          新增專案
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
          />
        </label>
        <button className="secondary" disabled={!name.trim()}>
          新增
        </button>
      </form>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
    </>
  );
}
function ProjectRow({ project, projects, send }) {
  const [name, setName] = useState(project);
  const invalid =
    !name.trim() || (name.trim() !== project && projects.includes(name.trim()));
  return (
    <div className="project-row">
      <input
        aria-label={`專案名稱：${project}`}
        value={name}
        disabled={project === "未分類"}
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
      />
      {project !== "未分類" && (
        <>
          <button
            className="text-button"
            disabled={invalid || name === project}
            onClick={() =>
              send({ type: "renameProject", oldName: project, name })
            }
          >
            儲存
          </button>
          <button
            className="text-button"
            onClick={() => send({ type: "removeProject", name: project })}
          >
            移除
          </button>
        </>
      )}
    </div>
  );
}

function Backup({data}){
  function download(){
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
    link.download="FocusFlow-"+data.activeDate+".json";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  return <button className="secondary" onClick={download}>下載本頁 JSON 備份</button>
}

function Settings({ data, send, notice }) {
  const [permission, setPermission] = useState(() =>
    typeof Notification === "undefined"
      ? "unsupported"
      : Notification.permission,
  );
  const enable = async () => {
    try {
      const value = await Notification.requestPermission();
      setPermission(value);
      send({
        type: "settings",
        patch: { desktopNotifications: value === "granted" },
      });
    } catch {
      notice("這個瀏覽器無法開啟桌面通知，頁面內提醒仍可使用。");
    }
  };
  const update = (patch) => send({ type: "settings", patch });
  return (
    <div className="settings-content"><ModelSettings data={data} send={send}/><Backup data={data}/>
      <div className="form-grid">
        <label>
          每段專注
          <select
            value={data.settings.focusMinutes}
            onChange={(e) => update({ focusMinutes: Number(e.target.value) })}
          >
            {[15, 25, 40, 50, 60].map((n) => (
              <option key={n} value={n}>
                {n} 分鐘
              </option>
            ))}
          </select>
        </label>
        <label>
          休息時間
          <select
            value={data.settings.breakMinutes}
            onChange={(e) => update({ breakMinutes: Number(e.target.value) })}
          >
            {[3, 5, 10, 15].map((n) => (
              <option key={n} value={n}>
                {n} 分鐘
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="help">時間設定從下一段開始套用。</p>
      <label>
        今天可用的專注時間
        <select
          value={data.settings.dailyMinutes}
          onChange={(e) => update({ dailyMinutes: Number(e.target.value) })}
        >
          {[60, 120, 180, 240, 300, 360, 420, 480].map((n) => (
            <option key={n} value={n}>
              {n / 60} 小時
            </option>
          ))}
        </select>
      </label>
      <label>
        外觀
        <select
          value={data.settings.theme}
          onChange={(e) => update({ theme: e.target.value })}
        >
          <option value="dark">藍黑</option>
          <option value="light">天空藍</option>
        </select>
      </label>
      <label className="checkbox-line">
        <input
          type="checkbox"
          checked={data.settings.quietDuringFocus}
          onChange={(e) => update({ quietDuringFocus: e.target.checked })}
        />
        <span>專注時先收好提醒，休息時再看</span>
      </label>
      <div className="setting-divider">
        <h3>桌面通知</h3>
        <p className="help">
          不播放音效。需保持 FocusFlow
          頁面與本機服務開啟；電腦休眠或瀏覽器節流可能讓通知延後。
        </p>
        {permission === "unsupported" ? (
          <p className="help">這個瀏覽器未提供桌面通知；頁面內提醒仍可使用。</p>
        ) : permission === "denied" ? (
          <p className="help">通知已被封鎖，可以在瀏覽器的網站設定中開啟。</p>
        ) : data.settings.desktopNotifications && permission === "granted" ? (
          <button
            className="secondary"
            onClick={() => update({ desktopNotifications: false })}
          >
            關閉桌面通知
          </button>
        ) : (
          <button className="secondary" onClick={enable}>
            開啟桌面通知
          </button>
        )}
      </div>
      <p className="help">
        快速記下：Ctrl / ⌘ + Shift + K（在 FocusFlow 頁面內）
      </p>
    </div>
  );
}

function History({ data, now }) {
  const [selected, setSelected] = useState(0);
  const days = [
    computeToday(
      data.tasks,
      data.pauses,
      data.currentId,
      liveFocusSeconds(data, now),
    ),
    ...data.history,
  ];
  const day = days[Math.min(selected, days.length - 1)];
  const analytics = computeAnalytics(days);
  const total = (d) => Object.values(d.byProj || {}).reduce((a, b) => a + b, 0);
  return (
    <main className="history-layout" id="main-content" tabIndex={-1}>
      <section className="panel history-days">
        <div className="panel-heading">
          <h2>每日紀錄</h2>
        </div>
        {days.map((d, i) => (
          <button
            key={d.date}
            className={`day-button ${i === selected ? "selected" : ""}`}
            onClick={() => setSelected(i)}
            aria-pressed={i === selected}
          >
            <span>{d.date}</span>
            <span className="muted">
              {minutes(total(d))} · 完成 {d.done} 件
            </span>
          </button>
        ))}
      </section>
      <section className="panel day-detail">
        <div className="panel-heading">
          <h2>{day.date}</h2>
          <span className="muted">專注 {minutes(total(day))}</span>
        </div>
        {!day.tasks.length && (
          <p className="empty-copy">還沒有紀錄，從一小段專注開始。</p>
        )}
        {day.tasks.map((t, i) => (
          <div className="history-task" key={i}>
            <Icon name={t.done ? "check" : "note"} />
            <div className="grow">
              <strong>{t.title}</strong>
              <span className="muted">
                {t.project} · {t.done ? "已完成" : "進行中"}
              </span>
              <Metadata item={t}/><Artifacts task={t}/>
              {t.steps?.map((step,i)=><p key={i}>{step.done?"✓":"○"} {step.text}</p>)}
              {t.summary && <p>{t.summary}</p>}
              {t.adjust && <p>待調整 · {t.adjust}</p>}
              {t.note && <p className="preserve-lines">{t.note}</p>}
            </div>
            <span className="muted">{minutes(t.totalSec)}</span>
          </div>
        ))}
        <details className="disclosure">
          <summary>中斷紀錄 · {(day.pauses || []).length}</summary>
          <div className="detail-body">
            {(day.pauses || []).map((p, i) => (
              <p className="log-line" key={i}>
                <time>{p.time}</time>
                <span>
                  {p.reason} · {p.task}
                </span>
              </p>
            ))}
            {!day.pauses?.length && <p className="help">這天沒有中斷紀錄。</p>}
          </div>
        </details>
      </section>
      <section className="panel analytics">
        <div className="panel-heading">
          <h2>最近 7 天</h2>
        </div>
        <p className="metric">
          {minutes(analytics.avgSec)}
          <span>每日平均專注</span>
        </p>
        <div
          className="trend"
          role="img"
          aria-label={analytics.trend
            .map(({ day: d, total: t }) => `${d.date}：${minutes(t)}`)
            .join("；")}
        >
          {analytics.trend.map(({ day: d, total: t }) => (
            <div className="trend-day" key={d.date}>
              <span>{Math.round(t / 60)}</span>
              <div className="trend-track">
                <div style={{ height: `${(t / analytics.maxDay) * 100}%` }} />
              </div>
              <span>{d.date === "今天" ? "今天" : d.date.slice(5)}</span>
            </div>
          ))}
        </div>
        <h3>專案投入</h3>
        {analytics.projStats.map((p) => (
          <div className="bar-item" key={p.name}>
            <div>
              <span>{p.name}</span>
              <span>{minutes(p.sec)}</span>
            </div>
            <progress max="1" value={p.ratio} />
          </div>
        ))}
        <h3>中斷原因</h3>
        {analytics.reasonStats.map((r) => (
          <div className="bar-item" key={r.reason}>
            <div>
              <span>{r.reason}</span>
              <span>{r.count} 次</span>
            </div>
            <progress max="1" value={r.ratio} />
          </div>
        ))}
        <p className="help">{analytics.insight}</p>
      </section>
    </main>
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
  const [view, setView] = useState("today");
  const [focusMode, setFocusMode] = useState(false);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState("");
  const [captureDraft, setCaptureDraft] = useState("");
  const [tab,setTab]=useState("tasks");
  const [quick,setQuick]=useState("");
  const [step, setStep] = useState("");
  const [idleDismissed, setIdleDismissed] = useState(false);
  const idleSince = useRef(Date.now());
  const [breakDismissed, setBreakDismissed] = useState(false);
  const [copied, setCopied] = useState(false);
  const saver = useRef(null);
  if (!saver.current) saver.current = createSaver(500, setSaveStatus);
  const send = (action) => {
    if (!dataRef.current) return;
    const next = transition(dataRef.current, action);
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
          if (JSON.stringify(raw)!==JSON.stringify(next)) saver.current.schedule(next);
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
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.code === "KeyK" &&
        !e.repeat &&
        !e.isComposing &&
        dataRef.current &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        setModal({ type: "capture" });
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
  useEffect(()=>setStep(""),[data?.currentId]);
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
    const ideas=dueIdeas(data,now).filter(i=>!i.notifiedAt);
    const tasks=dueTasks(data,now).filter(i=>!i.notifiedAt);
    const due=[...ideas,...tasks];
    if(due.length && notify("FocusFlow 提醒",due.length===1?due[0].text||due[0].title:due.length+" 件事等你查看。")){
      if(ideas.length) send({type:"notified",ids:ideas.map(i=>i.id)});
      if(tasks.length) send({type:"taskNotified",ids:tasks.map(i=>i.id)});
    }
  }, [data, now]);

  if (!data)
    return (
      <div className="loading-screen">
        <img src="/focusflow.svg" width="36" height="36" alt=""/>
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
  const current = data.tasks.find((t) => t.id === data.currentId && !t.done);
  const elapsed = timerElapsed(data, now);
  const live = liveFocusSeconds(data, now);
  const plan = planSummary(data, now);
  const isBreak = data.timer.phase === "break";
  const isRunning = data.timer.running;
  const isFocusing = isRunning && data.timer.phase === "focus";
  const focusDone = data.timer.phase === "focusDone";
  const breakDone = data.timer.phase === "breakDone";
  const due = dueIdeas(data, now);
  const quiet = isFocusing && data.settings.quietDuringFocus;
  const reminders=[...dueTasks(data,now),...due];
  const dark=data.settings.theme==="dark";
  const completed = data.tasks.filter((t) => t.done);
  const close = () => {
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
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        跳到主要內容
      </a>
      <header className="app-header">
        <div className="brand">
          <img src="/focusflow.svg" width="36" height="36" alt=""/>
          <span>FocusFlow</span>
        </div>
        <nav className="main-nav" aria-label="主要導覽">
          {[["today","今日專注","focus"],["history","歷史回顧","history"],["reports","工作報表","reports"]].map(([id,name,icon])=>
            <button key={id} className={view===id?"selected":""} aria-current={view===id?"page":undefined} onClick={()=>setView(id)}><Icon name={icon} size={17}/>{name}</button>)}
        </nav>
        <div className="header-end">
          {view !== "today" && isFocusing && (
            <button
              className="text-button header-timer"
              onClick={() => setView("today")}
            >
              <Icon name="focus" size={16} />
              <span>專注中 {timerDisplay}</span>
            </button>
          )}
          <button className="icon-button" aria-label={dark?"切換天空藍":"切換藍黑"} title={dark?"切換天空藍":"切換藍黑"} onClick={()=>send({type:"settings",patch:{theme:dark?"light":"dark"}})}><Icon name={dark?"sun":"moon"}/></button>
          <button className="icon-button reminder-icon" aria-label="查看提醒" title="查看提醒" onClick={()=>setModal({type:"reminders"})}><Icon name="bell"/>{!quiet && reminders.length>0 && <i/>}</button>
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
          <Backup data={data}/>
          {saveStatus === "error" && (
            <button className="secondary" onClick={() => saver.current.retry()}>
              重試儲存
            </button>
          )}
        </div>
      )}
      {view === "today" ? (
        <>
          <div className="workspace-heading">
            <div>
              <h1>{focusMode?"專注模式":"今日專注"}</h1>
              <span className="date-label">{new Date(now).toLocaleDateString("zh-TW",{month:"long",day:"numeric",weekday:"long"})}</span>
            </div>
            {!focusMode && <span className="summary">已專注 <b>{minutes(plan.spent*60)}</b>　完成 <b>{completed.length} 件</b></span>}
            <button
              className="secondary focus-toggle"
              aria-pressed={focusMode}
              onClick={() => setFocusMode(!focusMode)}
            >
              <Icon name="focus" />
              {focusMode ? "回到總覽" : "專注模式"}
            </button>
          </div>
          {!quiet && reminders.length>0 && <div className="reminder-banner" role="status"><Icon name="bell"/><span>{reminders.length} 件事到了提醒時間</span><button className="text-button" onClick={()=>setModal({type:"reminders"})}>查看</button></div>}
          <main
            id="main-content"
            tabIndex={-1}
            className={`workspace ${focusMode ? "focus-only" : ""}`}
          >
            <section className="focus-column" aria-label="當前專注">
              <div
                className={`panel focus-card ${isBreak ? "break-card" : ""}`}
              >
                <Lake/><div className="focus-card-top">
                  <span className="eyebrow"><i/>
                    {isBreak
                      ? "休息時間"
                      : focusDone
                        ? "完成一段專注"
                        : breakDone
                          ? "休息結束"
                          : isFocusing
                            ? "正在專注"
                            : elapsed > 0
                              ? "隨時可以繼續"
                              : "目前任務"}
                  </span>
                  {!isBreak && !focusDone && !breakDone && (
                    <div className="segmented" aria-label="計時模式">
                      <button
                        className={data.mode === "pomodoro" ? "selected" : ""}
                        aria-pressed={data.mode === "pomodoro"}
                        onClick={() => send({ type: "mode", mode: "pomodoro" })}
                      >
                        番茄鐘
                      </button>
                      <button
                        className={data.mode === "stopwatch" ? "selected" : ""}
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
                <div className="focus-title">
                  <span className="project-label">
                    {isBreak
                      ? "暫時放下手上的事"
                      : current?.project || "從一件事開始"}
                  </span>
                  <h2>
                    {isBreak
                      ? "走走、喝口水。"
                      : current?.title || "想把注意力放在哪裡？"}
                  </h2>
                </div>
                {!current && !isBreak ? (
                  <div className="focus-empty">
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
                        {focusDone
                          ? "辛苦了。"
                          : breakDone
                            ? "準備好了嗎？"
                            : timerDisplay}
                      </div>
                      {(focusDone||breakDone||isBreak)&&<p>{focusDone?"這段時間已記下，休息後再繼續。":breakDone?"準備好再開始下一段。":"休息不計入專注時間"}</p>}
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
                              : elapsed > 0
                                ? "繼續專注"
                                : "開始專注"}
                          </button>
                        </>
                      )}
                      {!isBreak && current && (                          <button
                            className="secondary"
                            onClick={() => {
                              send({ type: "pause", silent:true });
                              setModal({ type: "finish", id: current.id });
                            }}
                          >
                            <Icon name="check" size={18} />
                            完成任務
                          </button>
 )}
                    </div>
                    {current && !isBreak && (
                      <div className="focus-foot">
                        <span>這件事已投入 {minutes(taskTotal(current))}</span>
                        <span>預留 {current.estimateMin} 分</span>
                      </div>
                    )}
                  </>
                )}
              </div>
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
              <form className="capture-strip panel" onSubmit={e=>{
                e.preventDefault();
                if(!quick.trim()) return;
                send({type:"capture",idea:createIdea(quick,"none","",data)});
                setQuick("");setToast("已放進收件匣。");
              }}>
                <Icon name="ideas"/>
                <input aria-label="快速收件" maxLength={2000} placeholder="隨手記下想法、待辦或要回覆的事…" value={quick} onChange={e=>setQuick(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&isComposing(e))e.preventDefault()}}/>
                {quick.trim()?<button className="primary">收進去</button>:<kbd>Ctrl ⇧ K</kbd>}
                <button className="icon-button" type="button" aria-label="設定分類與提醒" title="設定分類與提醒" onClick={()=>{if(quick.trim()){setCaptureDraft(quick);setQuick("")}setModal({type:"capture"})}}><Icon name="bell" size={18}/></button>
              </form>
              {current && (
                <section className="panel next-step">
                  <div className="panel-heading">
                    <Icon name="tasks" size={19}/><h2>執行步驟</h2><span className="count">{current.steps.filter(s=>s.done).length} / {current.steps.length}</span>
                    <button className="text-button ai-link" onClick={()=>setModal({type:"planner",taskId:current.id})}><Icon name="spark" size={17}/>AI 規劃</button>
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
                            steps: [
                              ...(current.steps || []),
                              { text: step.trim(), time: nowHM() },
                            ],
                          },
                        });
                        setStep("");
                      }
                    }}
                  >
                    <input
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
                  <Artifacts task={current}/>
                  {(current.steps || []).map((s, i) => (
                    <div className="step-row" key={i}>
                      <label><input type="checkbox" checked={!!s.done} onChange={()=>send({type:"updateTask",id:current.id,patch:{steps:current.steps.map((v,j)=>i===j?{...v,done:!v.done,completedAt:v.done?null:Date.now()}:v)}})}/><span>{s.text}</span></label>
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
              {!focusMode && (
                <NoteArea data={data} current={current} send={send} />
              )}
              {!focusMode && (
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
            {!focusMode && <div className="rail">
              <Queue key={tab} {...{data,send,setModal,tab,setTab,now,quiet}}/>
              <section className="panel budget">
                <div><h2>今日投入</h2><button className="text-button" onClick={()=>setModal({type:"settings"})}>{Math.round(plan.spent)} / {plan.budget} 分鐘</button></div>
                <progress aria-label="今日投入" max={plan.budget} value={Math.min(plan.spent,plan.budget)}/>
                <p className="help">全部待辦尚需約 {Math.ceil(plan.remaining)} 分鐘</p>
              </section>
            </div>}
          </main>
          {!focusMode && (
            <footer className="daily-footer">
              <span>
                今天已專注 <strong>{minutes(plan.spent * 60)}</strong>
              </span>
              <span>
                完成 <strong>{completed.length}</strong> 件事
              </span>
              <button
                className="text-button"
                onClick={() => setModal({ type: "export" })}
              >
                匯出今日紀錄
              </button>
              <span className="save-status" role="status">
                {saveStatus === "saved"
                  ? "已儲存"
                  : saveStatus === "saving"
                    ? "儲存中…"
                    : "尚未儲存"}
              </span>
            </footer>
          )}
        </>
      ) : view==="reports"? <Reports data={data} now={now} send={send}/> : (
        <History data={data} now={now} />
      )}
      <button
        className="capture-fab"
        onClick={() => setModal({ type: "capture" })}
        aria-keyshortcuts="Control+Shift+K Meta+Shift+K"
      >
        <Icon name="plus" size={18} />
        <span>快速記下</span>
      </button>
      <div className={`toast ${toast ? "visible" : ""}`} role="status">
        {toast}
      </div>
      {modal && (
        <Modal
          title={
            {
              task: "安排一件事",
              editTask: "調整任務",
              capture: "快速記下",
              schedule: "編輯想法", record:"項目紀錄", planner:"拆解計畫",reminders:"到期提醒",
              finish: "完成這件事",
              pause: "已暫停，喘口氣。",
              settings: "照自己的步調",
              projects: "管理專案",
              export: "今日紀錄",
              prompt: "把想法整理成任務",
              deleteIdea: "刪除這則紀錄？",
            }[modal.type]
          }
          onClose={close}
          wide={["export", "prompt"].includes(modal.type)}
        >
          {(modal.type === "task" || modal.type === "editTask") && (
            <TaskForm
              projects={data.projects}
              initialProject={data.newTaskProj}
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
                        patch:idea,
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
                  setToast("完成了一件事，留一點空間給自己。");
                }}
              />
            )}
          {modal.type === "pause" && (
            <>
              <p className="dialog-intro">想記下原因嗎？可以直接略過。</p>
              <div className="reason-options">
                {["會議", "訊息回覆", "被打斷", "分心了", "休息", "換任務"].map(
                  (reason) => (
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
                  ),
                )}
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
                刪除後無法復原；也可以關閉視窗，把它留在已處理中。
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
          {modal.type==="planner" && <Planner data={data} send={send} task={data.tasks.find(t=>t.id===modal.taskId)} idea={data.ideas.find(i=>i.id===modal.ideaId)} onClose={()=>{if(modal.ideaId)setTab("tasks");close()}}/>}
          {modal.type==="record" && <div className="record"><h2>{modal.item.title||modal.item.text}</h2><Metadata item={modal.item}/><Artifacts task={modal.item}/>{modal.item.steps?.map((s,i)=><p key={i}>{s.done?"✓":"○"} {s.text}</p>)}<p>{modal.item.note}</p><p>{modal.item.summary}</p><p>{modal.item.adjust}</p>{modal.item.completedAt&&<p>完成於 {new Date(modal.item.completedAt).toLocaleString("zh-TW")}</p>}</div>}
          {modal.type==="reminders" && (!reminders.length?<p>目前沒有到期的提醒。</p>:reminders.map(item=>{
            const kind=due.includes(item)?"idea":"task";
            return <article key={kind+item.id} className="idea-item"><p>{item.title||item.text}</p><div className="idea-actions">
              <button className="text-button" onClick={()=>setModal({type:kind==="idea"?"schedule":"editTask",id:item.id})}>編輯</button>
              <button className="text-button" onClick={()=>send({type:kind+"Snooze",id:item.id})}>10 分後</button>
              <button className="text-button" onClick={()=>send({type:kind+"Dismiss",id:item.id})}>關閉提醒</button>
            </div></article>
          }))}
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
    </div>
  );
}


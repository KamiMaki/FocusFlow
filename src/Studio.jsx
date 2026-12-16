import { isDeferred } from "./later.js";
import React, { useEffect, useRef, useState } from "react";
import { Review, Handoff, refreshCi } from "./Review.jsx";
import { ProjectSessions } from "./ProjectSessions.jsx";
import { Thinking } from "./Thinking.jsx";
import { Icon } from "./Icon.jsx";
import { isWaiting } from "./model.js";
import { repoFor, hasReview } from "./reviewFlow.js";
import { checkArrival, waitLabel, waitingReports } from "./arrival.js";
import "./arrival.css";

export function Studio({ task, page, match, back, data, send, saveStatus }) {
  const [tab, setTab] = useState(page);
  const [pushing, setPushing] = useState(false);
  const repo = repoFor(data, task);
  const curtain = useRef(null);
  useEffect(() => {
    if (!pushing) return;
    const block = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", block);
    const dialog = curtain.current;
    dialog.showModal();
    return () => {
      dialog.close();
      window.removeEventListener("beforeunload", block);
    };
  }, [pushing]);
  return (
    <main className="ff-studio" id="main-content">
      <button className="text-button ff-back" onClick={back}>
        <Icon name="arrow" size={16} />
        回到工作區
      </button>
      <div className="ff-line ff-heading">
        <div>
          <small>
            {task.project}　/　{String(task.id).slice(0, 8)}
          </small>
          <h1>{task.title}</h1>
        </div>
        <nav aria-label="任務流程">
          {[
            ["plan", "思考與計畫"],
            ["work", "交接開發"],
            ["review", "驗收與交付"],
          ].map(([id, title], i) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
            >
              <small>0{i + 1}</small>
              {title}
            </button>
          ))}
        </nav>
      </div>
      {tab === "plan" && (
        <div className="ff-plan">
          <aside className="ff-context">
            <small>任務摘要</small>
            <h2>{task.project}</h2>
            <p>
              {task.kind}　·　預計 {task.estimateMin} 分鐘
            </p>
            {task.note && <p>{task.note}</p>}
            {task.targetDate && <small>目標日 {task.targetDate}</small>}
            <hr />
            <small>這次的計畫</small>
            <p>
              {task.confirmedPlanId
                ? "已確認版本"
                : task.planVersions?.length
                  ? "等待確認"
                  : "還沒有儲存版本"}
            </p>
            {task.steps.length > 0 && (
              <ul>
                {task.steps.map((step, i) => (
                  <li key={i}>
                    {step.done ? "✓ " : ""}
                    {step.text}
                  </li>
                ))}
              </ul>
            )}
            {task.confirmedPlanId && (
              <button className="text-button" onClick={() => setTab("work")}>
                交接開發 →
              </button>
            )}
          </aside>
          <Thinking {...{ match, task, data, send, now: Date.now() }} />
        </div>
      )}
      {tab === "work" && (
        <div className="ff-work">
          <Handoff {...{ task, data, send }} />
          <ProjectSessions {...{ data, task, send }} project={task.project} />
        </div>
      )}
      {tab === "review" && (
        <Review
          onHandoff={() => setTab("work")}
          key={JSON.stringify([repo, task.id])}
          {...{ task, send, data, saveStatus, setPushing }}
        />
      )}
      <dialog
        ref={curtain}
        className="dialog"
        onCancel={(e) => e.preventDefault()}
      >
        <p>已送出推送要求，正在核對結果。請保持視窗開啟，避免重複操作。</p>
      </dialog>
    </main>
  );
}

const ArrivalContext = React.createContext(null);

export function ReviewWatcher({ data, send, quiet = false, children }) {
  const latest = useRef();
  latest.current = { data, send, quiet };
  const trigger = useRef(null);
  const [checks, setChecks] = useState(new Map());
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    let active = true,
      busy = false,
      timer,
      ciTimer;
    const getData = () => latest.current.data;
    async function cycle() {
      if (busy || !active) return;
      clearTimeout(timer);
      busy = true;
      const targets = waitingReports(getData());
      const next = new Map();
      const arrivals = [];
      if (targets.length) setChecking(true);
      try {
        for (const target of targets) {
          const result = await checkArrival(target, getData);
          if (!active) return;
          if (result.kind === "discard") continue;
          if (result.kind === "ready") {
            const updated = latest.current.send(result.action);
            const saved = updated?.tasks.find((t) => t.id === target.task.id);
            if (
              saved &&
              hasReview(saved) &&
              saved.reviewReady.head === result.action.head
            )
              arrivals.push(saved);
          } else next.set(target.key, { kind: result.kind, time: Date.now() });
        }
        if (active) {
          setChecks(next);
          if (arrivals.length && !latest.current.quiet) setNotice(arrivals);
        }
      } finally {
        busy = false;
        if (active) {
          setChecking(false);
          timer = setTimeout(cycle, 30000);
        }
      }
    }
    async function refreshBuilds() {
      for (const task of getData().tasks) {
        if (!active) return;
        if (["pending", "running"].includes(task.delivery?.ci?.state))
          await refreshCi(task, latest.current.send);
      }
      if (active) ciTimer = setTimeout(refreshBuilds, 30000);
    }
    timer = setTimeout(cycle, 1000);
    ciTimer = setTimeout(refreshBuilds, 1000);
    trigger.current = cycle;
    return () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(ciTimer);
      trigger.current = null;
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    if (quiet) {
      setNotice(null);
      return;
    }
    const timer = setTimeout(() => setNotice(null), 5200);
    return () => clearTimeout(timer);
  }, [notice, quiet]);
  return (
    <ArrivalContext.Provider
      value={{ checks, checking, quiet, refresh: () => trigger.current?.() }}
    >
      {children}
      {!quiet && notice && (
        <div role="status" className="ff-arrival-notice">
          <Icon name="check" size={17} />
          <span>
            {notice.length === 1 ? notice[0].title : notice.length + " 份報告"}{" "}
            · 已可驗收
          </span>
        </div>
      )}
    </ArrivalContext.Provider>
  );
}

const issueNames = {
  binding: "請檢查專案路徑",
  invalid: "報告尚未通過核對",
  offline: "無法讀取本機報告",
  stale: "等待本輪新版本",
};
function ArrivalStatus({ data, open }) {
  const sync = React.useContext(ArrivalContext);
  const targets = waitingReports(data);
  if (!sync || !targets.length) return null;
  const problems = targets.filter(
    (t) => issueNames[sync.checks.get(t.key)?.kind],
  );
  const last = Math.max(
    ...targets.map((t) => sync.checks.get(t.key)?.time || 0),
  );
  const summary = problems.length
    ? problems.length + " 件需留意"
    : last
      ? "尚未收到新報告"
      : "等待檢查";
  return (
    <div className="ff-arrival-status" data-error={!!problems.length}>
      <div className="ff-arrival-sync">
        <span aria-live={sync.quiet ? "off" : "polite"}>
          {sync.checking ? "正在檢查報告…" : summary}
        </span>
        <small>
          {last
            ? new Date(last).toLocaleTimeString("zh-TW", {
                hour12: false,
                hour: "2-digit",
                minute: "2-digit",
              })
            : null}
        </small>
        <button
          type="button"
          className="text-button"
          disabled={sync.checking}
          onClick={sync.refresh}
          aria-label="重新檢查驗收報告"
          title="重新檢查所有已連接且等待中的報告"
        >
          <Icon name="history" size={15} />
          檢查報告
        </button>
      </div>
      {problems.map((t) => (
        <button
          key={t.key}
          className="text-button ff-arrival-issue"
          onClick={() => open(t.task, "review")}
        >
          <span>{t.task.title}</span>
          {issueNames[sync.checks.get(t.key).kind]}
          <Icon name="arrow" size={14} />
        </button>
      ))}
    </div>
  );
}

export function Ready({ data, open, send }) {
  const tasks = data.tasks
    .filter(
      (t) =>
        !t.done &&
        !isWaiting(t) &&
        !isDeferred(t, Date.now()) &&
        hasReview(t) &&
        repoFor(data, t) === t.reviewReady.repo,
    )
    .sort((a, b) => a.reviewReady.at - b.reviewReady.at);
  const [pending, setPending] = useState(null);
  function start(task, confirm) {
    const ready = task.cycle?.entries.at(-1)?.stage === "ready";
    if (ready && data.timer.running && !confirm) {
      setPending({
        id: task.id,
        startedAt: data.timer.startedAt,
        currentId: data.currentId,
        head: task.reviewReady.head,
      });
      return;
    }
    if (ready) send({ type: "reviewWaiting", id: task.id });
    open(task, "review");
  }
  return (
    <>
      {tasks.length > 0 && (
        <section className="ff-ready panel" aria-label="待我驗收">
          <h2>
            <Icon name="tasks" size={18} />
            待我驗收 <span className="count">{tasks.length}</span>
          </h2>
          {tasks.map((task) => {
            const confirm =
              data.timer.running &&
              pending?.id === task.id &&
              pending.startedAt === data.timer.startedAt &&
              pending.currentId === data.currentId &&
              pending.head === task.reviewReady.head;
            const at = new Date(task.reviewReady.at);
            return (
              <div key={task.id} className="ff-line">
                <div>
                  <p>{task.title}</p>
                  <small>
                    {task.project} ·{" "}
                    <time title={at.toLocaleString("zh-TW")}>
                      {waitLabel(task.reviewReady.at)}送達
                    </time>
                  </small>
                </div>
                {confirm && (
                  <button
                    className="text-button"
                    onClick={() => setPending(null)}
                  >
                    取消
                  </button>
                )}
                <button
                  className="text-button"
                  onClick={() => start(task, confirm)}
                >
                  {confirm
                    ? data.timer.phase === "break"
                      ? "結束休息並切換"
                      : "儲存專注並切換"
                    : "查看成果"}
                </button>
              </div>
            );
          })}
        </section>
      )}
      <ArrivalStatus data={data} open={open} />
    </>
  );
}

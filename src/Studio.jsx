import React, { useEffect, useRef, useState } from "react";
import { Review, Handoff, refreshCi } from "./Review.jsx";
import { ProjectSessions } from "./ProjectSessions.jsx";
import { Thinking } from "./Thinking.jsx";
import { Icon } from "./Icon.jsx";
import { localPost, repoFor, hasReview } from "./reviewFlow.js";
import { isWaiting } from "./model.js";

export function Studio({ task, page, back, data, send, saveStatus }) {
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
          <Thinking {...{ task, data, send, now: Date.now() }} />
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

export function ReviewWatcher({ data, send }) {
  const latest = useRef({ data, send });
  latest.current = { data, send };
  useEffect(() => {
    let active = true,
      timer;
    async function check() {
      const { data, send } = latest.current;
      for (const task of data.tasks) {
        if (!active) break;
        if (["pending", "running"].includes(task.delivery?.ci?.state)) {
          await refreshCi(task, send);
        }
        const repo = repoFor(data, task);
        if (!repo || !isWaiting(task)) continue;
        try {
          const { report, publishedAt, head } = await localPost(
            "review/inspect",
            { repo, taskId: task.id },
          );
          if (active && report.units.at(-1).sha === head)
            send({
              type: "reviewReady",
              id: task.id,
              head,
              at: publishedAt,
              repo,
            });
        } catch {
          /* A missing or incomplete file is retried. Explicit inspection shows the error. */
        }
      }
      if (active) timer = setTimeout(check, 30000);
    }
    timer = setTimeout(check, 1000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  return null;
}

export function Ready({ data, open, send }) {
  const tasks = data.tasks.filter(
    (t) => !t.done && hasReview(t) && repoFor(data, t) === t.reviewReady.repo,
  );
  const [pending, setPending] = useState(null);
  if (!tasks.length) return null;
  function start(task) {
    const ready = task.cycle?.entries.at(-1)?.stage === "ready";
    if (ready && data.timer.running && pending !== task.id) {
      setPending(task.id);
      return;
    }
    if (ready) send({ type: "reviewWaiting", id: task.id });
    open(task, "review");
  }
  return (
    <section className="ff-ready panel">
      <h2>
        待我驗收 <span className="count">{tasks.length}</span>
      </h2>
      {tasks.map((task) => (
        <div key={task.id} className="ff-line">
          <div>
            <small>{task.project}</small>
            <p>{task.title}</p>
          </div>
          {pending === task.id && (
            <button className="text-button" onClick={() => setPending(null)}>
              取消
            </button>
          )}
          <button className="text-button" onClick={() => start(task)}>
            {pending === task.id ? "儲存專注並切換" : "查看成果"}
          </button>
        </div>
      ))}
    </section>
  );
}

import React, { useMemo, useState } from "react";
import { projectRows } from "./board.js";
import { Icon } from "./Icon.jsx";
import { todayKey } from "./logic.js";
import { cycleLabel } from "./cycle.js";
import "./board.css";

export function WorkItemButton({ task, setModal }) {
  const link = task.boardLink;
  return (
    <button
      className="work-item"
      data-linked={!!link?.id}
      title={link?.id ? "查看連結與重新核對" : "建立或連結 Azure 工作項目"}
      onClick={() =>
        setModal({ type: "azure", taskId: task.id, project: task.project })
      }
    >
      {link?.id ? (
        <>
          <Icon name="check" size={14} />#{link.id} · {link.state}
        </>
      ) : link?.pending ? (
        "待核對連結"
      ) : (
        <>
          <Icon name="plus" size={14} />
          Azure 開卡
        </>
      )}
    </button>
  );
}

function Group({ openStudio, items, label, current, today, setModal }) {
  return (
    <section className="board-group">
      <h3>
        {label}
        <span>{items.length}</span>
      </h3>
      {items.length === 0 && <p>暫無任務</p>}
      {items.map((task) => (
        <article
          key={task.id}
          className="board-item"
          data-current={current === task}
        >
          <button
            className="board-task"
            title="查看思考與計畫"
            onClick={() => openStudio(task)}
          >
            {current === task && <Icon name="focus" size={15} />}
            {task.title}
          </button>
          <div className="board-meta">
            {task.cycle?.closedAt == null &&
              task.cycle?.entries?.at(-1)?.stage !== "ready" &&
              cycleLabel(task.cycle) && <span>{cycleLabel(task.cycle)}</span>}
            {task.cycle?.deliveredAt != null && <span>已交付待結案</span>}
            {task.priority === "高" && <b>高優先</b>}
            {task.targetDate && (
              <time className={task.targetDate < today ? "board-late" : ""}>
                {task.targetDate === today
                  ? "今日到期"
                  : (task.targetDate < today ? "逾期 " : "") +
                    task.targetDate.slice(5)}
              </time>
            )}
            <button
              className="text-button ff-board-review"
              data-ready={!!task.reviewReady}
              onClick={() => openStudio(task, "review")}
            >
              {task.delivery?.ci
                ? "CI · " +
                  ({
                    pending: "等待",
                    running: "執行中",
                    failed: "失敗",
                    succeeded: "通過",
                    disabled: "未設定",
                    canceled: "取消",
                    partial: "部分成功",
                  }[task.delivery.ci.state] || "待查")
                : task.review?.acceptedAt
                  ? "已驗收"
                  : task.review?.returnedHead &&
                      task.review?.returnedHead === task.reviewReady?.head
                    ? "已退回"
                    : task.reviewReady
                      ? "待驗收"
                      : "驗收"}
            </button>
            <WorkItemButton task={task} setModal={setModal} />
          </div>
        </article>
      ))}
    </section>
  );
}

export function Board({ openStudio, data, now, setModal, onOpenProject }) {
  const [search, setSearch] = useState("");
  const today = todayKey(new Date(now));
  const rows = useMemo(() => projectRows(data, now), [data, today]);
  const query = search.trim().toLowerCase();
  const matches = rows.filter((row) =>
    row.project.toLowerCase().includes(query),
  );
  const sum = (fn) => matches.reduce((n, r) => n + fn(r), 0);
  return (
    <main id="main-content" className="board-page">
      <div className="workspace-heading">
        <div>
          <h1>專案看板</h1>
          <span className="board-count">{matches.length} 個專案</span>
        </div>
        <div className="board-tools">
          <label>
            <Icon name="search" size={17} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜尋專案"
              aria-label="搜尋專案"
            />
          </label>
          <button
            className="primary"
            onClick={() => setModal({ type: "projects" })}
          >
            <Icon name="plus" size={16} />
            新增專案
          </button>
        </div>
      </div>
      <div className="board-info">
        <span>
          <Icon name="focus" size={16} />
          {sum((r) => r.active.length)} 項進行中
        </span>
        <span>
          <Icon name="history" size={16} />
          其中 {sum((r) => r.waiting)} 項等候 AI
        </span>
        <span>
          <Icon name="tasks" size={16} />
          {sum((r) => r.planned.length)} 項計畫要做
        </span>
        {sum((r) => r.overdue) > 0 && (
          <span className="board-late">{sum((r) => r.overdue)} 項逾期</span>
        )}
      </div>
      {!matches.length && (
        <section className="panel board-empty">
          {query
            ? "找不到符合的專案，試試其他關鍵字。"
            : "新增專案後，這裡會依任務進度自動分組。"}
        </section>
      )}
      <div className="board-columns">
        {matches.map(
          ({ project, current, total, done, percent, active, planned }) => (
            <section
              className="board-column"
              key={project}
              aria-label={project}
            >
              <header>
                <h2>
                  <button
                    title={"查看專案任務 · " + project}
                    onClick={() => onOpenProject(project)}
                  >
                    {project}
                    <Icon name="arrow" size={16} />
                  </button>
                </h2>
                <button
                  className="icon-button"
                  style={{ marginLeft: "auto" }}
                  aria-label={project + " 開發連線"}
                  title="連接 Git 與 OpenChamber"
                  onClick={() => setModal({ type: "sessions", project })}
                >
                  <Icon name="code" size={16} />
                </button>
                <button
                  className="icon-button"
                  aria-label={project + " 新增任務"}
                  title="新增任務"
                  onClick={() => setModal({ type: "task", project })}
                >
                  <Icon name="plus" size={17} />
                </button>
              </header>
              <div className="board-ratio">
                <span>
                  {done} / {total} 已完成
                </span>
                <b>{total ? percent + "%" : "—"}</b>
              </div>
              <progress
                max={total || 1}
                value={done}
                aria-label={project + " 任務完成度"}
              />
              {done && done === total ? (
                <p className="board-empty">所有任務已完成</p>
              ) : (
                <>
                  <Group
                    label="進行中"
                    items={active}
                    {...{ current, today, setModal, openStudio }}
                  />
                  <Group
                    label="計畫要做"
                    items={planned}
                    {...{ current, today, setModal, openStudio }}
                  />
                </>
              )}
            </section>
          ),
        )}
      </div>
    </main>
  );
}

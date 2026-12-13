import React, { useEffect, useMemo, useState } from "react";
import { boardFilters, boardView, projectRows } from "./board.js";
import { Icon } from "./Icon.jsx";
import { todayKey } from "./logic.js";
import { cycleLabel } from "./cycle.js";
import "./board.css";
import "./board-view.css";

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

const limit = 3;
const returnKey = "focusflow:board-return";
function restoreBoard() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(returnKey));
    if (
      typeof saved?.search === "string" &&
      Object.hasOwn(boardFilters, saved.filter) &&
      Array.isArray(saved.expanded)
    )
      return saved;
  } catch {
    /* Storage may be disabled. */
  }
  return { search: "", filter: "all", expanded: [] };
}
function toggle(list, key) {
  return list.includes(key) ? list.filter((v) => v !== key) : [...list, key];
}
function Group({
  openStudio,
  items,
  label,
  current,
  today,
  setModal,
  ready,
  expanded,
  onExpand,
}) {
  return (
    <section className="board-group">
      <h3>
        {label}
        <span>{items.length}</span>
      </h3>
      {items.length === 0 && <p>暫無任務</p>}
      {(expanded ? items : items.slice(0, limit)).map((task) => (
        <article
          key={task.id}
          className="board-item"
          data-current={current === task}
          data-review={ready.has(task.id)}
        >
          <button
            className="board-task"
            title={ready.has(task.id) ? "開啟驗收" : "查看思考與計畫"}
            onClick={() =>
              openStudio(task, ready.has(task.id) ? "review" : "plan")
            }
          >
            {current === task && <Icon name="focus" size={15} />}
            {task.title}
          </button>
          <div className="board-meta">
            {!ready.has(task.id) &&
              task.cycle?.closedAt == null &&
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
              {ready.has(task.id)
                ? "待我驗收 ↗"
                : task.delivery?.ci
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
                      : "驗收"}
            </button>
            <WorkItemButton task={task} setModal={setModal} />
          </div>
        </article>
      ))}
      {items.length > limit && (
        <button
          className="board-more"
          aria-expanded={expanded}
          onClick={onExpand}
        >
          {expanded ? "收回" : "另有 " + (items.length - limit) + " 項"}{" "}
          <Icon name={expanded ? "up" : "down"} size={14} />
        </button>
      )}
    </section>
  );
}

export function Board({
  openStudio,
  data,
  send,
  now,
  setModal,
  onOpenProject,
}) {
  const [view, setView] = useState(restoreBoard);
  const { search, filter, expanded } = view;
  useEffect(() => {
    try {
      sessionStorage.removeItem(returnKey);
    } catch {
      /* Optional cache */
    }
  }, []);
  function visit(task, page) {
    try {
      sessionStorage.setItem(returnKey, JSON.stringify(view));
    } catch {
      /* Optional cache */
    }
    openStudio(task, page);
  }
  function change(key, name) {
    const list = Array.isArray(data.settings[key]) ? data.settings[key] : [];
    send({ type: "settings", patch: { [key]: toggle(list, name) } });
  }
  const today = todayKey(new Date(now));
  const rows = useMemo(() => projectRows(data, now), [data, today]);
  const { matches, counts } = useMemo(
    () => boardView(rows, search, filter, now),
    [rows, search, filter, today],
  );
  const filtered = filter !== "all";
  const reset = () => setView({ filter: "all", search: "", expanded: [] });
  return (
    <main id="main-content" className="board-page">
      <div className="workspace-heading">
        <div>
          <h1>專案看板</h1>
          <span className="board-count" role="status">
            {matches.length} 個專案
          </span>
        </div>
        <div className="board-tools">
          <label>
            <Icon name="search" size={17} />
            <input
              type="search"
              value={search}
              onChange={(e) => setView({ ...view, search: e.target.value })}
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
      <div
        className="board-info board-filters"
        role="group"
        aria-label="篩選任務"
      >
        {Object.entries(boardFilters).map(([id, label]) => (
          <button
            key={id}
            data-filter={id}
            aria-pressed={filter === id}
            onClick={() =>
              setView({ ...view, filter: id === filter ? "all" : id })
            }
          >
            {label}
            <span>{counts[id]}</span>
          </button>
        ))}
      </div>
      {!matches.length && (
        <section className="panel board-empty">
          {filtered || search.trim() ? (
            <>
              <p>
                {filtered
                  ? "沒有符合「" + boardFilters[filter] + "」的工作。"
                  : "找不到符合的專案。"}
              </p>
              <button className="text-button" onClick={reset}>
                清除篩選
              </button>
            </>
          ) : (
            "新增專案後，這裡會依任務進度自動分組。"
          )}
        </section>
      )}
      <div className="board-columns">
        {matches.map(
          ({
            project,
            current,
            total,
            done,
            percent,
            active,
            planned,
            folded,
            pinned,
            ready,
          }) => {
            const hidden = folded && !filtered;
            return (
              <section
                className="board-column"
                key={project}
                aria-label={project}
                data-pinned={pinned}
                data-folded={hidden}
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
                    className="icon-button board-pin"
                    aria-label={project + " 釘選專案"}
                    aria-pressed={pinned}
                    title={pinned ? "取消釘選" : "釘選至最前方"}
                    onClick={() => change("boardPins", project)}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      fill={pinned ? "currentColor" : "none"}
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    >
                      <path d="M7 3h10l-1 8 3 3v1H5v-1l3-3-1-8ZM12 15v6" />
                    </svg>
                  </button>
                  <button
                    className="icon-button"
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
                    onClick={() => {
                      if (folded) change("boardFolded", project);
                      if (filtered) setView({ ...view, filter: "all" });
                      setModal({ type: "task", project });
                    }}
                  >
                    <Icon name="plus" size={17} />
                  </button>
                </header>
                <button
                  className="board-ratio board-fold"
                  aria-expanded={!hidden}
                  aria-label={project + (hidden ? " 展開任務" : " 收合任務")}
                  disabled={filtered}
                  title={filtered ? "篩選時自動展開" : "切換任務清單"}
                  onClick={() => change("boardFolded", project)}
                >
                  <span>
                    {done} / {total} 已完成
                  </span>
                  <b>{total ? percent + "%" : "—"}</b>
                  {!filtered && <Icon name="down" size={15} />}
                </button>
                <progress
                  max={total || 1}
                  value={done}
                  aria-label={project + " 任務完成度"}
                />
                {!hidden &&
                  (done && done === total ? (
                    <p className="board-empty">所有任務已完成</p>
                  ) : (
                    [
                      ["進行中", active],
                      ["計畫要做", planned],
                    ].map(([label, items]) => {
                      if (filtered && !items.length) return null;
                      const key = JSON.stringify([project, label, filter]);
                      return (
                        <Group
                          key={key}
                          {...{ label, items, current, today, setModal, ready }}
                          openStudio={visit}
                          expanded={expanded.includes(key)}
                          onExpand={() =>
                            setView({
                              ...view,
                              expanded: toggle(expanded, key),
                            })
                          }
                        />
                      );
                    })
                  ))}
              </section>
            );
          },
        )}
      </div>
    </main>
  );
}

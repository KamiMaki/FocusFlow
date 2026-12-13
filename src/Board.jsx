import React, { useMemo, useState } from "react";
import { columns, projectRows, updateStatus } from "./board.js";
import { Icon } from "./Icon.jsx";
import { todayKey } from "./logic.js";
import "./board.css";

function Card({
  row,
  link,
  onOpenProject,
  onConnect,
  move,
  startDrag,
  endDrag,
  today,
}) {
  const {
    project,
    current,
    total,
    done,
    nextDate,
    overdue,
    percent,
    manual,
    automatic,
    status,
    waiting,
    review,
  } = row;
  return (
    <article
      className={"board-card" + (current ? " has-current" : "")}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", project);
        startDrag(project);
      }}
      onDragEnd={endDrag}
    >
      <div className="board-title">
        <button
          title={"查看專案任務 · " + project}
          onClick={() => onOpenProject(project)}
        >
          <strong>{project}</strong>
          <Icon name="arrow" size={15} />
        </button>
        <span
          title="拖曳卡片更改本機狀態"
          className="board-grip"
          aria-hidden="true"
        />
      </div>
      {current && (
        <p className="board-active" title={current.title}>
          <Icon name="focus" size={14} />
          <span>目前 · {current.title}</span>
        </p>
      )}
      <div className="board-ratio">
        <span>
          {total ? done + " / " + total + " 項任務完成" : "尚未新增任務"}
        </span>
        <b>{total ? percent + "%" : "—"}</b>
      </div>
      <progress
        max={total || 1}
        value={done}
        aria-label={project + " 任務完成度"}
      />
      {(waiting > 0 || review > 0 || nextDate || manual) && (
        <div className="board-signals">
          {overdue > 0 ? (
            <span className="board-late" title={"最早目標日 " + nextDate}>
              逾期 {overdue}
            </span>
          ) : (
            nextDate && (
              <span>
                {today === nextDate ? "今天到期" : "目標 " + nextDate}
              </span>
            )
          )}
          {waiting > 0 && <span>等候 AI {waiting}</span>}
          {review > 0 && <span>待確認 {review}</span>}
          {manual && status !== automatic && (
            <span>自動判定為{columns[automatic]}</span>
          )}
        </div>
      )}
      <div className="board-footer">
        <select
          value={manual ? status : "auto"}
          aria-label={project + " 看板狀態"}
          title={"本機狀態，依任務判斷為" + columns[automatic]}
          onChange={(e) => move(project, e.target.value)}
        >
          <option value="auto">自動</option>
          {Object.entries(columns).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <button
          className="text-button"
          title={link?.id ? "查看 Azure DevOps 關聯" : "開卡或連結現有工作項目"}
          aria-label={project + " Azure DevOps"}
          onClick={() => onConnect(project)}
        >
          <Icon name={link?.id ? "code" : "plus"} size={14} />
          <span>
            {link?.id
              ? "#" + link.id + (link.state ? " · " + link.state : "")
              : "Azure 開卡"}
          </span>
        </button>
      </div>
    </article>
  );
}

export function Board({ data, send, now, setModal, onOpenProject, onConnect }) {
  const [search, setSearch] = useState("");
  const [dragging, startDrag] = useState(null);
  const [hover, setHover] = useState(null);
  const [announcement, announce] = useState("");
  const today = todayKey(new Date(now));
  const rows = useMemo(() => projectRows(data, now), [data, today]);
  const query = search.trim().toLowerCase();
  const matches = rows.filter(({ project }) =>
    project.toLowerCase().includes(query),
  );
  const overdue = matches.reduce((sum, row) => sum + row.overdue, 0);
  const waiting = matches.reduce((sum, row) => sum + row.waiting, 0);

  function move(project, status) {
    const patch = updateStatus(data, project, status);
    if (!patch) return;
    send({ type: "patch", patch });
    announce(
      project +
        (status === "auto" ? "已恢復自動判斷" : "移至" + columns[status]),
    );
  }
  function endDrag() {
    startDrag(null);
    setHover(null);
  }
  return (
    <main className="board-page" tabIndex={-1} id="main-content">
      <div className="workspace-heading">
        <div>
          <h1>專案看板</h1>
          <span className="board-count">
            {query ? matches.length + " / " : ""}
            {rows.length} 個專案
          </span>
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
          <Icon name="tasks" size={16} />
          {matches.reduce((sum, r) => sum + r.total - r.done, 0)} 項待辦
        </span>
        <span className={overdue ? "board-late" : ""}>
          <Icon name="bell" size={16} />
          {overdue} 項逾期
        </span>
        <span>
          <Icon name="history" size={16} />
          {waiting} 項等候 AI
        </span>
        <span className="board-caption">
          拖曳只會變更本機欄位，不會修改 Azure。
        </span>
      </div>
      <span className="board-announcement" role="status">
        {announcement}
      </span>
      {!matches.length && (
        <div className="board-welcome panel">
          <Icon name={query ? "search" : "tasks"} size={28} />
          <h2>{query ? "沒有符合的專案" : "建立第一個專案"}</h2>
          <p>
            {query
              ? "試試其他關鍵字。"
              : "新增專案後，任務進度會自動顯示在這裡。"}
          </p>
          <button
            className="secondary"
            onClick={() =>
              query ? setSearch("") : setModal({ type: "projects" })
            }
          >
            {query ? "清除搜尋" : "管理專案"}
          </button>
        </div>
      )}
      <div className="board-columns">
        {Object.entries(columns).map(([key, label]) => {
          const cards = matches.filter((row) => row.status === key);
          return (
            <section
              key={key}
              data-status={key}
              aria-label={label}
              className={"board-column" + (hover === key ? " drop-target" : "")}
              onDragOver={(e) => {
                if (dragging !== null) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  setHover(key);
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setHover(null);
              }}
              onDrop={(e) => {
                if (dragging === null) return;
                e.preventDefault();
                if (!cards.some((row) => row.project === dragging))
                  move(dragging, key);
                endDrag();
              }}
            >
              <h2>
                <i aria-hidden="true" />
                {label}
                <span>{cards.length}</span>
              </h2>
              {cards.length ? (
                cards.map((row) => (
                  <Card
                    key={row.project}
                    link={data.boardLinks?.[row.project]}
                    {...{
                      row,
                      move,
                      onOpenProject,
                      onConnect,
                      startDrag,
                      endDrag,
                      today,
                    }}
                  />
                ))
              ) : (
                <div className="board-empty">
                  {dragging ? "移到這裡" : "暫無專案"}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </main>
  );
}

import { Resume } from "./Desk.jsx";
import { LaterButton } from "./Later.jsx";
import { isDeferred } from "./later.js";
import { hasReview, repoFor } from "./reviewFlow.js";
import { isWaiting } from "./model.js";
import React, { useState } from "react";
import { orderedTasks } from "./ordering.js";
import { cycleLabel } from "./cycle.js";
import { todayKey } from "./logic.js";
import "./queue.css";
import { Icon } from "./Icon.jsx";
import { dueIdeas, dueTasks } from "./model.js";

export function Metadata({ item, today }) {
  return (
    <span className="meta">
      {item.cycle && <span>{cycleLabel(item.cycle)}</span>}
      {item.kind && item.kind !== "工作" && <span>{item.kind}</span>}
      {item.priority && item.priority !== "中" && (
        <span className="priority">{item.priority}優先</span>
      )}
      {item.tags?.map((tag) => (
        <span key={tag}>#{tag}</span>
      ))}
      {item.targetDate && (
        <span className={item.targetDate < today ? "past-target" : ""}>
          {item.targetDate === today
            ? "今天到期"
            : (item.targetDate < today ? "逾期 " : "目標 ") + item.targetDate}
        </span>
      )}
      {!item.dismissedAt && item.remindAt && (
        <span>
          <Icon name="bell" size={13} />{" "}
          {new Date(item.remindAt).toLocaleString("zh-TW", {
            month: "numeric",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          })}
        </span>
      )}
      {item.reminder === "break" && <span>休息時提醒</span>}
      {item.session && <span>↗ {item.session.title}</span>}
    </span>
  );
}

export function Queue({
  data,
  send,
  setModal,
  tab,
  setTab,
  now,
  quiet,
  openStudio,
  initialProject = "",
}) {
  const [query, search] = useState("");
  const [project, setProject] = useState(initialProject);
  const [inboxSort, setInboxSort] = useState("manual");
  const [pending, setPending] = useState(null);
  const [all, showAll] = useState(false);
  const [done, setDone] = useState(false);
  const ideas = tab === "ideas";
  const sort = ideas ? inboxSort : data.settings.taskSort || "smart";
  const records = ideas ? data.ideas : data.tasks;
  const due = quiet ? [] : ideas ? dueIdeas(data, now) : dueTasks(data, now);
  const activeProject = data.projects.includes(project) ? project : "";
  const ordered = done
    ? records
        .filter((t) => t.done)
        .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0))
    : ideas
      ? orderedTasks({ tasks: records, settings: { taskSort: sort } }, now)
      : orderedTasks(data, now);
  const today = todayKey(new Date(now));
  const upcoming =
    !ideas &&
    !all &&
    !done &&
    !query.trim() &&
    !activeProject &&
    sort !== "manual";
  const items = ordered.filter(
    (item) =>
      (ideas || !isDeferred(item, now)) &&
      (!upcoming ||
        (item.id !== data.currentId &&
          !isWaiting(item) &&
          !(
            hasReview(item) && repoFor(data, item) === item.reviewReady.repo
          ))) &&
      (!activeProject || (item.project || "未分類") === activeProject) &&
      query
        .toLowerCase()
        .trim()
        .split(/\s+/)
        .every((word) =>
          [
            item.title,
            item.text,
            item.note,
            item.project,
            item.kind,
            item.priority,
            item.targetDate,
            ...(item.tags || []).map((t) => "#" + t),
            ...(item.steps?.map((s) => s.text) || []),
          ]
            .join(" ")
            .toLowerCase()
            .includes(word),
        ),
  );
  const canMove = !done && !ideas && sort === "manual";
  const movable = canMove ? items.filter((t) => t.id !== data.currentId) : [];
  const add = () => {
    setDone(false);
    search("");
    setPending(null);
    setModal({ type: ideas ? "capture" : "task", project: activeProject });
  };
  const selectTask = (id) => {
    setPending(null);
    send({ type: "select", id });
  };
  return (
    <aside className="panel queue">
      <div className="queue-tabs">
        {[
          ["tasks", "任務", data.tasks],
          ["ideas", "收件匣", data.ideas],
        ].map(([id, label, list]) => (
          <button
            key={id}
            aria-pressed={tab === id}
            onClick={() => {
              setPending(null);
              setTab(id);
              setDone(false);
              search("");
              setProject("");
            }}
          >
            <Icon name={id} size={18} />
            {label}{" "}
            <span className="count">{list.filter((i) => !i.done).length}</span>
          </button>
        ))}
        <button
          className="icon-button queue-add"
          aria-label={ideas ? "新增想法" : "新增任務"}
          onClick={add}
        >
          <Icon name="plus" size={16} />
          新增
        </button>
      </div>
      <div className="queue-options">
        <button
          className="text-button"
          aria-pressed={!done && !all}
          onClick={() => {
            showAll(false);
            setDone(false);
            setPending(null);
          }}
        >
          {ideas ? "待整理" : "接下來"}
        </button>
        {!ideas && (
          <button
            className="text-button"
            aria-pressed={!done && all}
            onClick={() => {
              showAll(true);
              setDone(false);
              setPending(null);
            }}
          >
            全部待辦
          </button>
        )}
        <button
          className="text-button"
          aria-pressed={done}
          onClick={() => {
            setDone(true);
            setPending(null);
          }}
        >
          {ideas ? "已處理" : "已完成"} {records.filter((i) => i.done).length}
        </button>
        <button
          className="text-button queue-manage"
          onClick={() => setModal({ type: "projects" })}
        >
          專案與類別
        </button>
      </div>
      <div className="queue-filters">
        <select
          aria-label="專案篩選"
          value={activeProject}
          onChange={(e) => {
            setProject(e.target.value);
            setPending(null);
          }}
        >
          <option value="">所有專案</option>
          {data.projects.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        {!done && (
          <select
            aria-label="排序"
            value={sort}
            onChange={(e) => {
              setPending(null);
              if (ideas) setInboxSort(e.target.value);
              else
                send({ type: "settings", patch: { taskSort: e.target.value } });
            }}
          >
            <option value="smart">智慧排序</option>
            <option value="date">日期優先</option>
            <option value="priority">優先度</option>
            <option value="manual">{ideas ? "最新收件" : "手動排序"}</option>
          </select>
        )}
        <input
          type="search"
          aria-label="搜尋清單"
          placeholder="搜尋文字、#標籤"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            setPending(null);
          }}
        />
      </div>
      {!done && sort === "smart" && ordered.length > 1 && (
        <p className="queue-hint">逾期 → 今天 → 其餘依優先度與日期</p>
      )}
      {canMove && (
        <p className="queue-hint">目前任務固定在最上方，其餘用箭頭調整順序。</p>
      )}
      <div className="queue-list">
        {!items.length && (
          <div className="inbox-empty">
            <Icon name={tab} size={32} />
            <p>
              {query || activeProject
                ? "沒有符合的項目"
                : done
                  ? "還沒有完成的紀錄"
                  : ideas
                    ? "把想到的事先放在這裡"
                    : ordered.length
                      ? "接下來沒有其他任務"
                      : "目前沒有待辦任務"}
            </p>
            {query || activeProject ? (
              <button
                className="text-button"
                onClick={() => {
                  search("");
                  setProject("");
                }}
              >
                清除篩選
              </button>
            ) : (
              !done && (
                <button className="text-button" onClick={add}>
                  {ideas
                    ? "記下想法"
                    : ordered.length
                      ? "新增待辦"
                      : "加入第一件任務"}
                </button>
              )
            )}
          </div>
        )}
        {items.map((item) => {
          const { id } = item;
          const active = !ideas && data.currentId === id;
          const pos = movable.indexOf(item);
          const confirmSwitch =
            !ideas && !done && !active && data.timer.running;
          const edit = () =>
            setModal({ type: ideas ? "schedule" : "editTask", id });
          return (
            <article key={id} className={"entry" + (active ? " active" : "")}>
              <div className="entry-line">
                <button
                  className="task-select"
                  title={
                    done
                      ? "查看紀錄"
                      : ideas || active
                        ? "編輯"
                        : "切換到這項任務"
                  }
                  aria-pressed={active}
                  onClick={() =>
                    done
                      ? setModal({ type: "record", item })
                      : ideas || active
                        ? edit()
                        : confirmSwitch
                          ? setPending(id)
                          : selectTask(id)
                  }
                >
                  <span className="entry-icon">
                    <Icon
                      name={
                        done
                          ? "check"
                          : ideas
                            ? "note"
                            : active
                              ? "play"
                              : "circle"
                      }
                      size={17}
                    />
                  </span>
                  <span className="task-copy">
                    <strong>
                      {active && (
                        <span className="queue-current">
                          {data.timer.running && data.timer.phase === "focus"
                            ? "專注中"
                            : "目前"}
                        </span>
                      )}
                      {item.title || item.text}
                    </strong>
                    {ideas && item.project && item.project !== "未分類" && (
                      <span>{item.project}</span>
                    )}
                    {!ideas && (
                      <span>
                        {item.project} · {item.estimateMin} 分鐘
                        {item.steps?.length > 0 &&
                          " · " +
                            item.steps.filter((s) => s.done).length +
                            "/" +
                            item.steps.length +
                            " 步"}
                      </span>
                    )}
                    <Metadata
                      item={item}
                      today={done || quiet ? undefined : today}
                    />
                  </span>
                </button>
                {!ideas && !done && (
                  <LaterButton {...{ item, data, send, now }} />
                )}
                {!ideas && openStudio && (
                  <button
                    className="icon-button"
                    title="思考與驗收"
                    aria-label={"工作區 " + item.title}
                    onClick={() => openStudio(item, done ? "review" : "plan")}
                  >
                    <Icon name="code" size={16} />
                  </button>
                )}
                {!done && !active && (
                  <button
                    className="icon-button"
                    aria-label={"編輯 " + (item.title || item.text)}
                    onClick={edit}
                  >
                    <Icon name="edit" size={16} />
                  </button>
                )}
                {canMove &&
                  !active &&
                  [-1, 1].map((direction) => {
                    const target = movable[pos + direction];
                    return (
                      <button
                        key={direction}
                        className="icon-button"
                        disabled={!target}
                        aria-label={
                          (direction < 0 ? "提前 " : "延後 ") + item.title
                        }
                        onClick={() =>
                          send({ type: "moveTask", id, otherId: target.id })
                        }
                      >
                        <Icon name={direction < 0 ? "up" : "down"} size={16} />
                      </button>
                    );
                  })}
              </div>
              {confirmSwitch && pending === id && (
                <div className="queue-confirm">
                  {data.timer.phase === "focus" && (
                    <Resume
                      task={data.tasks.find((t) => t.id === data.currentId)}
                      send={send}
                      always
                    />
                  )}
                  <p>
                    {data.timer.phase === "break"
                      ? "切換會結束休息。"
                      : "切換會結算目前工時並暫停計時。"}
                  </p>
                  <button
                    className="secondary"
                    onClick={() => setPending(null)}
                  >
                    {data.timer.phase === "break" ? "繼續休息" : "繼續目前任務"}
                  </button>
                  <button className="primary" onClick={() => selectTask(id)}>
                    確認切換
                  </button>
                </div>
              )}
              {done ? (
                <div className="idea-actions">
                  <button
                    className="text-button"
                    onClick={() =>
                      send({ type: ideas ? "ideaDone" : "reopen", id })
                    }
                  >
                    恢復
                  </button>
                  {ideas && (
                    <button
                      className="text-button"
                      onClick={() => setModal({ type: "deleteIdea", id })}
                    >
                      刪除
                    </button>
                  )}
                </div>
              ) : (
                ideas && (
                  <div className="idea-actions">
                    <button
                      className="text-button ai-link"
                      onClick={() => setModal({ type: "planner", ideaId: id })}
                    >
                      <Icon name="spark" size={15} />
                      拆解計畫
                    </button>
                    <button
                      className="text-button"
                      onClick={() => {
                        send({ type: "promote", id });
                        setTab("tasks");
                        search("");
                        setProject("");
                      }}
                    >
                      轉為任務
                    </button>
                    <button
                      className="text-button"
                      onClick={() => send({ type: "ideaDone", id })}
                    >
                      已處理
                    </button>
                    <button
                      className="text-button"
                      onClick={() =>
                        setModal({ type: "prompt", text: item.text })
                      }
                    >
                      複製提示詞
                    </button>
                  </div>
                )
              )}
              {due.some((d) => d.id === item.id) && (
                <div className="idea-actions">
                  <Icon name="bell" size={16} />
                  提醒時間到了
                  <button
                    className="text-button"
                    onClick={() =>
                      send({ type: ideas ? "ideaSnooze" : "taskSnooze", id })
                    }
                  >
                    10 分後
                  </button>
                  <button
                    className="text-button"
                    onClick={() =>
                      send({ type: ideas ? "ideaDismiss" : "taskDismiss", id })
                    }
                  >
                    關閉提醒
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </aside>
  );
}

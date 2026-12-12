import React, { useState } from "react";
import { Icon } from "./Icon.jsx";
import { dueIdeas, dueTasks } from "./model.js";

export function Metadata({ item }) {
  return (
    <span className="meta">
      {item.kind && item.kind !== "工作" && <span>{item.kind}</span>}
      {item.priority && item.priority !== "中" && (
        <span className="priority">{item.priority}優先</span>
      )}
      {item.tags?.map((tag) => (
        <span key={tag}>#{tag}</span>
      ))}
      {item.targetDate && <span>目標 {item.targetDate}</span>}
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

export function Queue({ data, send, setModal, tab, setTab, now, quiet }) {
  const [query, search] = useState("");
  const [project, setProject] = useState("");
  const [sort, setSort] = useState("");
  const [done, setDone] = useState(false);
  const ideas = tab === "ideas";
  const records = ideas ? data.ideas : data.tasks;
  const due = quiet ? [] : ideas ? dueIdeas(data, now) : dueTasks(data, now);
  const activeProject = data.projects.includes(project) ? project : "";
  const items = records.filter(
    (item) =>
      !!item.done === done &&
      (ideas || !activeProject || item.project === activeProject) &&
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
  if (sort === "date")
    items.sort((a, b) =>
      (a.targetDate || "9999").localeCompare(b.targetDate || "9999"),
    );
  if (sort === "priority")
    items.sort(
      (a, b) => "高中低".indexOf(a.priority) - "高中低".indexOf(b.priority),
    );
  const add = () => setModal({ type: ideas ? "capture" : "task" });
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
          className="icon-button"
          aria-label={ideas ? "新增想法" : "新增任務"}
          onClick={add}
        >
          <Icon name="plus" />
        </button>
      </div>
      <div className="filters">
        <input
          type="search"
          aria-label="搜尋清單"
          placeholder="搜尋標題、#標籤、類別…"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="排序"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="">預設順序</option>
          <option value="date">目標日期</option>
          <option value="priority">優先度</option>
        </select>
      </div>
      <div className="queue-options">
        <button
          className="text-button"
          aria-pressed={!done}
          onClick={() => setDone(false)}
        >
          {ideas ? "待整理" : "待辦"}
        </button>
        <button
          className="text-button"
          aria-pressed={done}
          onClick={() => setDone(true)}
        >
          {ideas ? "已處理" : "已完成"} {records.filter((i) => i.done).length}
        </button>
        {!ideas && (
          <select
            aria-label="專案篩選"
            value={activeProject}
            onChange={(e) => setProject(e.target.value)}
          >
            <option value="">所有專案</option>
            {data.projects.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        )}
      </div>
      <div className="queue-list">
        {!items.length && (
          <div className="inbox-empty">
            <Icon name={tab} size={32} />
            <p>
              {query || (!ideas && activeProject)
                ? "沒有符合的項目"
                : done
                  ? "還沒有完成的紀錄"
                  : ideas
                    ? "把想到的事先放在這裡"
                    : "目前沒有待辦任務"}
            </p>
          </div>
        )}
        {items.map((item) => {
          const { id } = item;
          const active = !ideas && data.currentId === id;
          const edit = () =>
            setModal({ type: ideas ? "schedule" : "editTask", id });
          return (
            <article key={id} className={"entry" + (active ? " active" : "")}>
              <div className="entry-line">
                <button
                  className="task-select"
                  aria-pressed={active}
                  onClick={() =>
                    done
                      ? setModal({ type: "record", item })
                      : ideas
                        ? edit()
                        : send({ type: "select", id })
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
                    <strong>{item.title || item.text}</strong>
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
                    <Metadata item={item} />
                  </span>
                </button>
                {!done && (
                  <button
                    className="icon-button"
                    aria-label={"編輯 " + (item.title || item.text)}
                    onClick={edit}
                  >
                    <Icon name="edit" size={16} />
                  </button>
                )}
                {!done && !ideas && !sort && (
                  <button
                    className="icon-button"
                    disabled={data.tasks.indexOf(item) === 0}
                    aria-label={"提前 " + item.title}
                    onClick={() =>
                      send({ type: "moveTask", id, direction: -1 })
                    }
                  >
                    <Icon name="up" size={16} />
                  </button>
                )}
              </div>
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
              {due.includes(item) && (
                <div className="idea-actions">
                  <Icon name="bell" size={16} />
                  已到期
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
      <button className="add-task" onClick={add}>
        <Icon name="plus" size={17} />
        {ideas ? "記下想法" : "加入任務"}
      </button>
      {!ideas && (
        <button
          className="manage-projects text-button"
          onClick={() => setModal({ type: "projects" })}
        >
          管理專案
        </button>
      )}
    </aside>
  );
}

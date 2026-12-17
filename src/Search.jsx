import React, { useMemo, useState, useEffect, useRef } from "react";
import { displayTitle, findDocuments } from "./library.js";
import { orderedTasks } from "./ordering.js";
import { isWaiting } from "./model.js";
import { Icon } from "./Icon.jsx";

export function Search({
  data,
  navigate,
  send,
  setModal,
  openStudio,
  onClose,
  notice,
  showProject,
}) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [pending, setPending] = useState(null);
  const list = useRef(null);
  const input = useRef(null);
  const commanding = query.trimStart().startsWith(">");
  const items = useMemo(() => {
    if (commanding) {
      const terms = query
        .trimStart()
        .slice(1)
        .trim()
        .toLowerCase()
        .split(/\s+/);
      const task = data.tasks.find((t) => t.id === data.currentId && !t.done);
      const commands = [
        ["新增任務", "task", "plus"],
        ["快速記下", "capture", "ideas"],
        ["安排今天", "capacity", "tasks"],
        ...(data.timer.running && data.timer.phase === "focus"
          ? [["暫停專注", "pause", "pause"]]
          : !data.timer.running &&
              task &&
              !isWaiting(task) &&
              task.cycle?.entries?.at(-1)?.stage !== "ready" &&
              data.timer.phase === "focus"
            ? [["開始專注", "start", "play"]]
            : []),
        ["今日專注", "today", "focus"],
        ["專案看板", "board", "board"],
        ["開發台", "operations", "code"],
        ["文件庫", "library", "note"],
        ["經驗庫", "experience", "spark"],
        ["工作報表", "reports", "reports"],
        ["收工整理", "closing", "moon"],
        ["偏好設定", "settings", "settings"],
        ["使用教學", "guide", "help"],
      ].map(([title, id, icon]) => ({
        type: "指令",
        title,
        item: { id },
        icon,
      }));
      const snippets = data.documents
        .filter((d) => d.favorite && !d.archived && d.body.trim())
        .map((item) => ({
          type: "片段",
          title: "複製 " + displayTitle(item),
          item,
          icon: "note",
        }));
      const projects = data.projects.map((project) => ({
        type: "專案",
        title: "切換專案 " + project,
        item: { id: project },
        icon: "board",
      }));
      return [...commands, ...snippets, ...projects].filter((row) =>
        terms.every((t) =>
          [row.title, row.item.project, ...(row.item.tags || [])]
            .join(" ")
            .toLowerCase()
            .includes(t),
        ),
      );
    }
    const terms = query.trim().toLowerCase().split(/\s+/);
    const matches = (t) => {
      const text = [
        t.title,
        t.text,
        t.project,
        t.kind,
        t.note,
        t.targetDate,
        ...(t.tags || []).map((tag) => "#" + tag),
        ...(t.steps || []).map((s) => s.text),
      ]
        .join(" ")
        .toLowerCase();
      return terms.every((term) => text.includes(term));
    };
    const tasks = orderedTasks(data)
      .filter(matches)
      .map((item) => ({
        item,
        type: "任務",
        title: item.title,
        icon: "tasks",
      }));
    const ideas = data.ideas
      .filter((i) => !i.done && matches(i))
      .map((item) => ({ item, type: "想法", title: item.text, icon: "ideas" }));
    const documents = findDocuments(data.documents, { query }).map((item) => ({
      item,
      type: "文件",
      title: displayTitle(item),
      icon: "note",
    }));
    const history = [];
    if (query.trim())
      for (const item of data.tasks) {
        const collect = (entry, view, type, body) => {
          const text = body.toLowerCase();
          const position = terms.reduce(
            (pos, term) => (pos < 0 ? text.indexOf(term) : pos),
            -1,
          );
          if (
            position < 0 ||
            !terms.every(
              (term) =>
                text.includes(term) ||
                [item.title, item.project]
                  .join(" ")
                  .toLowerCase()
                  .includes(term),
            )
          )
            return;
          const start = Math.max(0, position - 10);
          history.push({
            item,
            type,
            icon: "note",
            match: { view, id: entry.id },
            title: item.title,
            excerpt: (start ? "…" : "") + body.slice(start, start + 78),
            at: entry.at,
          });
        };
        for (const t of item.thoughts || [])
          collect(t, "ask", "討論", [t.question, t.answer].join(" · "));
        for (const [i, v] of (item.planVersions || []).entries())
          collect(v, "plan", "計畫 v" + (i + 1), v.text || "");
      }
    history.sort((a, b) => b.at - a.at);
    return query.trim()
      ? [...tasks, ...history, ...documents, ...ideas]
      : [...tasks.slice(0, 4), ...documents.slice(0, 4), ...ideas.slice(0, 4)];
  }, [data, query]);
  useEffect(() => {
    list.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index]);
  function selectTask(id) {
    send({ type: "select", id });
    navigate("today");
    onClose();
  }
  function open(row) {
    if (!row) return;
    const { item, type } = row;
    if (type === "片段") {
      navigator.clipboard?.writeText(item.body).then(
        () => notice("已複製片段"),
        () => {
          navigate("library", "", item.id);
          notice("無法自動複製，請在文件中手動複製。");
        },
      );
      if (!navigator.clipboard) {
        navigate("library", "", item.id);
        notice("請在文件中手動複製。");
      }
      onClose();
      return;
    }
    if (type === "專案") {
      onClose();
      showProject(item.id);
      return;
    }
    if (type === "指令") {
      if (
        [
          "task",
          "capture",
          "capacity",
          "settings",
          "guide",
          "closing",
        ].includes(item.id)
      )
        return setModal({ type: item.id });
      onClose();
      if (item.id === "start" || item.id === "pause") {
        send({ type: item.id, reason: "手動暫停" });
        return;
      }
      if (item.id === "today") showProject("");
      else navigate(item.id);
      return;
    }
    if (row.match) {
      onClose();
      openStudio(item, "plan", row.match);
      return;
    }
    if (type === "想法") return setModal({ type: "schedule", id: item.id });
    if (type === "文件") {
      navigate("library", "", item.id);
      onClose();
    } else if (data.timer.running && data.currentId !== item.id)
      setPending(item);
    else selectTask(item.id);
  }
  if (pending)
    return (
      <>
        <p className="record">
          切換至「{pending.title}」會
          {data.timer.phase === "break" ? "結束休息" : "結算目前工時並暫停計時"}
          。
        </p>
        <div className="dialog-actions">
          <button className="secondary" onClick={() => setPending(null)}>
            返回搜尋
          </button>
          <button className="primary" onClick={() => selectTask(pending.id)}>
            確認切換
          </button>
        </div>
      </>
    );
  return (
    <>
      <input
        ref={input}
        autoFocus
        type="search"
        aria-label="工作區搜尋"
        placeholder="搜尋任務、想法或文件"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setIndex(0);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter") {
            e.preventDefault();
            open(items[index]);
          }
          if (items.length && ["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            setIndex(
              (index + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
                items.length,
            );
          }
        }}
      />
      <p className="help">
        <button
          type="button"
          className="text-button"
          onClick={() => {
            setIndex(0);
            setQuery(commanding ? "" : ">");
            input.current.focus();
          }}
        >
          {commanding ? "返回搜尋" : "切換指令"}
        </button>
        {commanding
          ? "輸入指令或「複製」找收藏片段。"
          : "輸入 > 執行指令，也能查找歷次討論與計畫。"}{" "}
        ↑ ↓ 選擇，Enter 開啟。
      </p>
      <div className="search-results" ref={list}>
        {items.map((row, i) => (
          <button
            className={i === index ? "highlight" : ""}
            key={JSON.stringify([row.type, row.item.id, row.match?.id])}
            onClick={() => open(row)}
          >
            <Icon name={row.icon} size={17} />
            <span>{row.type}</span>
            <strong>
              {row.title}
              {row.excerpt && (
                <span className="match-excerpt">{row.excerpt}</span>
              )}
            </strong>
            <small>{row.item.project || (commanding ? "↵" : "未分類")}</small>
          </button>
        ))}
        {!items.length && (
          <p className="empty-copy">
            {commanding
              ? "沒有符合的指令，請試「新增」或「切換」。"
              : "沒有符合的項目，試試專案名稱或 #標籤。"}
          </p>
        )}
      </div>
    </>
  );
}

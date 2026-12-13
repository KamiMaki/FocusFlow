import React, { useMemo, useState, useEffect, useRef } from "react";
import { displayTitle, findDocuments } from "./library.js";
import { orderedTasks } from "./ordering.js";
import { Icon } from "./Icon.jsx";

export function Search({ data, navigate, send, setModal, onClose }) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [pending, setPending] = useState(null);
  const list = useRef(null);
  const items = useMemo(() => {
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
    return query.trim()
      ? [...tasks, ...documents, ...ideas]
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
        搜尋待辦、待整理想法和未封存文件。用 ↑ ↓ 選擇，Enter 開啟。
      </p>
      <div className="search-results" ref={list}>
        {items.map((row, i) => (
          <button
            className={i === index ? "highlight" : ""}
            key={row.type + row.item.id}
            onClick={() => open(row)}
          >
            <Icon name={row.icon} size={17} />
            <span>{row.type}</span>
            <strong>{row.title}</strong>
            <small>{row.item.project || "未分類"}</small>
          </button>
        ))}
        {!items.length && (
          <p className="empty-copy">沒有符合的項目，試試專案名稱或 #標籤。</p>
        )}
      </div>
    </>
  );
}

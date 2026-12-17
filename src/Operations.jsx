import React, { useEffect, useState } from "react";
import { request } from "./Assistant.jsx";
import { operations } from "./operations.js";
import { duration } from "./Cycle.jsx";
import { sessionURL } from "./projectSessions.js";
import "./operations.css";

export function Operations({ data, send, now, openStudio, setModal }) {
  const [sync, setSync] = useState({}),
    [retry, refresh] = useState(0),
    [only, toggle] = useState(false);
  const auto = !!data.settings.syncSessions;
  useEffect(() => {
    if (!auto && !retry) return;
    let active = true,
      busy = false;
    async function read() {
      if (document.hidden || busy) return;
      busy = true;
      setSync((s) => ({ ...s, loading: true }));
      try {
        const result = await request("session-states");
        if (active)
          setSync({ ...result, at: new Date().toLocaleTimeString("zh-TW") });
      } catch {
        if (active)
          setSync({
            error: "無法同步，請檢查 OpenChamber 版本、登入及本機 5678 埠。",
          });
      } finally {
        busy = false;
      }
    }
    read();
    if (!auto)
      return () => {
        active = false;
      };
    const timer = setInterval(read, 30000);
    document.addEventListener("visibilitychange", read);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, [auto, retry]);
  const groups = operations(data, now, sync.statuses);
  const count = groups.flatMap((g) => g.rows).filter((r) => r.attention).length;
  return (
    <main id="main-content" className="ops" aria-label="開發台">
      <header>
        <h1>開發台</h1>
        <button
          className={only ? "primary" : "secondary"}
          aria-pressed={only}
          onClick={() => toggle(!only)}
        >
          需要我處理 · {count}
        </button>
        <label>
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => {
              refresh(0);
              setSync({});
              send({
                type: "settings",
                patch: { syncSessions: e.target.checked },
              });
            }}
          />
          每 30 秒同步
        </label>
        <button
          className="secondary"
          disabled={sync.loading}
          onClick={() => refresh((i) => i + 1)}
        >
          更新狀態
        </button>
      </header>
      <p className="help" role="status">
        {sync.loading
          ? "同步中…"
          : sync.error ||
            (sync.at
              ? "OpenChamber · " +
                sync.at +
                (sync.complete ? "" : " · 部分狀態未確認")
              : "按更新狀態讀取本機 OpenChamber。")}{" "}
        工作階段閒置時，請以驗收報告確認成果。
      </p>
      {(!groups.length || (only && !count)) && (
        <p className="panel empty-copy">
          {only
            ? "目前沒有需要介入的事項。"
            : "在任務啟動開發流程，或從專案看板連結工作階段。"}
        </p>
      )}
      {groups.map((g) => {
        const rows = g.rows.filter((r) => !only || r.attention);
        return (
          rows.length > 0 && (
            <section key={g.project} className="panel">
              <header>
                <h2>{g.project}</h2>
                <span className="count">{rows.length}</span>
                <button
                  className="text-button"
                  onClick={() =>
                    setModal({ type: "sessions", project: g.project })
                  }
                >
                  專案連線 ↗
                </button>
              </header>
              {rows.map(
                ({ task, label, state, at, until, attention, build, page }) => (
                  <article key={task.id}>
                    <strong>{task.title}</strong>
                    <span data-attention={!!attention}>
                      {label}
                      {build && " · " + build}
                    </span>
                    <small>
                      {until
                        ? until <= now
                          ? "已到追蹤時間"
                          : "追蹤 " + new Date(until).toLocaleString("zh-TW")
                        : at != null
                          ? "已過 " + duration(Math.max(0, now - at) / 1000)
                          : "今日投入 " +
                            Math.round(task.totalSec / 60) +
                            " 分"}
                    </small>
                    {task.session?.id ? (
                      <a
                        title={task.session.title}
                        target="_blank"
                        rel="noreferrer"
                        href={sessionURL(task.session.id)}
                      >
                        OpenChamber · {state} ↗
                      </a>
                    ) : (
                      <small>未連結工作階段</small>
                    )}
                    <button
                      className="text-button"
                      onClick={() => openStudio(task, page)}
                    >
                      {
                        {
                          review: "查看驗收",
                          plan: "查看計畫",
                          work: "查看交接",
                        }[page]
                      }{" "}
                      <span aria-hidden="true">→</span>
                    </button>
                  </article>
                ),
              )}
            </section>
          )
        );
      })}
    </main>
  );
}

import React, { useEffect, useRef } from "react";
import { defaults, generateDue } from "./insights.js";
import { request } from "./Assistant.jsx";
import "./insights.css";

export function Insights({ data, send, now, visible }) {
  const settings = data?.settings;
  const schedule = settings?.autoInsights;
  const current = { ...defaults, ...schedule };
  const sendRef = useRef(send);
  sendRef.current = send;
  // Catch up one missing report per interval while the app remains open.
  const interval = Math.floor(now / 10000);
  useEffect(() => {
    if (schedule?.enabled)
      void generateDue(sendRef.current, Date.now(), request);
  }, [interval, schedule]);
  if (!visible || !settings) return null;
  const change = (patch) =>
    send({
      type: "settings",
      patch: { autoInsights: { ...current, ...patch } },
    });
  const last = data.documents.find((d) => d.insightKey);
  const model = settings.model?.trim();
  const missingProject =
    current.project && !data.projects.includes(current.project);
  return (
    <details className="insight-panel">
      <summary>
        自動報表{" "}
        <span>
          {!current.enabled
            ? "未啟用"
            : missingProject
              ? "已暫停，請重新選擇專案"
              : "已啟用"}
        </span>
      </summary>
      <p>
        開著 FocusFlow
        就會按本機時間將草稿存進文件庫。錯過時會在下次開啟依現有紀錄補產。
      </p>
      <label>
        <input
          type="checkbox"
          checked={current.enabled}
          onChange={(e) =>
            change({ enabled: e.target.checked, startedAt: Date.now() })
          }
        />
        啟用工作日自動報表
      </label>
      <div className="insight-options">
        <label>
          週一至週五日報
          <input
            type="time"
            value={current.dayTime}
            onChange={(e) => {
              if (e.target.value) change({ dayTime: e.target.value });
            }}
          />
        </label>
        <label>
          週五週報
          <input
            type="time"
            value={current.weekTime}
            onChange={(e) => {
              if (e.target.value) change({ weekTime: e.target.value });
            }}
          />
        </label>
        <label>
          報表範圍
          <select
            value={current.project}
            onChange={(e) => change({ project: e.target.value })}
          >
            <option value="">全部專案</option>
            {current.project && !data.projects.includes(current.project) && (
              <option value={current.project}>請重新選擇專案</option>
            )}
            {data.projects.map((project) => (
              <option key={project} value={project}>
                {project}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        <input
          type="checkbox"
          disabled={!model}
          checked={!!(current.analysis && model && current.model === model)}
          onChange={(e) => change({ analysis: e.target.checked, model })}
        />
        附上 OpenCode 改善建議
      </label>
      <p>
        {model
          ? "只送出彙總數字給 " + model + "。更換模型後請重新勾選。"
          : "請先在偏好設定選擇模型。"}{" "}
        未啟用分析時只在本機整理資料。每期一份，改變範圍只影響之後的草稿。
      </p>
      {last && (
        <p role="status">
          {last.title} · {last.insightStatus} · 到文件庫搜尋 #草稿
        </p>
      )}
    </details>
  );
}

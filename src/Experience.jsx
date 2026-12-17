import React, { useState, useMemo } from "react";
import { evidence, calibration, findEvidence } from "./experience.js";
import "./experience.css";

export function Experience({ data, openStudio }) {
  const [project, choose] = useState("");
  const [query, search] = useState("");
  const all = useMemo(() => evidence(data), [data.tasks, data.history]);
  const projects = [...new Set(all.map((r) => r.project).filter(Boolean))];
  const rows = findEvidence(all, project, query);
  const { ratio, count, returned } = calibration(rows);
  return (
    <main id="main-content" className="xp" tabIndex={-1}>
      <div className="xp-head">
        <h1>開發經驗庫</h1>
        <select
          aria-label="經驗專案"
          value={project}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">全部專案</option>
          {projects.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <input
          type="search"
          aria-label="搜尋經驗"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="搜尋標題、#標籤、計畫或退回原因"
        />
      </div>
      <div className="panel xp-summary">
        <div>
          <small>符合條件的案例</small>
          <strong>{rows.length} 件</strong>
        </div>
        <div>
          <small>曾退回修正</small>
          <strong>{returned} 件</strong>
        </div>
        <div>
          <small>實際投入 ÷ 確認估時 · 中位數</small>
          <strong>
            {ratio === null ? "累積中" : ratio.toFixed(2) + " 倍"}
          </strong>
        </div>
        <p>
          {ratio === null
            ? "可對照的計畫有 " + count + " 份。滿 3 份後才會校正估時。"
            : "依 " +
              count +
              " 份已確認的計畫推算，原估 60 分鐘的工作可先預留約 " +
              Math.max(1, Math.round(60 * ratio)) +
              " 分鐘。"}
          <br />
          只採用有填估時的確認版本。規劃教練會再比對類別、專案與共同主題。
        </p>
      </div>
      <div className="xp-list">
        {!rows.length && (
          <p className="panel empty-copy">
            {all.length
              ? "找不到案例，試試其他專案或關鍵字。"
              : "完成驗收或交付後，將有專注工時的任務標為完成，就會在這裡看到紀錄。"}
          </p>
        )}
        {rows.map((r) => {
          const current = data.tasks.find((t) => t.id === r.id);
          return (
            <details className="panel" key={r.id}>
              <summary>
                <span>
                  <small>
                    {r.project}　·　{new Date(r.at).toLocaleDateString("zh-TW")}
                  </small>
                  <strong>{r.title}</strong>
                </span>
                <span>估時 {r.estimated ? r.estimated + " 分" : "未填"}</span>
                <span>實際 {r.minutes} 分</span>
                <span>
                  含審查 {r.reviewMin === null ? "未知" : r.reviewMin + " 分"}
                </span>
                <span>退回 {r.returns.length} 次</span>
              </summary>
              <div className="xp-body">
                {r.tags.length > 0 && <small>#{r.tags.join("　#")}</small>}
                {r.plan && (
                  <>
                    <b>確認計畫</b>
                    <p>{r.plan}</p>
                  </>
                )}
                {r.returns.length > 0 && (
                  <>
                    <b>退回原因</b>
                    {r.returns.map((v, i) => (
                      <p key={i}>{v}</p>
                    ))}
                  </>
                )}
                {r.summary && r.summary !== r.lesson && (
                  <>
                    <b>成果</b>
                    <p>{r.summary}</p>
                  </>
                )}
                {r.lesson && (
                  <>
                    <b>接續參考</b>
                    <p>{r.lesson}</p>
                  </>
                )}
                <small>
                  任務 {r.id} · 跨日合計人工專注 {r.seconds} 秒，等待 AI 另計。
                </small>
                {current && (
                  <button
                    className="text-button"
                    onClick={() => openStudio(current, "review")}
                  >
                    查看原任務驗收
                  </button>
                )}
              </div>
            </details>
          );
        })}
      </div>
    </main>
  );
}

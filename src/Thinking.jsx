import React, { useMemo, useState, useRef } from "react";
import { request } from "./Assistant.jsx";
import {
  discuss,
  experience,
  inFlight,
  makePrompt,
  saveVersion,
  splitCycles,
  splitPreview,
} from "./thinking.js";
import "./thinking.css";
import { coach } from "./coach.js";

export function Thinking(props) {
  return <Workspace key={props.task.id} {...props} />;
}

function Workspace({ match, task, data, send, now = Date.now() }) {
  const memory = useMemo(() => experience(data, task), [data, task]);
  const [share, choose] = useState(false);
  const [excerpt, setExcerpt] = useState(null);
  const [view, setView] = useState(match?.view || "ask");
  const found = useRef(null);
  React.useLayoutEffect(() => {
    if (!found.current) return;
    const target = found.current;
    const details =
      target.closest("details") || target.querySelector("details");
    if (details) details.open = true;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center" });
  }, [match]);
  const anchor = (view, id) =>
    match?.view === view && match.id === id ? { ref: found, tabIndex: -1 } : {};
  const [preview, setPreview] = useState("");
  const textarea = useRef(null);
  const model = data.settings.model?.trim();
  const thoughts = task.thoughts || [];
  const versions = task.planVersions || [];
  const active = versions.find((v) => v.id === task.confirmedPlanId);
  const question = task.questionDraft || "";
  const splitText = task.splitDraft || "";
  const split = splitPreview(data, task, splitText);
  const draft = task.planDraft ?? active?.text ?? "";
  const estimate = task.estimateDraft ?? "";
  const [includeStats, setIncludeStats] = useState(false);
  const advice =
    view === "plan" ? coach(task, memory, draft, estimate, includeStats) : null;
  const latest = thoughts.at(-1);
  const waiting = inFlight(latest?.id);
  const patch = (patch) => send({ type: "updateTask", id: task.id, patch });
  const context =
    share && memory.cases.length
      ? {
          total: memory.cases.length,
          median: memory.median,
          p80: memory.p80,
          cases: memory.cases.slice(0, 3).map((c) => ({
            title: c.title,
            minutes: c.minutes,
            lesson: c.lesson.slice(0, 500),
          })),
        }
      : undefined;
  const canAsk = model && !waiting && question.trim();
  function ask() {
    if (canAsk) {
      discuss(send, request, task.id, question, context);
      choose(false);
    }
  }
  function suggest(text) {
    patch({
      questionDraft: [question.trim(), text].filter(Boolean).join("\n"),
    });
    textarea.current?.focus();
  }
  function useAnswer(text, target) {
    const field = target === "split" ? "splitDraft" : "planDraft";
    patch({
      [field]: [target === "split" ? splitText : draft, text]
        .filter(Boolean)
        .join("\n"),
    });
    setPreview("");
    setView(target);
  }
  function turn(t) {
    return (
      <article {...anchor("ask", t.id)} key={t.id} className="ff-thread">
        <small>你 · {new Date(t.at).toLocaleString("zh-TW")}</small>
        <p>{t.question}</p>
        <small className="ff-author">OpenCode　·　{t.model}</small>
        {t.answer ? (
          <>
            <p
              className="ff-answer"
              onMouseUp={(e) => {
                const selection = window.getSelection();
                const text =
                  selection &&
                  e.currentTarget.contains(selection.anchorNode) &&
                  e.currentTarget.contains(selection.focusNode)
                    ? selection.toString().trim()
                    : "";
                setExcerpt(text ? { id: t.id, text } : null);
              }}
            >
              {t.answer}
            </p>
            <div className="think-row">
              <button
                type="button"
                className="text-button"
                onClick={() =>
                  useAnswer(
                    excerpt?.id === t.id ? excerpt.text : t.answer,
                    "plan",
                  )
                }
              >
                {excerpt?.id === t.id ? "將選取段落加入計畫" : "加入計畫草稿"}
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => useAnswer(t.answer, "split")}
              >
                帶入拆分清單
              </button>
            </div>
          </>
        ) : inFlight(t.id) ? (
          <p role="status">OpenCode 整理中，可以先處理別件事。</p>
        ) : (
          <>
            <p role="alert">{t.error || "連線已中斷，原問題已保留。"}</p>
            <button
              type="button"
              className="text-button"
              onClick={() => suggest(t.question)}
            >
              重新帶入問題
            </button>
          </>
        )}
      </article>
    );
  }
  const tooBig =
    Number(estimate || task.estimateMin) > 120 ||
    task.steps?.filter((s) => !s.done).length > 5 ||
    draft.split("\n").filter(Boolean).length > 8;
  return (
    <section className="thinking" aria-label="任務討論與規劃">
      <div className="think-row think-switch">
        {[
          ["ask", "一起想想"],
          ["plan", "計畫版本"],
          ["split", "拆成多張卡"],
        ].map(([id, name]) => (
          <button
            type="button"
            key={id}
            aria-pressed={view === id}
            onClick={() => setView(id)}
          >
            {name}
          </button>
        ))}
      </div>
      {task.cycleOrigin && <small>拆自「{task.cycleOrigin}」</small>}
      {tooBig && view !== "split" && (
        <div className="think-hint">
          內容較多，建議按可獨立驗收的成果拆開。{" "}
          <button
            type="button"
            className="text-button"
            onClick={() => setView("split")}
          >
            預覽拆分
          </button>
        </div>
      )}
      {view === "ask" && (
        <>
          {thoughts.length > 1 && (
            <details>
              <summary>先前的討論 · {thoughts.length - 1} 則</summary>
              {thoughts.slice(0, -1).map(turn)}
            </details>
          )}
          {latest ? (
            turn(latest)
          ) : (
            <div className="ff-empty-thought">
              <strong>哪一點還沒想清楚？</strong>
              <p>
                從一個問題開始，或選下方的方式整理。回覆後可選取段落放進計畫。
              </p>
            </div>
          )}
          <textarea
            ref={textarea}
            aria-label="想和 OpenCode 討論什麼"
            rows={3}
            maxLength={8000}
            placeholder="先把問題說出來，還不需要有答案。"
            value={question}
            onChange={(e) => patch({ questionDraft: e.target.value })}
            onKeyDown={(e) => {
              if (
                (e.ctrlKey || e.metaKey) &&
                e.key === "Enter" &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                ask();
              }
            }}
          />
          <div className="think-row ff-suggestions">
            <button
              type="button"
              className="text-button"
              onClick={() => suggest("請先釐清這個需求中最值得確認的問題。")}
            >
              釐清問題
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() =>
                suggest(
                  "請用白話提出可執行的計畫，寫出目標、範圍、步驟與驗收條件，每個 commit 只做一件事。",
                )
              }
            >
              擬定計畫
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() =>
                suggest(
                  "請拆成 2 到 5 張可以獨立開發、驗收的卡，按依賴順序，每行只寫一個短標題，不加編號與解說。",
                )
              }
            >
              建議拆分
            </button>
          </div>
          {memory.cases.length > 0 && (
            <label className="think-row">
              <input
                type="checkbox"
                checked={share}
                onChange={(e) => choose(e.target.checked)}
              />
              這次附上相似案例和工時
            </label>
          )}
          <div className="think-row">
            <details>
              <summary>
                {model ? "檢查送出內容" : "請先到偏好設定選模型"}
              </summary>
              <small>{model}</small>
              <pre>{makePrompt(task, question, context)}</pre>
            </details>
            <button
              type="button"
              className="primary"
              disabled={!canAsk}
              onClick={ask}
            >
              問 OpenCode
            </button>
          </div>
        </>
      )}
      {view === "plan" && (
        <>
          <textarea
            rows={7}
            value={draft}
            aria-label="計畫草稿"
            placeholder="這次想達成什麼？怎麼驗收？"
            onChange={(e) => patch({ planDraft: e.target.value })}
          />
          <div className="think-row">
            <label>
              人工估時（分鐘）{" "}
              <input
                type="number"
                min="1"
                max="480"
                step="1"
                placeholder="選填"
                value={estimate}
                onChange={(e) => patch({ estimateDraft: e.target.value })}
              />
            </label>
            <button
              type="button"
              className="secondary"
              disabled={
                !draft.trim() ||
                !Number.isInteger(Number(estimate)) ||
                (estimate !== "" &&
                  (Number(estimate) < 1 || Number(estimate) > 480)) ||
                (versions.at(-1)?.text === draft.trim() &&
                  versions.at(-1)?.estimateMin ===
                    (estimate === "" ? null : Number(estimate)))
              }
              onClick={() => {
                const value = saveVersion(task, draft, estimate, now);
                if (value) patch(value);
              }}
            >
              儲存新版本
            </button>
          </div>
          <section className="plan-coach" aria-label="規劃教練">
            <div className="think-row">
              <strong>規劃教練</strong>
              <span>{advice.status}</span>
              {memory.median !== null && (
                <small>
                  {memory.cases.length} 件相似任務 · 人工中位數 {memory.median}{" "}
                  分
                </small>
              )}
            </div>
            <p>{advice.tip}</p>
            {advice.calibrated && (
              <p>
                過去 {memory.calibration.count} 份相似計畫，實際投入為估時的{" "}
                {memory.calibration.ratio.toFixed(2)} 倍（中位數）。這次可預留約{" "}
                {advice.calibrated} 分鐘。
                {advice.calibrated > 120 && "建議先拆成可獨立驗收的成果。"}
              </p>
            )}
            {memory.calibration.returned > 0 && (
              <p>
                有 {memory.calibration.returned}{" "}
                件曾退回，請在下方「相似經驗」核對原因。
              </p>
            )}
            <small>送出任務標題、計畫草稿與填寫的估時。不含其他對話。</small>
            <div className="think-row">
              {memory.median !== null && (
                <label className="think-row">
                  <input
                    type="checkbox"
                    checked={includeStats}
                    onChange={(e) => setIncludeStats(e.target.checked)}
                  />
                  附上相似工時統計
                </label>
              )}
              <button
                type="button"
                className="secondary"
                disabled={!model || waiting || !draft.trim() || !advice.valid}
                onClick={() => {
                  discuss(
                    send,
                    request,
                    task.id,
                    advice.question,
                    undefined,
                    advice.prompt,
                  );
                  setIncludeStats(false);
                  setView("ask");
                }}
              >
                請 OpenCode 檢查計畫
              </button>
            </div>
            {!model ? (
              <small>可在偏好設定選擇模型。上方建議由本機計算。</small>
            ) : (
              <details>
                <summary>預覽給 {model} 的內容</summary>
                <pre>{advice.prompt}</pre>
              </details>
            )}
          </section>
          {versions.length > 0 && (
            <small>確認後保留原有步驟。有填估時才會調整任務預算。</small>
          )}
          {[...versions].reverse().map((v, i) => (
            <article {...anchor("plan", v.id)} key={v.id}>
              <div className="think-row">
                <strong>第 {versions.length - i} 版</strong>
                <small>
                  {new Date(v.at).toLocaleString("zh-TW")}{" "}
                  {v.estimateMin && " · " + v.estimateMin + " 分"}
                </small>
              </div>
              <details>
                <summary>查看內容</summary>
                <p>{v.text}</p>
              </details>
              {active === v ? (
                <small>已確認</small>
              ) : (
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    patch({
                      confirmedPlanId: v.id,
                      planConfirmedAt: Date.now(),
                      ...(v.estimateMin ? { estimateMin: v.estimateMin } : {}),
                    })
                  }
                >
                  確認採用第 {versions.length - i} 版
                </button>
              )}
            </article>
          ))}
        </>
      )}
      {view === "split" && (
        <>
          <small>
            每張卡是一個開發週期，可包含多個小
            commit。每行一張卡，也可從「一起想想」請 AI 建議。
          </small>
          <textarea
            aria-label="每行一張卡"
            rows={4}
            value={splitText}
            placeholder={"建立訂單\n處理重複提交"}
            onChange={(e) => {
              setPreview("");
              patch({ splitDraft: e.target.value });
            }}
          />
          {split.error ? (
            <small>{split.error}</small>
          ) : preview !== splitText ? (
            <button
              className="secondary"
              type="button"
              onClick={() => setPreview(splitText)}
            >
              預覽拆分
            </button>
          ) : (
            <>
              <ol>
                {split.titles.map((title, i) => (
                  <li key={title}>
                    {title} · {i === 0 ? "保留原卡" : "新增"}
                  </li>
                ))}
              </ol>
              <small>
                原卡改為第一項，保留步驟、連結與記錄，計畫需重新確認。新卡只沿用專案、類別、優先度與標籤。
              </small>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  const current = send({ type: "tick" });
                  const result = splitCycles(current, task.id, preview);
                  if (current !== result) {
                    send({ type: "patch", patch: { tasks: result.tasks } });
                    setPreview("");
                    setView("ask");
                  }
                }}
              >
                確認拆成 {split.titles.length} 張卡
              </button>
            </>
          )}
        </>
      )}
      <details className="think-memory">
        <summary>
          相似經驗 · {memory.cases.length} 件
          {memory.median !== null && " · 中位數 " + memory.median + " 分"}
          {memory.p80 !== null && " · P80 " + memory.p80 + " 分"}
        </summary>
        <small>
          同專案、類別且有共同標籤或關鍵字的已完成驗收／交付案例。人工投入不含
          AI 等待。
          {memory.cases.length < 3
            ? "不足 3 件，暫不推估。"
            : memory.cases.length < 10
              ? "樣本偏少，僅供參考。"
              : "P80 代表每十件約八件落在這個時間以內。"}
        </small>
        {memory.cases.map((c) => (
          <article key={c.id}>
            <strong>
              {c.title} · {c.minutes} 分
            </strong>
            <small>
              共同主題「{c.reason}」
              {c.at && " · " + new Date(c.at).toLocaleDateString("zh-TW")}
            </small>
            {c.lesson && <p>{c.lesson}</p>}
            {c.returns.map((text, i) => (
              <p key={i}>退回原因 · {text}</p>
            ))}
          </article>
        ))}
      </details>
    </section>
  );
}

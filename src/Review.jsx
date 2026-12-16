import { ReviewQA } from "./ReviewQA.jsx";
import React, { useEffect, useState, useRef } from "react";
import { Icon } from "./Icon.jsx";
import {
  handoff,
  localPost,
  repoFor,
  reviewProgress,
  reviewState,
  splitDiff,
  diffRows,
} from "./reviewFlow.js";
import { openReader, readerNavigation } from "./readerPosition.js";
import "./review.css";
const short = (sha) => sha.slice(0, 8);
function Patch({ patch, initial, path, change }) {
  const [code, setCode] = useState("");
  function capture(event) {
    const selection = window.getSelection();
    const node = event.currentTarget;
    setCode(
      selection &&
        node.contains(selection.anchorNode) &&
        node.contains(selection.focusNode)
        ? selection.toString().trimEnd()
        : "",
    );
  }
  const rows = React.useMemo(() => diffRows(patch), [patch]);
  const [raw, setRaw] = useState(initial?.raw ?? false);
  return (
    <>
      <pre
        onMouseUp={capture}
        onKeyUp={capture}
        className="ff-patch"
        tabIndex={0}
        data-raw={raw}
      >
        {raw
          ? patch
          : rows.map((line, i) => (
              <span key={i} data-kind={line.kind}>
                {line.kind !== "hunk" && (
                  <>
                    <i aria-hidden="true">{line.before}</i>
                    <i aria-hidden="true">{line.after}</i>
                    <b aria-hidden="true">{line.kind}</b>
                  </>
                )}
                {line.text + "\n"}
              </span>
            ))}
      </pre>
      {code.trim() && (
        <button
          className="text-button"
          onClick={() => {
            change({ path, code });
            setCode("");
          }}
        >
          詢問選取片段
        </button>
      )}
      <button
        className="text-button ff-raw"
        onClick={() => {
          setRaw(!raw);
          setCode("");
        }}
      >
        {raw ? "顯示行號" : "原始差異"}
      </button>
    </>
  );
}
function Unit({
  unit,
  task,
  model,
  send,
  index,
  files,
  pair,
  seen,
  approve,
  bookmark,
  select,
  count,
}) {
  const [selection, change] = useState(undefined);
  const [patch, setPatch] = useState(null);
  const [initial] = useState(() => bookmark.position(unit.sha));
  const [wrap, setWrap] = useState(initial.wrap);
  const section = useRef(null);
  React.useLayoutEffect(() => {
    bookmark.save(unit.sha, initial);
  }, [bookmark, unit.sha, initial]);
  React.useLayoutEffect(() => {
    if (!patch) return;
    const node = section.current;
    const details = Array.from(node.querySelectorAll(".ff-file"));
    const entries = details.map((detail) => ({
      detail,
      pre: detail.querySelector("pre"),
    }));
    entries.forEach(({ pre }, i) => {
      const position = initial.files[i];
      if (!position) return;
      pre.scrollLeft = position.x;
      pre.scrollTop = position.y;
    });
    // Restore only after Git responds and the expanded file heights are known.
    if (initial.files.length)
      window.scrollTo({ top: initial.y, behavior: "instant" });
    let y = window.scrollY;
    const track = () => {
      y = window.scrollY;
    };
    const save = () =>
      bookmark.save(unit.sha, {
        y,
        wrap: node.dataset.wrap === "true",
        files: entries.map(({ detail, pre }) => ({
          open: detail.open,
          x: pre.scrollLeft,
          y: pre.scrollTop,
          raw: pre.dataset.raw === "true",
        })),
      });
    window.addEventListener("scroll", track, { passive: true });
    window.addEventListener("pagehide", save);
    return () => {
      save();
      window.removeEventListener("pagehide", save);
      window.removeEventListener("scroll", track);
    };
  }, [patch, bookmark, unit.sha, initial]);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    localPost("review/diff", { ...pair, sha: unit.sha })
      .then(({ diff }) => {
        if (!live) return;
        const parts = splitDiff(diff);
        if (parts.length !== files.length || !diff)
          throw new Error("差異與檔案清單不符，請重新讀取。");
        setPatch(parts);
      })
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [unit.sha]);
  const ordered = files
    .map((file, i) => ({ ...file, i, focus: unit.focus.includes(file.path) }))
    .sort((a, b) => Number(b.focus) - Number(a.focus));
  return (
    <section className="ff-unit panel" ref={section} data-wrap={wrap}>
      <div className="ff-line">
        <div className="ff-turn" role="group" aria-label="切換提交">
          <button
            aria-label="上一筆"
            aria-keyshortcuts="Alt+ArrowUp"
            title="上一筆 · Alt ↑"
            disabled={!index}
            onClick={() => select(index - 1)}
          >
            <Icon name="arrow" size={15} />
            上一筆
          </button>
          <small aria-live="polite" aria-atomic="true">
            {index + 1} / {count}
          </small>
          <button
            aria-label="下一筆"
            aria-keyshortcuts="Alt+ArrowDown"
            title="下一筆 · Alt ↓"
            disabled={index + 1 === count}
            onClick={() => select(index + 1)}
          >
            下一筆
            <Icon name="arrow" size={15} />
          </button>
        </div>
        <button
          className={seen ? "secondary" : "primary"}
          disabled={!patch || !pair.current || pair.locked}
          onClick={approve}
        >
          <Icon name="check" size={16} />
          {seen ? "撤回這筆同意" : "這筆看過了"}
        </button>
      </div>
      <progress
        className="ff-reading-progress"
        aria-label="提交閱讀位置"
        max={count}
        value={index + 1}
      />
      <h2>{unit.title}</h2>
      <dl>
        <dt>改了什麼</dt>
        <dd>{unit.what}</dd>
        <dt>為什麼</dt>
        <dd>{unit.why}</dd>
      </dl>
      <ReviewQA {...{ task, unit, pair, send, model, selection, change }} />
      <div className="ff-line">
        <h3>程式碼差異</h3>
        <div className="ff-patch-tools">
          <small>
            {short(unit.sha)} · {files.length} 個檔案
          </small>
          <button
            className="ff-wrap"
            aria-pressed={wrap}
            onClick={() => setWrap(!wrap)}
            title="長行太寬時，換行閱讀"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2 3h12M2 7h9a2.5 2.5 0 1 1 0 5H7m2-2-2 2 2 2M2 12h2" />
            </svg>
            自動換行
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {!patch && !error && <p role="status">正在讀取 Git…</p>}
      {patch &&
        ordered.map((f, i) => (
          <details
            className="ff-file"
            key={f.path}
            open={initial.files[i]?.open ?? f.focus}
          >
            <summary>
              {f.focus && <b>重點</b>}
              {f.path}{" "}
              <small>
                {f.added === null ? (
                  "二進位檔"
                ) : (
                  <>
                    <em>+{f.added}</em>　<strong>−{f.removed}</strong>
                  </>
                )}
              </small>
            </summary>
            <Patch
              path={f.path}
              change={change}
              patch={patch[f.i]}
              initial={initial.files[i]}
            />
          </details>
        ))}
    </section>
  );
}
export function Handoff({ task, send, data }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const text = handoff(task);
  const waiting =
    task.cycle?.entries.at(-1)?.stage === "waiting" && !task.cycle.closedAt;
  function start() {
    if (data.timer.running && task.id !== data.currentId && !confirm) {
      setConfirm(true);
      return;
    }
    send({ type: "select", id: task.id });
    send({ type: "cycleStage", id: task.id, stage: "waiting" });
    setConfirm(false);
  }
  return (
    <section className="ff-transfer panel">
      <div className="ff-line">
        <h2>交給 OpenChamber</h2>
        <small>{task.confirmedPlanId ? "已確認計畫" : "使用目前步驟"}</small>
      </div>
      <textarea aria-label="交接內容" readOnly value={text} rows={7} />
      <div className="ff-actions">
        <button
          className="secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setCopied(true);
            } catch {
              setError("請選取上方內容複製。");
            }
          }}
        >
          {copied ? "已複製" : "複製交接內容"}
        </button>
        {task.session?.id && (
          <a
            href={
              "http://127.0.0.1:5678/?session=" +
              encodeURIComponent(task.session.id)
            }
            target="_blank"
            rel="noreferrer"
          >
            前往原對話 ↗
          </a>
        )}
        {!task.done && !waiting && (
          <button className="primary" onClick={start}>
            {confirm ? "儲存目前專注並切換" : "已送出，開始等待"}
          </button>
        )}
        {confirm && (
          <button className="text-button" onClick={() => setConfirm(false)}>
            取消
          </button>
        )}
      </div>
      <small>
        {error || "在 OpenChamber 確認計畫並送出提示後，才開始計算等待時間。"}
      </small>
    </section>
  );
}
// Only recreate plain text structure. No attributes, scripts, styles, links or remote resources.
function staticReport(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const allowed = new Set(
    "h1 h2 h3 h4 p b strong i em pre code small summary details li ol ul section main table thead tbody tr th td br div".split(
      " ",
    ),
  );
  function render(node, i) {
    if (node.nodeType === 3) return node.textContent;
    if (
      node.nodeType !== 1 ||
      [
        "script",
        "style",
        "title",
        "svg",
        "iframe",
        "object",
        "template",
      ].includes(node.localName)
    )
      return null;
    if (node.localName === "br") return <br key={i} />;
    return React.createElement(
      allowed.has(node.localName) ? node.localName : "span",
      { key: i },
      Array.from(node.childNodes, render),
    );
  }
  return Array.from(tpl.content.childNodes, render);
}
function HtmlReport({ pair }) {
  const [html, setHtml] = useState(null),
    [error, setError] = useState("");
  return (
    <details
      className="ff-original"
      onToggle={(e) => {
        if (e.currentTarget.open && !html)
          localPost("review/html", pair)
            .then((r) => setHtml(staticReport(r.html)))
            .catch((e) => setError(e.message));
      }}
    >
      <summary>閱讀 HTML 報告（純內容）</summary>
      {html ? <article>{html}</article> : <p>{error || "讀取報告中…"}</p>}
    </details>
  );
}
function Release({
  context,
  review,
  task,
  send,
  model,
  saveStatus,
  setPushing,
}) {
  const { repo, head, remote, branch } = context;
  const [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const delivery =
    task.delivery?.head === head &&
    task.delivery.repo === repo &&
    task.delivery.branch === branch &&
    task.delivery.remote === remote &&
    context.report.units.at(-1).sha === head
      ? task.delivery
      : null;
  const progress = reviewProgress(review, context);
  async function push() {
    setBusy(true);
    setPushing(true);
    setError("");
    try {
      const bytes = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(review.reportKey),
      );
      const reportDigest = Array.from(new Uint8Array(bytes), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      const result = await localPost("delivery/push", {
        repo,
        head,
        remote,
        branch,
        taskId: task.id,
        approved: review.approved,
        confirmed: true,
        reportDigest,
        model,
      });
      if (result.pushed !== true || result.head !== head)
        throw new Error("無法確認推送，請先核對遠端。");
      send({
        type: "reviewDelivered",
        id: task.id,
        delivery: {
          head,
          branch,
          remote,
          repo,
          at: Date.now(),
          ci: { state: "pending", message: "準備追蹤 CI" },
        },
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setPushing(false);
      setBusy(false);
      setConfirm(false);
    }
  }
  if (delivery) return <CiStatus {...{ task, send }} />;
  if (!review.acceptedAt) return null;
  return (
    <div className="ff-release">
      <h3>已驗收 · {short(head)}</h3>
      {!progress.releasable ? (
        <p>請確認分支、origin、工作區與測試結果，重新讀取後再推送。</p>
      ) : !model ? (
        <p>推送前請在偏好設定選擇 OpenCode 模型。</p>
      ) : !confirm ? (
        <button className="primary" onClick={() => setConfirm(true)}>
          準備推送
        </button>
      ) : (
        <>
          <p>
            即將推送 {review.approved.length} 筆到 {remote} 的 <b>{branch}</b>。
          </p>
          <code>{head}</code>
          <p>
            OpenCode 模型 {model}{" "}
            會收到分支名和提交編號。系統核對指令後執行固定的 Git
            推送，成功後開始追蹤 CI。
          </p>
          <div className="ff-actions">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => setConfirm(false)}
            >
              取消推送
            </button>
            <button
              className="primary"
              disabled={busy || saveStatus !== "saved"}
              onClick={push}
            >
              {busy ? "正在核對與推送…" : "確認請 OpenCode 推送"}
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function CiStatus({ task, send }) {
  const { head, ci } = task.delivery;
  return (
    <div className="ff-release">
      <h3>已推送 · {short(head)}</h3>
      <p>CI　{ci?.message}</p>
      {/^https?:\/\//i.test(ci?.url) && (
        <a href={ci.url} target="_blank" rel="noreferrer">
          查看建置 ↗
        </a>
      )}
      <button className="text-button" onClick={() => refreshCi(task, send)}>
        更新 CI
      </button>
    </div>
  );
}
export async function refreshCi(task, send) {
  const { repo, head, branch, remote } = task.delivery;
  let ci;
  try {
    ci = await localPost("delivery/ci", {
      repo,
      head,
      branch,
      remote,
      taskId: task.id,
    });
    if (ci.head !== head) throw new Error("CI 版本不符。");
  } catch (e) {
    ci = { state: "error", message: e.message };
  }
  send({ type: "reviewCi", id: task.id, head, ci: { ...ci, at: Date.now() } });
}
function Report({ context, task, send, data, saveStatus, reload, setPushing }) {
  const { report, filesBySha, repo, head, branch } = context;
  const review = reviewState(task.review, context);
  const { complete, failures, current, count } = reviewProgress(
    review,
    context,
  );
  const bookmark = context.bookmark;
  const [index, select] = useState(() => {
    const last = report.units.findIndex((u) => u.sha === bookmark.current);
    return last >= 0
      ? last
      : Math.max(
          0,
          report.units.findIndex((u) => !review.approved.includes(u.sha)),
        );
  });
  const list = useRef(null);
  React.useLayoutEffect(() => {
    const sidebar = list.current;
    const active = sidebar.querySelector('[aria-current="step"]');
    const top = active.offsetTop;
    if (top < sidebar.scrollTop) sidebar.scrollTop = top;
    else if (
      top + active.offsetHeight >
      sidebar.scrollTop + sidebar.clientHeight
    )
      sidebar.scrollTop = top + active.offsetHeight - sidebar.clientHeight;
  }, [index]);
  useEffect(() => {
    function navigate(e) {
      if (document.querySelector("dialog[open]")) return;
      const direction = readerNavigation(e);
      if (!direction) return;
      e.preventDefault();
      select((i) =>
        Math.max(0, Math.min(i + direction, report.units.length - 1)),
      );
    }
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, [report.units.length]);
  const plan = task.planVersions?.find((v) => v.id === task.confirmedPlanId);
  const unit = report.units[index],
    seen = review.approved.includes(unit.sha);
  const reader = useRef();
  React.useLayoutEffect(() => {
    if (reader.current?.getBoundingClientRect().top < 0)
      reader.current.scrollIntoView({ block: "start" });
  }, [index]);

  const pair = {
    repo,
    taskId: task.id,
    current,
    locked: task.done || task.delivery?.head === head,
  };
  const save = (patch) =>
    send({
      type: "saveReview",
      id: task.id,
      review: { ...review, base: report.base, ...patch },
    });
  const end = useRef();
  function approve() {
    const approved = seen
      ? review.approved.filter((s) => s !== unit.sha)
      : [...review.approved, unit.sha];
    save({ approved, acceptedAt: null });
    if (!seen) {
      const next = report.units.findIndex((u) => !approved.includes(u.sha));
      if (next >= 0) select(next);
      else
        requestAnimationFrame(() =>
          end.current?.scrollIntoView({ block: "nearest" }),
        );
    }
  }
  return (
    <div className="ff-review">
      <aside ref={list}>
        <div className="ff-review-lead">
          <div className="ff-line">
            <small>本輪改動</small>
            <button className="text-button" onClick={reload}>
              重新讀取
            </button>
          </div>
          <h2>{report.summary}</h2>
          <p>{report.why}</p>
          <small>
            {branch || "尚無分支"} · {short(report.units.at(-1).sha)}
          </small>
        </div>
        <div className="ff-line">
          <h3>逐筆審查</h3>
          <small>
            {count} / {report.units.length}
          </small>
        </div>
        <progress value={count} max={report.units.length} />
        {report.units.map((u, i) => (
          <button
            key={u.sha}
            className="ff-unit-link"
            aria-current={index === i ? "step" : undefined}
            onClick={() => select(i)}
          >
            <span>
              {review.approved.includes(u.sha) ? (
                <Icon name="check" size={16} />
              ) : (
                String(i + 1).padStart(2, "0")
              )}
            </span>
            <div>
              {u.title}
              <small>
                {short(u.sha)} · {filesBySha[u.sha].length} 個檔案
              </small>
            </div>
          </button>
        ))}
      </aside>
      <div className="ff-reading" ref={reader}>
        {!current && (
          <p role="alert">
            版本已變動。可以檢視原始提交，請重新產出目前版本的報告再驗收。
          </p>
        )}
        <Unit
          key={unit.sha}
          files={filesBySha[unit.sha]}
          model={data.settings.model}
          {...{
            task,
            send,
            index,
            unit,
            pair,
            approve,
            seen,
            bookmark,
            select,
          }}
          count={report.units.length}
        />
        <section ref={end} className="panel ff-verdict">
          <div className="ff-line">
            <h3>測試與風險</h3>
            <small>來自開發報告</small>
          </div>
          {report.tests.map((t, i) => (
            <p key={i}>
              <b data-result={t.result}>
                {{ passed: "通過", failed: "失敗", skipped: "未跑" }[t.result]}
              </b>{" "}
              {t.name}
            </p>
          ))}
          {report.risks.map((r, i) => (
            <p key={i}>留意　{r}</p>
          ))}
          {plan && (
            <details>
              <summary>對照已確認計畫</summary>
              <p style={{ whiteSpace: "pre-wrap" }}>{plan.text}</p>
            </details>
          )}
          <HtmlReport pair={pair} />
          {!!task.reviewHistory?.length && (
            <details>
              <summary>歷次審查 · {task.reviewHistory.length} 版</summary>
              {task.reviewHistory.map((old, i) => (
                <div key={i}>
                  <strong>
                    第 {i + 1} 版 · {short(old.head)}
                  </strong>
                  <p>
                    {old.approved.length} 筆已讀　
                    {old.acceptedAt ? "曾通過驗收" : old.feedback || "未驗收"}
                  </p>
                </div>
              ))}
            </details>
          )}
          <details>
            <summary>提出修改意見</summary>
            <textarea
              value={review.feedback}
              placeholder="例如：請補上重送兩次的測試"
              onChange={(e) => save({ feedback: e.target.value })}
            />
            <button
              className="secondary"
              disabled={!review.feedback.trim() || task.done || !!task.delivery}
              onClick={() =>
                save({ acceptedAt: null, approved: [], returnedHead: head })
              }
            >
              退回修正
            </button>
            {review.returnedHead === head && (
              <p>已記下意見。請至「交接開發」複製給 OpenChamber。</p>
            )}
          </details>
          {!review.acceptedAt && (
            <div className="ff-line">
              <small>
                {failures
                  ? "請先處理失敗的測試"
                  : review.returnedHead === head
                    ? "等待修正版本"
                    : complete
                      ? "已逐筆確認，請核對以上結果"
                      : "還有 " + (report.units.length - count) + " 筆待確認"}
              </small>
              <button
                className="primary"
                disabled={
                  !current ||
                  !complete ||
                  failures ||
                  review.returnedHead === head ||
                  task.done
                }
                onClick={() => save({ acceptedAt: Date.now() })}
              >
                驗收通過
              </button>
            </div>
          )}
          <Release
            {...{ context, review, task, send, saveStatus, setPushing }}
            model={data.settings.model}
          />
        </section>
      </div>
    </div>
  );
}
export function Review(props) {
  const { data, task, send } = props;
  const repo = repoFor(data, task);
  const [context, setContext] = useState(null),
    [error, setError] = useState(""),
    [rev, refresh] = useState(0);
  useEffect(() => {
    if (!repo) return;
    let live = true;
    localPost("review/inspect", { repo, taskId: task.id })
      .then(async (result) => {
        const bookmark = await openReader({ ...result, repo });
        if (!live) return;
        setContext({ ...result, repo, bookmark });
        if (result.head !== result.report.units.at(-1).sha) return;
        send({
          type: "reviewReady",
          id: task.id,
          head: result.report.units.at(-1).sha,
          at: result.publishedAt,
          repo,
        });
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [repo, task.id, rev]);
  function reload() {
    setContext(null);
    setError("");
    refresh((v) => v + 1);
  }
  if (!context || context.repo !== repo || context.report.taskId !== task.id)
    return (
      <section className="ff-transfer panel">
        <h2>
          {!repo
            ? "連接專案後即可驗收"
            : error
              ? "尚未讀取到完整報告"
              : "正在核對 Git 提交…"}
        </h2>
        <p>{!repo ? "到「交接開發」設定專案的 Git 根目錄。" : error}</p>
        <code>.focusflow/reviews/{task.id}/cycle.json</code>
        <button className="primary" onClick={props.onHandoff}>
          {!repo ? "連接本機專案" : "查看交接與報告位置"}
        </button>
        {error && (
          <button className="secondary" onClick={reload}>
            重新讀取
          </button>
        )}
      </section>
    );
  return <Report {...props} context={context} reload={reload} />;
}

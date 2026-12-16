import React, { useState, useRef, useEffect } from "react";
import { Icon } from "./Icon.jsx";
import { request } from "./Assistant.jsx";
import { reviewQuestion, askReview, askingReview } from "./reviewqa.js";
export function ReviewQA({ task, unit, pair, model, send, selection, change }) {
  const dialog = useRef(null);
  const [question, write] = useState("");
  const [preview, show] = useState(false);
  const history = (task.reviewQA || []).filter(
    (t) => t.sha === unit.sha && t.repo === pair.repo,
  );
  const waiting = history.some((t) => askingReview(t.id));
  const payload = {
    taskId: task.id,
    repo: pair.repo,
    unit,
    question,
    model: model?.trim(),
    selection,
  };
  const prompt = reviewQuestion(payload);
  const oversized = JSON.stringify({ prompt, model }).length > 64000;
  useEffect(() => {
    const node = dialog.current;
    if (selection !== undefined && !node.open) node.showModal();
  }, [selection]);
  function cancel() {
    dialog.current.close();
    write("");
    show(false);
    change(undefined);
  }
  return (
    <div className="ff-qa">
      <button className="text-button" onClick={() => change(null)}>
        <Icon name="spark" size={15} />
        詢問這筆提交
      </button>
      <small>
        {waiting
          ? "正在整理回覆…"
          : history.length
            ? history.length + " 則問答"
            : "也可以在下方選取程式碼"}
      </small>
      <dialog
        ref={dialog}
        className="dialog ff-qa-dialog"
        aria-label="審查問答"
        onCancel={cancel}
      >
        <div className="dialog-head">
          <h2>詢問 OpenCode</h2>
          <button
            aria-label="關閉問答"
            className="icon-button"
            onClick={cancel}
          >
            <Icon name="close" />
          </button>
        </div>
        <small>
          {unit.sha.slice(0, 8)} · {selection?.path || unit.title}
        </small>
        {!preview && history.length > 0 && (
          <section aria-live="polite">
            {[...history].reverse().map((t) => (
              <article key={t.id}>
                <small>
                  {t.model} · {t.path || "提交摘要"}
                </small>
                <strong>{t.question}</strong>
                <p>
                  {t.answer ||
                    t.error ||
                    (askingReview(t.id)
                      ? "正在整理回覆…"
                      : "上次提問已中斷，請重新提問。")}
                </p>
              </article>
            ))}
          </section>
        )}
        {preview ? (
          <>
            <p>將以下內容送給 {model}。請確認不含機密資料。</p>
            <pre>{prompt}</pre>
          </>
        ) : (
          <>
            {selection && <pre>{selection.code}</pre>}
            <textarea
              aria-label="審查問題"
              rows={3}
              value={question}
              onChange={(e) => write(e.target.value)}
              placeholder="例如，拿掉這一行會怎樣？"
            />
            <p className="help">
              {!payload.model
                ? "請先在偏好設定選擇模型。"
                : oversized
                  ? "內容太長，請縮短問題或重新選取片段。"
                  : selection
                    ? "附上這筆提交的摘要、檔名與選取片段。"
                    : "僅附上這筆提交的摘要，不含程式碼與先前對話。"}
            </p>
          </>
        )}
        <div className="dialog-actions">
          <button className="text-button" onClick={cancel}>
            取消提問
          </button>
          {preview ? (
            <>
              <button className="secondary" onClick={() => show(false)}>
                返回修改
              </button>
              <button
                className="primary"
                disabled={waiting}
                onClick={() => {
                  askReview(send, request, payload);
                  show(false);
                  change(null);
                  write("");
                }}
              >
                送給 OpenCode
              </button>
            </>
          ) : (
            <button
              className="primary"
              disabled={
                !payload.model || !question.trim() || oversized || waiting
              }
              onClick={() => show(true)}
            >
              預覽送出內容
            </button>
          )}
        </div>
      </dialog>
    </div>
  );
}

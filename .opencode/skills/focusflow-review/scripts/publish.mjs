import { execFileSync } from "node:child_process";
import {
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
  lstatSync,
  existsSync,
  realpathSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
function check(ok, message) {
  if (!ok) throw new Error(message);
}
const [id, input] = process.argv.slice(2);
const r = JSON.parse(readFileSync(input || 0, "utf8").replace(/^\uFEFF/, ""));
const git = (...args) =>
  execFileSync("git", ["--no-replace-objects", ...args], {
    encoding: "utf8",
    env: { ...process.env, GIT_NO_LAZY_FETCH: "1" },
  });
const text = (v) => typeof v === "string" && !!v.trim();
check(
  id && /^[\w-]{1,128}$/.test(id) && r.taskId === id && r.version === 1,
  "任務或格式版本錯誤",
);
check(
  [r.summary, r.why].every(text) &&
    Array.isArray(r.risks) &&
    r.risks.every(text),
  "請補齊摘要、原因、風險",
);
const labels = { passed: "通過", failed: "失敗", skipped: "未跑" };
check(
  Array.isArray(r.tests) &&
    r.tests.length &&
    r.tests.every((t) => text(t.name) && Object.hasOwn(labels, t.result)),
  "請列出測試及結果",
);
check(
  realpathSync(".") ===
    realpathSync(git("rev-parse", "--show-toplevel").trim()),
  "請在 Git 根目錄執行",
);
check(/^[a-f0-9]{40}$/.test(r.base), "請提供完整 base");
const lines = git("rev-list", "--parents", "--reverse", r.base + "..HEAD")
  .trim()
  .split("\n");
check(
  Array.isArray(r.units) &&
    r.units.length === lines.length &&
    lines.length <= 40,
  "請逐筆說明所有提交，超過 40 筆請拆卡",
);
let parent = r.base;
for (const [i, u] of r.units.entries()) {
  check(
    lines[i] === u.sha + " " + parent && [u.title, u.what, u.why].every(text),
    "請核對第 " + (i + 1) + " 筆提交、標題、改動與原因",
  );
  const files = git(
    "diff",
    "--no-renames",
    "--name-only",
    "-z",
    parent,
    u.sha,
  ).split("\0");
  check(
    Array.isArray(u.focus) &&
      u.focus.length &&
      u.focus.every((p) => text(p) && files.includes(p)),
    "請核對重點檔案 " + u.sha,
  );
  parent = u.sha;
}
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const html =
  '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>FocusFlow · ' +
  id +
  "</title><style>body{font:16px/1.8 system-ui;color:#23384b;background:#f7f9fa;max-width:720px;padding:32px;margin:auto;overflow-wrap:anywhere}details{margin:12px 0;background:white;padding:18px;border-radius:14px}summary{cursor:pointer;color:#265e89}small{color:#52667b}</style><main><small>FocusFlow　/　" +
  id +
  "</small><h2>" +
  escape(r.summary) +
  "</h2><p>" +
  escape(r.why) +
  "</p>" +
  r.units
    .map(
      (u, i) =>
        "<details><summary>" +
        (i + 1) +
        "　" +
        escape(u.title) +
        "</summary><p>" +
        escape(u.what) +
        "</p><b>為什麼</b><p>" +
        escape(u.why) +
        "</p><small>" +
        u.sha.slice(0, 9) +
        " · " +
        u.focus.map(escape).join(" · ") +
        "</small></details>",
    )
    .join("") +
  "<h3>測試結果</h3>" +
  r.tests
    .map((t) => "<p>" + labels[t.result] + "　" + escape(t.name) + "</p>")
    .join("") +
  "<h3>留意事項</h3>" +
  (r.risks.map(escape).join("<br>") || "未列出") +
  "</main></html>";
let dir = resolve(".");
for (const name of [".focusflow", "reviews", id]) {
  dir = join(dir, name);
  if (!existsSync(dir)) mkdirSync(dir);
  check(
    !lstatSync(dir).isSymbolicLink() && realpathSync(dir) === dir,
    "請使用一般資料夾",
  );
}
function publish(name, contents) {
  const tmp = join(dir, randomUUID() + ".tmp");
  writeFileSync(tmp, contents, { flag: "wx" });
  renameSync(tmp, join(dir, name));
}
check(git("rev-parse", "HEAD").trim() === parent, "HEAD 已改變");
publish("review.html", html);
publish("cycle.json", JSON.stringify(r, null, 2));
console.log(dir);

import { execFile } from "node:child_process";
import { lstat, open, realpath } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const mb = 1024 * 1024;
const fullSha = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const validId = /^[a-zA-Z0-9_-]{1,128}$/;
const plain = (value) => typeof value === "string" && value.trim().length > 0;
const arrayOf = (values, test) =>
  Array.isArray(values) && values.length > 0 && values.every(test);
class ReviewError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function validateReport(report, taskId) {
  if (
    !validId.test(taskId) ||
    report?.version !== 1 ||
    report.taskId !== taskId ||
    !plain(report.base) ||
    !fullSha.test(report.base) ||
    !plain(report.summary) ||
    !plain(report.why)
  )
    throw new ReviewError(
      422,
      "請核對報告版本、任務編號、起點 commit、摘要與原因。",
    );
  if (
    !arrayOf(
      report.tests,
      (t) =>
        plain(t?.name) && ["passed", "failed", "skipped"].includes(t.result),
    ) ||
    !Array.isArray(report.risks) ||
    !report.risks.every(plain)
  )
    throw new ReviewError(422, "請填寫測試名稱、結果與風險清單。");
  if (
    !arrayOf(
      report.units,
      (u) =>
        plain(u?.sha) &&
        fullSha.test(u.sha) &&
        plain(u.title) &&
        plain(u.what) &&
        plain(u.why) &&
        arrayOf(u.focus, plain),
    )
  )
    throw new ReviewError(
      422,
      "每個 commit 都需要完整 SHA、標題、變更、原因與重點檔案。",
    );
  if (report.units.length > 40)
    throw new ReviewError(422, "超過 40 個 commit，請拆成較小的開發週期。");
  return report;
}

// Keep Git local, avoid external diff and textconv helpers, and never pass a shell expression.
async function git(repo, ...args) {
  try {
    const { stdout } = await run(
      "git",
      [
        "--no-pager",
        "--no-replace-objects",
        "-c",
        "core.fsmonitor=false",
        "-c",
        "core.quotePath=false",
        ...args,
      ],
      {
        cwd: repo,
        windowsHide: true,
        timeout: 15000,
        maxBuffer: 4 * mb,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: "0",
          GIT_OPTIONAL_LOCKS: "0",
          GIT_NO_LAZY_FETCH: "1",
          GIT_ALLOW_PROTOCOL: "",
        },
      },
    );
    return stdout;
  } catch (error) {
    if (error.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER")
      throw new ReviewError(
        413,
        "Git 輸出超過 4 MiB，請在本機檢視完整差異或拆分 commit。",
      );
    throw new ReviewError(
      409,
      "無法核對 Git 紀錄，請確認儲存庫、分支及完整 commit SHA。",
    );
  }
}

async function repository(repo, taskId) {
  if (
    !plain(taskId) ||
    !validId.test(taskId) ||
    !plain(repo) ||
    !isAbsolute(repo) ||
    /^[\\/]{2}/.test(repo) ||
    (process.platform === "win32" && !/^[A-Za-z]:[\\/]/.test(repo))
  )
    throw new ReviewError(400, "請輸入本機 Git 根目錄絕對路徑與有效任務編號。");
  const root = await realpath(repo).catch(() => null);
  if (
    !root ||
    relative(
      root,
      (await git(root, "rev-parse", "--show-toplevel")).trimEnd(),
    ) !== ""
  )
    throw new ReviewError(400, "請使用 Git 儲存庫的根目錄。");
  return root;
}

async function artifact(root, taskId, name, limit) {
  let path = root;
  try {
    for (const part of [".focusflow", "reviews", taskId, name]) {
      path = join(path, part);
      const info = await lstat(path);
      if (part === name ? !info.isFile() : !info.isDirectory())
        throw new ReviewError(400, "報告路徑不可使用連結或特殊檔案。");
    }
    const file = await open(path, "r");
    try {
      const { size, mtimeMs } = await file.stat();
      if (size > limit) throw new ReviewError(413, "報告過大，請拆分後重試。");
      return {
        text: (await file.readFile("utf8")).replace(/^\uFEFF/, ""),
        publishedAt: mtimeMs,
      };
    } finally {
      await file.close();
    }
  } catch (error) {
    if (error.code === "ENOENT")
      throw new ReviewError(404, "尚未收到本輪 " + name + "。");
    throw error;
  }
}

async function origin(repo) {
  const raw = await git(
    repo,
    "remote",
    "get-url",
    "--push",
    "--all",
    "origin",
  ).catch(() => "");
  const target = raw.trim();
  if (!target || /[\r\n]/.test(target)) return "";
  if (/^git@[\w.-]+:[^?#\s]+$/.test(target)) return target;
  try {
    const url = new URL(target);
    if (!["https:", "http:", "ssh:"].includes(url.protocol)) return "";
    if (url.protocol !== "ssh:" || url.username !== "git") url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return url.href;
  } catch {
    return "";
  }
}

const diffOptions = [
  "diff",
  "--no-ext-diff",
  "--no-textconv",
  "--no-color",
  "--no-renames",
  "--ignore-submodules=none",
];
async function stats(repo, before, unit) {
  const output = await git(
    repo,
    ...diffOptions,
    "--numstat",
    "-z",
    before,
    unit.sha,
    "--",
  );
  const files = output
    .split("\0")
    .filter(Boolean)
    .map((line) => {
      const [a, d, ...rest] = line.split("\t");
      return {
        path: rest.join("\t"),
        added: a === "-" ? null : Number(a),
        removed: d === "-" ? null : Number(d),
      };
    });
  if (!unit.focus.every((path) => files.some((f) => f.path === path)))
    throw new ReviewError(
      422,
      unit.sha.slice(0, 8) + " 的重點檔案不在實際差異內。",
    );
  return files;
}

async function loadCycle(root, taskId) {
  const { text: raw, publishedAt } = await artifact(
    root,
    taskId,
    "cycle.json",
    mb,
  );
  let report;
  try {
    report = JSON.parse(raw);
  } catch {
    throw new ReviewError(422, "cycle.json 格式不正確。");
  }
  validateReport(report, taskId);
  const units = report.units;
  const chain = (
    await git(
      root,
      "log",
      "--format=%H %P",
      "-n",
      String(units.length),
      units.at(-1).sha,
      "--",
    )
  )
    .trim()
    .split(/\r?\n/)
    .reverse();
  for (const [i, unit] of units.entries()) {
    const parent = i === 0 ? report.base : units[i - 1].sha;
    if (chain[i] !== unit.sha + " " + parent)
      throw new ReviewError(
        409,
        "報告與 Git 順序不符，請從起點依序列出完整的單親 commit。",
      );
  }
  return { report, publishedAt };
}

export async function inspect(repo, taskId) {
  const root = await repository(repo, taskId);
  const { report, publishedAt } = await loadCycle(root, taskId);
  const filesBySha = {};
  let before = report.base;
  for (const unit of report.units) {
    filesBySha[unit.sha] = await stats(root, before, unit);
    before = unit.sha;
  }
  const [branch, head, remote, status] = await Promise.all([
    git(root, "branch", "--show-current"),
    git(root, "rev-parse", "HEAD"),
    origin(root),
    git(
      root,
      "status",
      "--porcelain=v1",
      "--untracked-files=normal",
      "--ignore-submodules=none",
    ),
  ]);
  return {
    report,
    publishedAt,
    branch: branch.trim(),
    head: head.trim(),
    remote,
    clean: !status,
    filesBySha,
  };
}

function trusted(req) {
  const { host, origin } = req.headers;
  return (
    ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
      req.socket.remoteAddress,
    ) &&
    /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host) &&
    (!req.headers["sec-fetch-site"] ||
      req.headers["sec-fetch-site"] === "same-origin") &&
    origin === (req.socket.encrypted ? "https://" : "http://") + host
  );
}

export function reviewAPI() {
  return async (req, res) => {
    function reply(status, body) {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(body));
    }
    try {
      if (!trusted(req))
        return reply(403, { error: "限從本機 FocusFlow 開啟。" });
      if (req.method !== "POST") return reply(405, { error: "請使用 POST。" });
      if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"]))
        return reply(415, { error: "請使用 JSON。" });
      req.setEncoding("utf8");
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 16384) return reply(413, { error: "要求過長。" });
      }
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return reply(400, { error: "請檢查 JSON 格式。" });
      }
      const { repo, taskId, sha } = body || {};
      if (req.url === "/inspect")
        return reply(200, await inspect(repo, taskId));
      if (req.url === "/html") {
        const root = await repository(repo, taskId);
        const { text: html } = await artifact(
          root,
          taskId,
          "review.html",
          2 * mb,
        );
        return reply(200, { html });
      }
      if (req.url === "/diff") {
        const root = await repository(repo, taskId);
        const {
          report: { base, units },
        } = await loadCycle(root, taskId);
        const index = units.findIndex((unit) => unit.sha === sha);
        if (index < 0)
          return reply(400, { error: "只能讀取此輪已列出的 commit。" });
        const parent = index ? units[index - 1].sha : base;
        const diff = await git(
          root,
          ...diffOptions,
          "--src-prefix=a/",
          "--dst-prefix=b/",
          "-U3",
          parent,
          sha,
          "--",
        );
        return reply(200, { diff });
      }
      return reply(404, { error: "找不到指定操作。" });
    } catch (error) {
      if (error instanceof ReviewError)
        return reply(error.status, { error: error.message });
      return reply(500, { error: "無法讀取報告，請核對本機檔案權限。" });
    }
  };
}

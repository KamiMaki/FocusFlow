import { sameOrigin, generateText } from "./opencode.js";
import { inspect as inspectRepository } from "./review.js";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

class DeliveryError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function fail(status, message) {
  throw new DeliveryError(status, message);
}
const sha = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const execute = promisify(execFile);
async function runGit(repo, args) {
  const { stdout } = await execute("git", args, {
    cwd: repo,
    windowsHide: true,
    timeout: 60000,
    maxBuffer: 4 * 1024 * 1024,
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: "0",
      GCM_INTERACTIVE: "never",
      GIT_ALLOW_PROTOCOL: "https:http:ssh",
    },
  });
  return stdout;
}
function networkRemote(remote) {
  if (typeof remote !== "string" || /[\s?#\\]/.test(remote)) return false;
  if (/^git@[\w.-]+:[\w./%-]+$/.test(remote)) return true;
  try {
    const url = new URL(remote);
    return (
      ["https:", "http:", "ssh:"].includes(url.protocol) &&
      !!url.host &&
      !url.password &&
      (!url.username || (url.protocol === "ssh:" && url.username === "git"))
    );
  } catch {
    return false;
  }
}
function validateApproval(body, current) {
  const { head, branch, remote, approved } = body;
  const { units, tests } = current.report;
  if (
    !current.clean ||
    head !== current.head ||
    remote !== current.remote ||
    branch !== current.branch ||
    units.at(-1)?.sha !== head ||
    !Array.isArray(approved) ||
    approved.length !== units.length ||
    !units.every((unit) => approved.includes(unit.sha))
  )
    fail(409, "工作區、分支、目的地或版本已變動，請確認每個提交都已審查。");
  if (tests.some((test) => test.result === "failed"))
    fail(409, "測試仍有失敗項目，請先修正。");
  if (!networkRemote(remote))
    fail(409, "請使用單一且不含憑證的遠端 Git 網址。");
  if (
    typeof branch !== "string" ||
    !/^\w[\w./-]{0,199}$/.test(branch) ||
    /^(main|master|develop|release|prod|production|trunk)(\/|$)/i.test(branch)
  )
    fail(409, "僅支援一般開發分支，請確認分支名稱與保護規則。");
}

async function push(body, { inspect, git, generate }) {
  const { head, branch, remote, repo, taskId } = body;
  const current = await inspect(repo, taskId);
  validateApproval(body, current);
  const ref = "refs/heads/" + branch;
  const spec = head + ":" + ref;
  const command = "git push origin " + spec;
  const prompt =
    "請只回傳一行 git push 指令，將已審定的完整 SHA " +
    head +
    " 推到 origin 的 " +
    ref +
    "。格式為 git push origin <SHA>:<完整目標 ref>。不得使用選項、Markdown 或解說。";
  let output;
  try {
    output = await generate(body.model, prompt);
  } catch {
    fail(502, "OpenCode 未能產生指令，請確認模型與連線。尚未推送。");
  }
  if (output !== command)
    fail(409, "OpenCode 回傳的指令不符合已同意的版本或分支，已停止。");
  // Query the exact push URL. A local origin tracking ref could be stale.
  const raw = (
    await git(repo, ["remote", "get-url", "--push", "--all", "origin"])
  ).trim();
  if (raw !== remote) fail(409, "請確認 origin 使用單一且不含憑證的完整網址。");
  const refs = await git(repo, ["ls-remote", "--heads", remote]);
  const tips = new Map(
    refs
      .trim()
      .split(/\r?\n/)
      .map((line) => {
        const [id, name] = line.split("\t");
        return [name, id];
      }),
  );
  const base = current.report.base;
  if (
    tips.has(ref) ? tips.get(ref) !== base : ![...tips.values()].includes(base)
  )
    fail(
      409,
      "遠端分支與本輪起點不符。請先核對遠端版本，避免夾帶未審查的提交。",
    );
  // Revalidate after model and network round trips. Never execute generated text.
  const latest = await inspect(repo, taskId);
  validateApproval(body, latest);
  if (latest.report.base !== base) fail(409, "審查起點已改變，請重新核對。");
  try {
    await git(repo, [
      "push",
      "--porcelain",
      "--no-follow-tags",
      "--recurse-submodules=no",
      remote,
      spec,
    ]);
  } catch {
    fail(502, "無法確認推送結果，請先核對遠端提交後再操作。");
  }
  return { pushed: true, head, branch, remote };
}

export function deliveryAPI({
  inspect = inspectRepository,
  git = runGit,
  generate = generateText,
  env = process.env,
} = {}) {
  let pushing = false;
  return async (req, res) => {
    function reply(status, body) {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(body));
    }
    try {
      if (!sameOrigin(req)) fail(403, "請從本機 FocusFlow 開啟。");
      if (req.method !== "POST" || req.url !== "/push")
        fail(404, "找不到指定操作。");
      if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"]))
        fail(415, "請使用 JSON 格式。");
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 64000) fail(413, "內容過長。");
      }
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        fail(400, "JSON 格式錯誤。");
      }
      if (
        !body ||
        typeof body.repo !== "string" ||
        typeof body.taskId !== "string" ||
        typeof body.head !== "string" ||
        !sha.test(body.head)
      )
        fail(400, "請確認工作目錄、任務與版本。");
      if (
        body.confirmed !== true ||
        typeof body.model !== "string" ||
        !body.model.trim()
      )
        fail(400, "請指定 OpenCode 模型並確認推送。");
      if (pushing) fail(409, "推送進行中，請勿重複送出。");
      pushing = true;
      try {
        return reply(200, await push(body, { inspect, git, generate }));
      } finally {
        pushing = false;
      }
    } catch (error) {
      if (error instanceof DeliveryError)
        return reply(error.status, { error: error.message });
      reply(502, { error: "無法核對本機報告或遠端狀態，請確認連線與授權。" });
    }
  };
}

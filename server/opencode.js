import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { promisify } from "node:util";
import { azureWorkItem } from "./azure.js";
import {
  chamberSessions,
  sessionStates,
  chamberModels,
  checkConnections,
} from "./connections.js";

const execute = promisify(execFile);
const modelId = /^\w[\w.-]*\/[\w.:/+@-]+$/;
const agent = "focusflow-text";

// Windows npm installs a .cmd shim. Resolve its native binary so user input
// never reaches a shell, and a timeout stops the actual CLI process.
function executable() {
  if (process.env.OPENCODE_BIN_PATH) return process.env.OPENCODE_BIN_PATH;
  if (process.platform !== "win32") return "opencode";
  for (const dir of process.env.PATH.split(delimiter).filter(Boolean)) {
    const binary = join(dir, "opencode.exe");
    if (existsSync(binary)) return binary;
    const current = join(dir, "node_modules/@opencode/cli/bin/opencode.exe");
    if (existsSync(current)) return current;
    for (const suffix of ["-baseline", ""]) {
      const name = "opencode-windows-" + process.arch + suffix;
      const installed = join(
        dir,
        "node_modules/opencode-ai/node_modules",
        name,
        "bin/opencode.exe",
      );
      if (existsSync(installed)) return installed;
    }
  }
  return "opencode.exe";
}

export async function runCLI(args, prompt = "") {
  const cwd = await mkdtemp(join(tmpdir(), "focusflow-"));
  try {
    const binary = executable();
    const options = {
      cwd,
      windowsHide: true,
      timeout: 20000,
      maxBuffer: 2 ** 20,
      env: {
        ...process.env,
        OPENCODE_AUTO_SHARE: "false",
        OPENCODE_DISABLE_AUTOUPDATE: "1",
        OPENCODE_DISABLE_MODELS_FETCH: "1",
        OPENCODE_DISABLE_PROJECT_CONFIG: "1",
        OPENCODE_DISABLE_CLAUDE_CODE: "1",
        OPENCODE_CONFIG_CONTENT: JSON.stringify({
          share: "disabled",
          agent: {
            [agent]: { mode: "primary", steps: 1, permission: { "*": "deny" } },
          },
        }),
      },
    };
    const result = execute(binary, args, {
      ...options,
      timeout: prompt ? 120000 : 20000,
    });
    result.child.stdin?.on("error", () => {}).end(prompt);
    return (await result).stdout.trim();
  } finally {
    await rmdir(cwd).catch(() => {});
  }
}

export function sameOrigin(req) {
  const { host, origin } = req.headers;
  const remote = req.socket.remoteAddress;
  if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(remote)) return false;
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)) return false;
  if (
    req.headers["sec-fetch-site"] &&
    req.headers["sec-fetch-site"] !== "same-origin"
  )
    return false;
  if (!origin) return req.method === "GET";
  return origin === (req.socket.encrypted ? "https://" : "http://") + host;
}

function answer(output) {
  const parts = [];
  for (const line of output.split(/\r?\n/)) {
    if (!line.startsWith("{")) continue;
    const event = JSON.parse(line);
    if (event.type === "error") throw new Error("generation");
    if (event.type === "text" && typeof event.part?.text === "string")
      parts.push(event.part.text);
  }
  if (!parts.join("").trim()) throw new Error("empty");
  return parts.join("\n").trim();
}

// The CLI's session list is scoped to a project in some releases. Only read
// metadata with a constant query so the UI can link work across projects.
const sessionsSQL =
  "SELECT id, title, directory FROM session WHERE parent_id IS NULL AND time_archived IS NULL ORDER BY time_updated DESC LIMIT 50";

async function isV2(run) {
  const version = (await run(["--version"]))
    .trim()
    .replace(/^(?:opencode )?v?/i, "");
  if (/^2\.\d+\.\d+/.test(version)) return true;
  if (/^1\.(?:[2-9]|\d{2,})\.\d+/.test(version)) return false;
  throw new Error("version");
}

async function listMetadata(key, run) {
  const list = key === "models" ? chamberModels : chamberSessions;
  try {
    return await list();
  } catch {
    if (await isV2(run))
      return list(async (path) =>
        JSON.parse(await run(["api", "--standalone", "GET", path])),
      );
    if (key === "models")
      return (await run(["models"]))
        .split(/\r?\n/)
        .filter((id) => modelId.test(id));
    const rows = JSON.parse(await run(["db", sessionsSQL, "--format", "json"]));
    return rows.map(({ id, title, directory }) => ({ id, title, directory }));
  }
}

export async function generateText(model, prompt, run = runCLI) {
  if (typeof model !== "string" || !modelId.test(model)) throw new Error("model");
  const args = [
    "run",
    ...((await isV2(run)) ? ["--standalone"] : []),
    "--agent",
    agent,
    "--title",
    "FocusFlow",
    "--format",
    "json",
    "--model",
    model,
  ];
  return answer(await run(args, prompt));
}

export function openCodeAPI(run = runCLI) {
  let busy = false;
  let creating = false;
  return async (req, res) => {
    function reply(status, body) {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(body));
    }
    if (!sameOrigin(req))
      return reply(403, { error: "請從本機 FocusFlow 開啟。" });
    if (req.method === "GET" && req.url === "/session-states") {
      try {
        return reply(200, await sessionStates());
      } catch {
        return reply(502, {
          error: "無法讀取 OpenChamber 狀態，請檢查本機 5678、登入及版本。",
        });
      }
    }
    try {
      if (req.method === "GET" && req.url === "/connections")
        return reply(200, await checkConnections(run));
      if (req.method === "GET" && ["/sessions", "/models"].includes(req.url)) {
        const key = req.url.slice(1);
        return reply(200, { [key]: await listMetadata(key, run) });
      }
      if (req.method !== "POST" || !["/generate", "/azure"].includes(req.url))
        return reply(404, { error: "找不到指定操作。" });
      if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"]))
        return reply(415, { error: "請使用 JSON 格式。" });
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 64000)
          return reply(413, { error: "內容過長，請縮短後再試。" });
      }
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return reply(400, { error: "JSON 格式錯誤。" });
      }
      if (req.url === "/azure") {
        const create = body?.action === "create";
        if (create && body.confirmed !== true)
          return reply(400, { error: "請先核對內容及目的地，再確認建立卡片。" });
        if (create && creating)
          return reply(409, { error: "正在建立工作項目，請稍候。" });
        if (create) creating = true;
        try {
          return reply(200, { item: await azureWorkItem(body, run) });
        } catch (error) {
          if ([400, 502].includes(error.status))
            return reply(error.status, { error: error.message });
          throw error;
        } finally {
          if (create) creating = false;
        }
      }
      const { model = "", prompt } = body ?? {};
      if (
        typeof prompt !== "string" ||
        !prompt.trim() ||
        typeof model !== "string" ||
        !modelId.test(model)
      )
        return reply(400, {
          error: "請輸入內容並確認模型格式為 provider/model。",
        });
      if (busy) return reply(409, { error: "OpenCode 正在整理，請稍候。" });
      busy = true;
      try {
        return reply(200, { text: await generateText(model, prompt, run) });
      } finally {
        busy = false;
      }
    } catch (error) {
      const message =
        error.message === "version"
          ? "此整合支援 OpenCode 1.2 起的 1.x 版本及 2.x。"
          : "OpenCode 未能完成操作，請確認 CLI、登入狀態與模型設定。";
      return reply(502, { error: message });
    }
  };
}

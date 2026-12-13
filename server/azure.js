import { spawn } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { isAbsolute, join, dirname, resolve, basename } from "node:path";
import { createInterface } from "node:readline";

class BoardError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const unsupported = () =>
  new BoardError(
    "請使用 OpenCode 內已安裝並啟用的 Azure DevOps 本機 MCP，確認伺服器名稱與集合網址。",
  );
const wrongItem = () =>
  new BoardError(
    "無法核對 Azure 卡號、集合或專案。請在 Board 確認工作項目。",
    502,
  );
const offline = () =>
  new BoardError(
    "無法取得工作項目，請確認 OpenCode、MCP 工具、內網與授權設定。",
    502,
  );
const oneLine = (s, max) =>
  typeof s === "string" &&
  s.trim() &&
  s.length <= max &&
  !/[\x00-\x1f\x7f]/.test(s);
function collection(value) {
  if (!oneLine(value, 1024)) throw unsupported();
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw unsupported();
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    /%2f|%5c/i.test(url.pathname)
  )
    throw unsupported();
  return url.href.replace(/\/+$/, "");
}
export function validateRequest(body) {
  const {
    action,
    project,
    server,
    type,
    title,
    description = "",
    id,
  } = body || {};
  if (
    !["read", "create"].includes(action) ||
    !oneLine(project, 128) ||
    /[\\/?#]/.test(project) ||
    /^\.+$/.test(project.trim()) ||
    typeof server !== "string" ||
    !/^[\w.-]{1,80}$/.test(server)
  )
    throw new BoardError("請檢查 Azure 專案、操作與 MCP 名稱。");
  const request = {
    action,
    project: project.trim(),
    server,
    organization: collection(body.organization),
  };
  if (action === "read") {
    if (
      !/^[1-9]\d{0,9}$/.test(String(id)) ||
      !["string", "number"].includes(typeof id)
    )
      throw new BoardError("請輸入正確的 Azure 工作項目編號。");
    return { ...request, id: Number(id) };
  }
  if (
    !oneLine(type, 128) ||
    !oneLine(title, 255) ||
    typeof description !== "string" ||
    description.length > 16000
  )
    throw new BoardError(
      "請確認工作項目類型、標題（255 字內）與描述（16,000 字內）。",
    );
  return { ...request, type: type.trim(), title: title.trim(), description };
}

function verifiedId(item, { organization, id }) {
  const actual = Number(item?.id);
  if (!Number.isSafeInteger(actual) || actual < 1 || (id && actual !== id))
    throw wrongItem();
  let url;
  try {
    url = new URL(item.url);
  } catch {
    throw wrongItem();
  }
  if (
    url.username ||
    url.password ||
    url.origin !== new URL(organization).origin
  )
    throw wrongItem();
  const full = url.origin + url.pathname;
  const suffix = full.slice(organization.length);
  // The REST link may contain an Azure project GUID before _apis.
  if (
    !full.startsWith(organization) ||
    !/^\/(?:[^/]+\/)?_apis\/wit\/workitems\/[1-9]\d*$/i.test(suffix) ||
    Number(suffix.split("/").at(-1)) !== actual
  )
    throw wrongItem();
  return actual;
}
export function verifiedItem(item, request) {
  const id = verifiedId(item, request);
  const fields = item.fields || {};
  const title = fields["System.Title"],
    state = fields["System.State"],
    project = fields["System.TeamProject"];
  if (
    !oneLine(title, 255) ||
    !oneLine(state, 128) ||
    project !== request.project ||
    (request.action === "create" &&
      (title !== request.title ||
        fields["System.WorkItemType"] !== request.type))
  )
    throw wrongItem();
  return {
    id,
    title,
    state,
    project,
    url:
      request.organization +
      "/" +
      encodeURIComponent(project) +
      "/_workitems/edit/" +
      id,
  };
}

// Only resolve an already installed global package. Never execute npx or a shell.
function officialEntry() {
  const dirs = [
    join(dirname(process.execPath), "node_modules"),
    join(dirname(process.execPath), "../lib/node_modules"),
  ];
  if (process.env.APPDATA)
    dirs.push(join(process.env.APPDATA, "npm/node_modules"));
  for (const dir of dirs) {
    const folder = join(dir, "@azure-devops", "mcp");
    const manifest = join(folder, "package.json");
    if (!existsSync(manifest)) continue;
    const pkg = JSON.parse(readFileSync(manifest, "utf8"));
    if (pkg.name !== "@azure-devops/mcp") continue;
    const bin =
      typeof pkg.bin === "string" ? pkg.bin : Object.values(pkg.bin || {})[0];
    if (bin && !bin.includes("..") && !isAbsolute(bin))
      return join(folder, bin);
  }
  throw unsupported();
}
export function localSettings(config, request, env = process.env) {
  const sources = Array.isArray(config) ? config.map((x) => x.info) : [config];
  let settings;
  for (const doc of sources) {
    const servers = doc?.mcp?.servers ?? doc?.mcp;
    if (servers && Object.hasOwn(servers, request.server))
      settings = servers[request.server];
  }
  if (
    settings?.type !== "local" ||
    settings.disabled ||
    settings.enabled === false ||
    !Array.isArray(settings.command)
  )
    throw unsupported();
  const [program, ...args] = settings.command;
  if (!program || !args.every((a) => typeof a === "string"))
    throw unsupported();
  const pinned = env.FOCUSFLOW_AZURE_MCP_ENTRY;
  const node = /^node(?:\.exe)?$/i.test(basename(program));
  const npx = /^npx(?:\.cmd)?$/i.test(basename(program));
  let entry;
  if (node) {
    entry = args.shift();
    if (!entry || !isAbsolute(entry) || !/\.[mc]?js$/i.test(entry))
      throw unsupported();
  } else if (npx) {
    if (["-y", "--yes"].includes(args[0])) args.shift();
    if (args.shift() !== "@azure-devops/mcp") throw unsupported();
  } else throw unsupported();

  if (pinned) {
    // A custom on-premises adapter must be pinned by the local operator.
    if (
      !node ||
      !isAbsolute(pinned) ||
      resolve(pinned) !== resolve(entry) ||
      collection(env.FOCUSFLOW_AZURE_COLLECTION) !== request.organization
    )
      throw unsupported();
  } else {
    const org = args[0];
    if (
      !org ||
      !/^[a-z0-9][a-z0-9-]*$/i.test(org) ||
      request.organization !== "https://dev.azure.com/" + org
    )
      throw unsupported();
    const installed = officialEntry();
    if (node && resolve(entry) !== resolve(installed)) throw unsupported();
    entry = installed;
  }
  if (!existsSync(entry)) throw unsupported();
  return { args: [entry, ...args], environment: settings.environment || {} };
}

export function itemFields({ title, description }) {
  const fields = [{ name: "System.Title", value: title }];
  if (description)
    fields.push({
      name: "System.Description",
      value: description
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replace(/\r?\n/g, "<br>"),
    });
  return fields;
}

function workItem(result) {
  const content = result?.content?.find((c) => c.type === "text");
  const item = result?.structuredContent ?? JSON.parse(content?.text);
  if (result?.isError || !item || typeof item !== "object") throw offline();
  return item;
}

// Legacy MCP stdio uses one JSON-RPC object per line. Exactly one request is
// outstanding and no server-initiated tools or commands are accepted.
function connect({ args, environment }) {
  const child = spawn(process.execPath, args, {
    env: { ...process.env, ...environment, npm_config_offline: "true" },
    cwd: dirname(args[0]),
    windowsHide: true,
    stdio: ["pipe", "pipe", "ignore"],
  });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  let id = 0,
    pending,
    ended = false;
  function finish(error, result) {
    if (!pending) return;
    clearTimeout(pending.timer);
    if (error) pending.reject(offline());
    else pending.resolve(result);
    pending = null;
  }
  function stop() {
    ended = true;
    finish(true);
  }
  child.once("error", stop);
  child.stdin.once("error", stop);
  lines.once("close", stop);
  lines.once("error", stop);
  lines.on("line", (line) => {
    if (!pending || !line.trim()) return;
    try {
      const message = JSON.parse(line);
      if (message.id === id && !message.method && message.jsonrpc === "2.0")
        finish(message.error, message.result);
    } catch {
      finish(true);
    }
  });
  function write(body) {
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...body }) + "\n");
  }
  function request(method, params) {
    if (ended) throw offline();
    return new Promise((resolve, reject) => {
      pending = {
        resolve,
        reject,
        timer: setTimeout(() => finish(true), 30000),
      };
      write({ method, params, id: ++id });
    });
  }
  return {
    async catalog() {
      const init = await request("initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "FocusFlow", version: "1.0.0" },
      });
      if (!init?.capabilities?.tools) throw unsupported();
      write({ method: "notifications/initialized" });
      const tools = [];
      let cursor;
      for (let page = 0; page < 12; page++) {
        const list = await request("tools/list", cursor ? { cursor } : {});
        tools.push(...list.tools);
        if (!list.nextCursor) return tools;
        cursor = list.nextCursor;
      }
      throw unsupported();
    },
    async call(name, input) {
      return workItem(await request("tools/call", { name, arguments: input }));
    },
    close() {
      lines.close();
      child.stdin.end();
      child.kill();
    },
  };
}

const getName = "wit_get_work_item";
const createName = "wit_create_work_item";
function properties(catalog, name, required) {
  const schema = catalog.find((tool) => tool.name === name)?.inputSchema;
  if (
    !schema?.properties ||
    !required.every((key) => Object.hasOwn(schema.properties, key))
  )
    throw unsupported();
  return schema.properties;
}

export async function azureWorkItem(body, runCLI) {
  const request = validateRequest(body);
  let client,
    submitted = false;
  try {
    const version = (await runCLI(["--version"])).trim();
    const cliArgs = /^(?:opencode )?v?2\./i.test(version)
      ? ["api", "--standalone", "GET", "/api/config"]
      : ["debug", "config"];
    const config = JSON.parse(await runCLI(cliArgs));
    client = connect(localSettings(config, request));
    const tools = await client.catalog();
    const read = properties(tools, getName, ["id"]);
    const { project, type } = request;
    let id = request.id;
    if (request.action === "create") {
      properties(tools, createName, ["project", "workItemType", "fields"]);
      submitted = true;
      const created = await client.call(createName, {
        project,
        workItemType: type,
        fields: itemFields(request),
      });
      id = verifiedId(created, request);
    }
    const item = await client.call(getName, {
      id,
      ...(read.project ? { project } : {}),
    });
    return verifiedItem(item, { ...request, id });
  } catch (error) {
    if (submitted)
      throw new BoardError(
        "開卡結果尚未核對，請先在 Azure Board 尋找該標題，再用卡號連結，避免重複開卡。",
        502,
      );
    throw error instanceof BoardError ? error : offline();
  } finally {
    client?.close();
  }
}

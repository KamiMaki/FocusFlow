const base = "http://127.0.0.1:5678";

class LoginRequired extends Error {}

export async function sessionStates(request = read) {
  const { sessions, complete } = await request("/api/sessions/status");
  if (!sessions || typeof sessions !== "object" || Array.isArray(sessions))
    throw new Error("Invalid snapshot");
  const statuses = Object.create(null);
  for (const [id, value] of Object.entries(sessions)) {
    if (!["idle", "busy", "retry"].includes(value?.status)) continue;
    statuses[id] = {
      status: value.status,
      started: Number.isFinite(value.turnStartedAt)
        ? value.turnStartedAt
        : null,
    };
  }
  return { statuses, complete: complete === true };
}

async function read(path) {
  const response = await fetch(base + path, {
    redirect: "manual",
    signal: AbortSignal.timeout(3000),
  });
  if ([401, 403].includes(response.status)) throw new LoginRequired();
  if (!response.ok) throw new Error("OpenChamber HTTP error");
  return response.json();
}

function version(value) {
  if (typeof value !== "string") return "";
  return (
    /^(?:opencode )?v?(\d+\.\d+\.\d+(?:-[\w.-]+)?)$/i.exec(value.trim())?.[1] ||
    ""
  );
}

async function checkCLI(run) {
  const detected = await run(["--version"])
    .then(version)
    .catch(() => "");
  return {
    ok: !!detected,
    version: detected,
    message: detected
      ? "OpenCode CLI " + detected
      : "無法取得版本，請檢查 OpenCode 安裝路徑。",
  };
}

async function checkChamber() {
  try {
    const health = await read("/health");
    const app = version(health.openchamberVersion);
    if (health.status !== "ok" || !app)
      throw new Error("Invalid health response");
    if (!health.openCodeRunning || !health.isOpenCodeReady)
      return {
        ok: false,
        message: "OpenChamber " + app + " 已啟動，OpenCode 尚未就緒。",
      };
    const backend = version((await read("/api/info")).version);
    if (!backend) throw new Error("Invalid API version");
    return {
      ok: true,
      message: "OpenChamber " + app + " · OpenCode " + backend,
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof LoginRequired
          ? "OpenChamber 需要登入，FocusFlow 無法讀取。"
          : "無法確認 OpenChamber 及 OpenCode API，請檢查本機 5678 埠。",
    };
  }
}

export async function checkConnections(run) {
  const [opencode, openchamber] = await Promise.all([
    checkCLI(run),
    checkChamber(),
  ]);
  return {
    opencode,
    openchamber,
    azure: { ok: false, message: "未測試 Azure DevOps。", server: "" },
  };
}

async function metadata(path, request) {
  const result = await request(path);
  if (!Array.isArray(result?.data))
    throw new Error("Invalid OpenChamber metadata");
  return result.data;
}

export async function chamberSessions(request = read) {
  const sessions = await metadata("/api/session?limit=50", request);
  return sessions
    .filter(
      (s) =>
        typeof s?.id === "string" &&
        typeof s.title === "string" &&
        typeof s.location?.directory === "string" &&
        !s.parentID &&
        s.time?.archived == null,
    )
    .slice(0, 50)
    .map((s) => ({
      id: s.id,
      title: s.title,
      directory: s.location.directory,
    }));
}

export async function chamberModels(request = read) {
  const models = await metadata("/api/model", request);
  const ids = models
    .filter(
      (m) => typeof m?.providerID === "string" && typeof m.modelID === "string",
    )
    .map((m) => m.providerID + "/" + m.modelID)
    .filter((id) => /^\w[\w.-]*\/[\w.:/+@-]+$/.test(id));
  return [...new Set(ids)];
}

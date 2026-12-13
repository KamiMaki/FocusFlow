import { afterEach, expect, it, vi } from "vitest";
import {
  chamberModels,
  chamberSessions,
  checkConnections,
} from "./connections.js";

afterEach(() => vi.unstubAllGlobals());

const health = {
  status: "ok",
  openchamberVersion: "2.10.0",
  openCodeRunning: true,
  isOpenCodeReady: true,
  secret: "private",
};

it("checks only CLI version and loopback OpenChamber health and API version", async () => {
  const run = vi.fn().mockResolvedValue("opencode v2.5.1\n");
  const get = vi
    .fn()
    .mockResolvedValueOnce(Response.json(health))
    .mockResolvedValueOnce(Response.json({ version: "2.5.1" }));
  vi.stubGlobal("fetch", get);
  const result = await checkConnections(run);
  expect(run.mock.calls).toEqual([[["--version"]]]);
  expect(get.mock.calls.map(([url]) => url)).toEqual([
    "http://127.0.0.1:5678/health",
    "http://127.0.0.1:5678/api/info",
  ]);
  for (const [, opts] of get.mock.calls)
    expect(opts).toMatchObject({
      redirect: "manual",
      signal: expect.any(AbortSignal),
    });
  expect(result.opencode).toMatchObject({ ok: true, version: "2.5.1" });
  expect(result.openchamber.ok).toBe(true);
  expect(result.openchamber.message).toContain("2.10.0");
  expect(result.openchamber.message).toContain("2.5.1");
  expect(result.azure.message).toContain("未測試");
  expect(JSON.stringify(result)).not.toContain("private");
});

it.each([
  [() => Response.json({ ...health, isOpenCodeReady: false }), "尚未就緒"],
  [() => new Response("", { status: 403 }), "需要登入"],
  [() => Response.redirect("https://example.invalid"), "5678"],
  [() => Response.json({ status: "ok" }), "5678"],
  [() => Promise.reject(new Error("private")), "5678"],
])(
  "handles an unavailable backend independently",
  async (response, message) => {
    const get = vi.fn(response);
    vi.stubGlobal("fetch", get);
    const result = await checkConnections(async () => "1.2.15");
    expect(result.opencode.ok).toBe(true);
    expect(result.openchamber.ok).toBe(false);
    expect(result.openchamber.message).toContain(message);
    expect(get).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(result)).not.toContain("private");
  },
);

it("suppresses CLI errors and unexpected API output", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json(health))
      .mockResolvedValueOnce(Response.json({ version: "private" })),
  );
  const result = await checkConnections(async () => {
    throw new Error("private");
  });
  expect(result.opencode.ok).toBe(false);
  expect(result.openchamber.ok).toBe(false);
  expect(JSON.stringify(result)).not.toContain("private");
});

it("lists only top-level, unarchived sessions and omits nested details", async () => {
  const session = {
    id: "ses_a",
    title: "Example",
    location: { directory: "/app" },
    secret: "private",
  };
  const get = vi
    .fn()
    .mockResolvedValue(
      Response.json({
        data: [
          session,
          { ...session, parentID: "ses_a" },
          { ...session, time: { archived: 123 } },
          null,
          {},
        ],
      }),
    );
  vi.stubGlobal("fetch", get);
  expect(await chamberSessions()).toEqual([
    { id: "ses_a", title: "Example", directory: "/app" },
  ]);
  expect(get.mock.calls[0][0]).toBe(
    "http://127.0.0.1:5678/api/session?limit=50",
  );
});

it("returns unique model references without settings", async () => {
  const model = {
    providerID: "local",
    modelID: "chat:v1",
    settings: "private",
  };
  const get = vi
    .fn()
    .mockResolvedValue(
      Response.json({
        data: [model, model, { ...model, modelID: "bad model" }, null, {}],
      }),
    );
  vi.stubGlobal("fetch", get);
  expect(await chamberModels()).toEqual(["local/chat:v1"]);
  expect(get.mock.calls[0][0]).toBe("http://127.0.0.1:5678/api/model");
});

it("distinguishes missing metadata from an empty list", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({})),
  );
  await expect(chamberSessions()).rejects.toThrow();
  await expect(chamberModels()).rejects.toThrow();
});

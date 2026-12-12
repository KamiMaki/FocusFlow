import { createServer } from "node:http";
import { once } from "node:events";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { openCodeAPI } from "./opencode.js";

const run = vi.fn();
let server, origin;
beforeEach(async () => {
  run.mockReset();
  server = createServer(openCodeAPI(run)).listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = "http://127.0.0.1:" + server.address().port;
});
afterEach(() => server.close());
const model = "provider/model";
const prompt = "整理今天的工作";
const generate = (body, headers) =>
  fetch(origin + "/generate", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

it("requires an explicit model, even when called outside the settings UI", async () => {
  expect((await generate({ prompt })).status).toBe(400);
  expect((await generate({ prompt, model: "--flag/model" })).status).toBe(400);
  expect(run).not.toHaveBeenCalled();
});

it("blocks cross-origin requests, invalid inputs and oversized prompts before calling the CLI", async () => {
  expect(
    (await generate({ model, prompt }, { origin: "https://example.com" }))
      .status,
  ).toBe(403);
  expect(
    (await generate({ model, prompt }, { "Content-Type": "text/plain" }))
      .status,
  ).toBe(415);
  expect((await generate({ model: "--agent build", prompt })).status).toBe(400);
  expect((await generate({ model, prompt: "a".repeat(64000) })).status).toBe(
    413,
  );
  expect(run).not.toHaveBeenCalled();
});

it("only exposes model IDs and session metadata", async () => {
  run.mockResolvedValueOnce("warning\r\nprovider/model\r\nfoo/test:7b");
  expect(await (await fetch(origin + "/models")).json()).toEqual({
    models: [model, "foo/test:7b"],
  });
  const session = { id: "ses_123", title: "Demo", directory: "/work" };
  run.mockResolvedValueOnce(
    JSON.stringify([{ ...session, messages: ["private"] }]),
  );
  expect(await (await fetch(origin + "/sessions")).json()).toEqual({
    sessions: [session],
  });
});

it("keeps the input off the command line and only returns text events", async () => {
  run.mockResolvedValueOnce(
    [
      { type: "reasoning", part: { text: "internal" } },
      { type: "text", part: { text: "完成" } },
      { type: "text", part: { text: "回顧" } },
    ]
      .map((e) => JSON.stringify(e))
      .join("\n"),
  );
  expect(await (await generate({ model, prompt })).json()).toEqual({
    text: "完成\n回顧",
  });
  const [args, stdin] = run.mock.calls[0];
  expect(args).not.toContain(prompt);
  expect(args).toContain(model);
  expect(stdin).toBe(prompt);
});

it("redacts CLI failures and allows retries", async () => {
  run
    .mockRejectedValueOnce(new Error("private"))
    .mockResolvedValueOnce('{"type":"error"}');
  const response = await generate({ model, prompt });
  expect(response.status).toBe(502);
  expect(await response.text()).not.toContain("private");
  expect((await generate({ model, prompt })).status).toBe(502);
  expect(run).toHaveBeenCalledTimes(2);
});

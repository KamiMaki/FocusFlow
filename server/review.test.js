import { once } from "node:events";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { reviewAPI, inspect } from "./review.js";

const taskId = "card-124";
let repo, server, origin, report, dir, file;
const git = (...args) =>
  execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
async function commit(title, content) {
  await writeFile(join(repo, "測試 file.txt"), content);
  git("add", "測試 file.txt");
  git(
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "user.name=demo",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    title,
  );
  return git("rev-parse", "HEAD");
}
const save = (data) => writeFile(file, JSON.stringify(data));
const post = (path, body = {}, headers = {}) =>
  fetch(origin + path, {
    method: "POST",
    headers: { origin, "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ repo, taskId, ...body }),
  });
beforeAll(async () => {
  repo = await mkdtemp(join(tmpdir(), "focusflow review "));
  git("init", "-q", "--initial-branch=feature/test");
  git("config", "core.hooksPath", ".disabled-hooks");
  git(
    "remote",
    "add",
    "origin",
    "https://alice:secret@host.invalid/team/repo?token=private",
  );
  await writeFile(join(repo, ".git", "info", "exclude"), ".focusflow/\n");
  const base = await commit("base", "before\n");
  const one = await commit("feature", "after\n");
  const two = await commit("fix", "after\nmore\n");
  dir = join(repo, ".focusflow", "reviews", taskId);
  await mkdir(dir, { recursive: true });
  file = join(dir, "cycle.json");
  report = {
    version: 1,
    taskId,
    base,
    summary: "整理內容",
    why: "方便閱讀",
    tests: [{ name: "範例", result: "passed" }],
    risks: [],
    units: [one, two].map((sha, index) => ({
      sha,
      title: "步驟 " + index,
      what: "更新文字",
      why: "更容易懂",
      focus: ["測試 file.txt"],
    })),
  };
  await save(report);
  server = createServer(reviewAPI()).listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = "http://127.0.0.1:" + server.address().port;
}, 20000);
afterAll(async () => {
  server?.close();
  if (repo) await rm(repo, { recursive: true, force: true, maxRetries: 3 });
});

it("reads a real linear cycle and hides remote credentials", async () => {
  const response = await post("/inspect");
  expect(response.status).toBe(200);
  const {
    units: [one, two],
  } = report;
  expect(await response.json()).toEqual({
    report,
    publishedAt: (await stat(file)).mtimeMs,
    branch: "feature/test",
    head: two.sha,
    clean: true,
    remote: "https://host.invalid/team/repo",
    filesBySha: {
      [one.sha]: [{ path: "測試 file.txt", added: 1, removed: 1 }],
      [two.sha]: [{ path: "測試 file.txt", added: 1, removed: 0 }],
    },
  });
});
it("returns only the requested Git patch with no text supplied by the AI", async () => {
  const response = await post("/diff", { sha: report.units[0].sha });
  expect(response.status).toBe(200);
  const { diff } = await response.json();
  expect(diff).toContain("-before\n+after");
  expect(diff).not.toContain("+more");
  expect((await post("/diff", { sha: report.base })).status).toBe(400);
  expect((await post("/diff", { sha: "--output=elsewhere" })).status).toBe(400);
});
it("returns only the fixed HTML artifact as JSON, tolerates UTF8 BOM and refuses excess size", async () => {
  const path = join(dir, "review.html");
  expect((await post("/html")).status).toBe(404);
  await writeFile(path, "\uFEFF<h1>成功</h1>");
  const response = await post("/html", { file: "../../other.html" });
  expect(response.headers.get("content-type")).toMatch(/application\/json/);
  expect(await response.json()).toEqual({ html: "<h1>成功</h1>" });
  await writeFile(path, "x".repeat(2 * 1024 * 1024 + 1));
  expect((await post("/html")).status).toBe(413);
});
it("blocks cross-origin, non-JSON, oversized and invalid repository requests", async () => {
  expect(
    (await post("/inspect", {}, { origin: "https://elsewhere.invalid" }))
      .status,
  ).toBe(403);
  expect(
    (await post("/inspect", {}, { "Content-Type": "text/plain" })).status,
  ).toBe(415);
  expect((await post("/inspect", { taskId: "x".repeat(17000) })).status).toBe(
    413,
  );
  for (const body of [
    { repo: dir },
    { repo: "." },
    { taskId: "../unused" },
    { taskId: ".." },
  ])
    expect((await post("/inspect", body)).status).toBe(400);
  expect((await post("/inspect", { taskId: "missing" })).status).toBe(404);
});
it("rejects linked review folders", async () => {
  const { symlink } = await import("node:fs/promises");
  await symlink(dir, join(repo, ".focusflow", "reviews", "linked"), "junction");
  expect((await post("/html", { taskId: "linked" })).status).toBe(400);
});
it("fails closed on missing explanations, invalid evidence, mismatched files and omitted commits", async () => {
  const [one, two] = report.units;
  try {
    for (const invalid of [
      { why: " " },
      { units: [] },
      { taskId: "different" },
      { risks: null },
      { tests: [] },
      { units: [{ ...one, what: "" }] },
      { units: [{ ...one, sha: "--stat" }] },
      { units: [{ ...one, focus: ["untouched.js"] }] },
    ]) {
      await save({ ...report, ...invalid });
      await expect(inspect(repo, taskId)).rejects.toMatchObject({
        status: 422,
      });
    }
    for (const units of [[two], [two, one], [one, one]]) {
      await save({ ...report, units });
      await expect(inspect(repo, taskId)).rejects.toMatchObject({
        status: 409,
      });
    }
    await writeFile(file, "{broken");
    await expect(inspect(repo, taskId)).rejects.toMatchObject({ status: 422 });
  } finally {
    await save(report);
  }
}, 20000);
it("distinguishes historical reports from HEAD and detects unrelated working changes", async () => {
  const old = { ...report, units: [report.units[0]] };
  const pending = join(repo, "pending.txt");
  try {
    await save(old);
    await writeFile(pending, "not committed");
    expect(await inspect(repo, taskId)).toMatchObject({
      clean: false,
      report: old,
      head: report.units[1].sha,
    });
  } finally {
    await save(report);
    await rm(pending, { force: true });
  }
}, 10000);

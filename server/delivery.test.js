import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { deliveryAPI } from "./delivery.js";

const base = "a".repeat(40),
  first = "b".repeat(40),
  head = "c".repeat(40);
const branch = "feature/items",
  remote = "https://git.intra/team/service.git";
const review = {
  head,
  branch,
  remote,
  clean: true,
  report: {
    base,
    units: [{ sha: first }, { sha: head }],
    tests: [{ name: "vitest", result: "passed" }],
  },
};
const body = {
  reportDigest: createHash("sha256")
    .update(JSON.stringify(review.report))
    .digest("hex"),
  repo: "C:/work/service",
  taskId: "ff-124",
  model: "team/code",
  head,
  branch,
  remote,
  confirmed: true,
  approved: [first, head],
};
const command = "git push origin " + head + ":refs/heads/" + branch;
const saved = {
  id: body.taskId,
  project: "Orders",
  review: {
    head,
    branch,
    remote,
    repo: body.repo,
    reportKey: JSON.stringify(review.report),
    acceptedAt: 123456,
    approved: [head, first],
  },
};
const workspace = { tasks: [saved], projectRepos: { Orders: body.repo } };
const readWorkspace = vi.fn();
it("checks the saved project binding and acceptance before trusting the client", async () => {
  for (const change of [
    { repo: "C:/other" },
    { project: "Other" },
    { id: "other" },
    { review: null },
    ...[
      { acceptedAt: null },
      { approved: [head] },
      { reportKey: "{}" },
      { repo: "C:/other" },
      { head: first },
      { branch: "other" },
      { remote: "https://other" },
    ].map((v) => ({ review: { ...saved.review, ...v } })),
  ]) {
    readWorkspace.mockReturnValueOnce({
      ...workspace,
      tasks: [{ ...saved, ...change }],
    });
    expect((await post()).status).toBe(409);
  }
  expect(inspect).not.toHaveBeenCalled();
  expect(generate).not.toHaveBeenCalled();
  expect(git).not.toHaveBeenCalled();
});
it("stops before contacting origin when approval is revoked during generation", async () => {
  generate.mockImplementationOnce(async () => {
    readWorkspace.mockReturnValue({ ...workspace, tasks: [] });
    return command;
  });
  expect((await post()).status).toBe(409);
  expect(git).not.toHaveBeenCalled();
});
it("checks saved approval again immediately before push", async () => {
  readWorkspace.mockReturnValue({ tasks: [{ ...saved, repo: body.repo }] });
  git.mockImplementation(async (_repo, args) => {
    if (args[0] === "remote") return remote;
    readWorkspace.mockReturnValue({ ...workspace, tasks: [] });
    return base + "\trefs/heads/" + branch;
  });
  expect((await post()).status).toBe(409);
  expect(git.mock.calls.some(([, args]) => args[0] === "push")).toBe(false);
});
it("requires renewed approval if the report changed after requesting a command", async () => {
  inspect.mockResolvedValueOnce(review).mockResolvedValueOnce({
    ...review,
    report: { ...review.report, why: "changed" },
  });
  expect((await post()).status).toBe(409);
  expect(git.mock.calls.some(([, args]) => args[0] === "push")).toBe(false);
});
const inspect = vi.fn(),
  git = vi.fn(),
  generate = vi.fn();
let server, origin;
beforeEach(async () => {
  readWorkspace.mockReset().mockReturnValue(workspace);
  inspect.mockReset().mockResolvedValue(review);
  generate.mockReset().mockResolvedValue(command);
  git
    .mockReset()
    .mockImplementation(async (_repo, args) =>
      args[0] === "remote" ? remote : base + "\trefs/heads/" + branch,
    );
  server = createServer(
    deliveryAPI({ inspect, git, generate, env: {}, readWorkspace }),
  ).listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = "http://127.0.0.1:" + server.address().port;
});
afterEach(() => server.close());
const post = (data = {}, from = origin) =>
  fetch(origin + "/push", {
    method: "POST",
    headers: { origin: from, "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, ...data }),
  });
it("rejects cross-site requests, implicit approval and an omitted commit before contacting Git", async () => {
  expect((await post({}, "http://example.com")).status).toBe(403);
  expect((await post({ confirmed: false })).status).toBe(400);
  expect((await post({ approved: [head] })).status).toBe(409);
  expect(git).not.toHaveBeenCalled();
  expect(generate).not.toHaveBeenCalled();
});
it("runs one non-force push for an explicitly approved SHA, without passing model output to a shell", async () => {
  const response = await post();
  expect(await response.json()).toEqual({ pushed: true, head, branch, remote });
  expect(inspect).toHaveBeenCalledTimes(2);
  expect(generate).toHaveBeenCalledWith(
    body.model,
    expect.stringContaining(head),
  );
  expect(git).toHaveBeenLastCalledWith(body.repo, [
    "push",
    "--porcelain",
    "--no-follow-tags",
    "--recurse-submodules=no",
    remote,
    head + ":refs/heads/" + branch,
  ]);
});
it("refuses extra model commands, changed state, non-clean worktrees and protected branches", async () => {
  generate.mockResolvedValueOnce(command + " --force");
  expect((await post()).status).toBe(409);
  inspect
    .mockResolvedValueOnce(review)
    .mockResolvedValueOnce({ ...review, head: first });
  expect((await post()).status).toBe(409);
  for (const change of [
    { clean: false },
    { branch: "main" },
    { remote: "file:///repo" },
    { branch: "x:refs/heads/main" },
    { report: { ...review.report, tests: [{ result: "failed" }] } },
  ]) {
    inspect.mockResolvedValueOnce({ ...review, ...change });
    expect((await post(change)).status).toBe(409);
  }
  expect(git.mock.calls.some(([, args]) => args[0] === "push")).toBe(false);
});
it("requires the reviewed base on origin and protects against concurrent submissions", async () => {
  git
    .mockResolvedValueOnce(remote)
    .mockResolvedValueOnce(
      base + "\trefs/heads/main\n" + first + "\trefs/heads/" + branch,
    );
  expect((await post()).status).toBe(409);
  git.mockResolvedValueOnce(remote).mockResolvedValueOnce("");
  expect((await post()).status).toBe(409);
  let resolveModel;
  generate.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveModel = resolve;
      }),
  );
  const active = post();
  await vi.waitFor(() => expect(resolveModel).toBeTypeOf("function"));
  expect((await post()).status).toBe(409);
  resolveModel(command);
  expect((await active).status).toBe(200);
  expect(git.mock.calls.filter(([, args]) => args[0] === "push")).toHaveLength(
    1,
  );
});
it("rejects an origin containing credentials even when its UI preview was redacted", async () => {
  git.mockImplementation(async (_repo, args) =>
    args[0] === "remote"
      ? "https://name:token@git.intra/team/service.git"
      : base + "\trefs/heads/" + branch,
  );
  expect((await post()).status).toBe(409);
  expect(git.mock.calls.some(([, args]) => args[0] === "push")).toBe(false);
});
it("reports local tracking as disabled without reading a repository or invoking the CLI", async () => {
  const response = await fetch(origin + "/ci", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify({ repo: body.repo, taskId: body.taskId, head }),
  });
  expect(await response.json()).toMatchObject({ state: "disabled", head });
  expect(inspect).not.toHaveBeenCalled();
  expect(git).not.toHaveBeenCalled();
  expect(generate).not.toHaveBeenCalled();
});

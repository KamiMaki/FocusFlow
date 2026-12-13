import { it, expect, vi } from "vitest";
import { checkArrival, waitLabel, waitingReports } from "./arrival.js";

const task = {
  id: "alpha",
  project: "Shop",
  cycle: { entries: [{ stage: "waiting", at: 1000 }] },
};
const data = { projectRepos: { Shop: "D:/shop" }, tasks: [task] };
const request = waitingReports(data)[0];
const report = {
  head: "abc",
  publishedAt: 1100,
  report: { taskId: "alpha", units: [{ sha: "abc" }] },
};

it("accepts only matching submissions published after this handoff", async () => {
  const read = vi.fn(async () => report);
  expect(await checkArrival(request, () => data, read)).toEqual({
    kind: "ready",
    action: {
      type: "reviewReady",
      id: "alpha",
      head: "abc",
      at: 1100,
      repo: "D:/shop",
    },
  });
  expect(read).toHaveBeenCalledWith("review/inspect", {
    repo: "D:/shop",
    taskId: "alpha",
  });
  for (const patch of [
    { head: "moved" },
    { publishedAt: 990 },
    { report: { ...report.report, taskId: "other" } },
  ]) {
    expect(
      (
        await checkArrival(
          request,
          () => data,
          async () => ({ ...report, ...patch }),
        )
      ).kind,
    ).toBe("stale");
  }
});

it("drops responses if the task is switched, deleted, re-bound, handed off again or already received", async () => {
  for (const patch of [
    { done: true },
    { repo: "D:/other" },
    { cycle: { entries: [{ stage: "waiting", at: 1050 }] } },
    { cycle: { entries: [{ stage: "code", at: 1020 }] } },
    { reviewReady: { head: "abc", repo: request.repo } },
  ]) {
    const result = await checkArrival(
      request,
      () => ({ ...data, tasks: [{ ...task, ...patch }] }),
      async () => report,
    );
    expect(result.kind).toBe("discard");
  }
  expect(
    (
      await checkArrival(
        request,
        () => ({ ...data, tasks: [] }),
        async () => report,
      )
    ).kind,
  ).toBe("discard");
  expect(
    (
      await checkArrival(
        request,
        () => ({
          ...data,
          tasks: [{ ...task, review: { returnedHead: "abc" } }],
        }),
        async () => report,
      )
    ).kind,
  ).toBe("stale");
});

it("distinguishes pending, invalid and unavailable checks", async () => {
  const error = (code) => async () => {
    throw Object.assign(new Error("private payload"), { status: code });
  };
  for (const [code, kind] of [
    [404, "waiting"],
    [409, "invalid"],
    [422, "invalid"],
    [400, "binding"],
    [500, "offline"],
    [undefined, "offline"],
  ]) {
    expect(await checkArrival(request, () => data, error(code))).toEqual({
      kind,
    });
  }
  expect(waitingReports({ ...data, projectRepos: {} })).toEqual([]);
});

it("formats elapsed time without a distracting live second counter", () => {
  expect(waitLabel(60000, 59999)).toBe("剛剛");
  expect(waitLabel(1000, 61000)).toBe("1 分鐘前");
  expect(waitLabel(1000, 3661000)).toBe("1 小時前");
  expect(waitLabel(1000, 86401000)).toBe("1 天前");
});

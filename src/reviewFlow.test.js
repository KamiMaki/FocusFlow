import { expect, it } from "vitest";
import {
  reviewState,
  reviewProgress,
  splitDiff,
  repoFor,
} from "./reviewFlow.js";
const context = {
  repo: "D:/repo",
  head: "b",
  branch: "feature/report",
  remote: "example",
  clean: true,
  report: {
    base: "x",
    units: [{ sha: "a" }, { sha: "b" }],
    tests: [{ result: "passed" }],
  },
};
it("binds signoff to an exact review and target, and counts only actual units", () => {
  const initial = reviewState({}, context);
  const first = { ...initial, approved: ["a", "unknown"] };
  expect(reviewProgress(first, context).complete).toBe(false);
  const all = { ...initial, approved: ["a", "b"], acceptedAt: 5 };
  expect(reviewProgress(all, context).releasable).toBe(true);
  for (const patch of [
    { branch: "other" },
    { head: "c" },
    { repo: "other" },
    { remote: "other" },
    { report: { ...context.report, why: "changed" } },
  ]) {
    const changed = { ...context, ...patch };
    expect(reviewState(all, changed).approved).toEqual([]);
    expect(reviewProgress(all, changed).releasable).toBe(false);
  }
  expect(reviewProgress(all, { ...context, clean: false }).releasable).toBe(
    false,
  );
  expect(repoFor({ projectRepos: { A: "repo" } }, { project: "A" })).toBe(
    "repo",
  );
});
it("keeps patch context, added lines and file boundaries intact", () => {
  const patch =
    "diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -1 +1 @@\n-old\n+new\ndiff --git a/b b/b\nBinary files differ\n";
  const parts = splitDiff(patch);
  expect(parts.length).toBe(2);
  expect(parts.join("")).toBe(patch);
});

it("numbers both sides of the diff and keeps line content that resembles file headers", async () => {
  const { diffRows } = await import("./reviewFlow.js");
  expect(
    diffRows(
      "diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -4,2 +8,2 @@\n line\n---foo\n+++bar\n",
    ).slice(1),
  ).toEqual([
    { before: 4, after: 8, kind: " ", text: "line" },
    { before: 5, after: null, kind: "-", text: "--foo" },
    { before: null, after: 9, kind: "+", text: "++bar" },
  ]);
});

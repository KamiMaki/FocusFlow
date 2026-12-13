import { it, expect } from "vitest";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
const tool = resolve(".opencode/skills/focusflow-review/scripts/publish.mjs");
it("publishes one verified explanation per real commit and escapes HTML", () => {
  const cwd = mkdtempSync(join(tmpdir(), "ff-publish-"));
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@localhost",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd },
    )
      .toString()
      .trim();
  try {
    git("init", "-q");
    git("commit", "--allow-empty", "-qm", "initial");
    const base = git("rev-parse", "HEAD");
    writeFileSync(join(cwd, "a.txt"), "new");
    git("add", "a.txt");
    git("commit", "-qm", "one");
    const sha = git("rev-parse", "HEAD");
    const run = (report) =>
      execFileSync(process.execPath, [tool, "FF-1"], {
        cwd,
        input: JSON.stringify(report),
        stdio: ["pipe", "pipe", "pipe"],
      });
    const draft = {
      version: 1,
      taskId: "FF-1",
      base,
      summary: "<script>test</script>",
      why: "避免重複",
      tests: [{ name: "check", result: "passed" }],
      risks: [],
      units: [],
    };
    const folder = join(cwd, ".focusflow/reviews/FF-1");
    expect(() => run(draft)).toThrow();
    expect(existsSync(folder)).toBe(false);
    draft.units.push({
      sha,
      title: "去重",
      what: "加上檢查",
      why: "避免重送",
      focus: ["a.txt"],
    });
    run(draft);
    expect(
      JSON.parse(readFileSync(join(folder, "cycle.json"), "utf8")),
    ).toEqual(draft);
    expect(readFileSync(join(folder, "review.html"), "utf8")).toContain(
      "&lt;script&gt;",
    );
    expect(() =>
      run({ ...draft, units: [{ ...draft.units[0], why: "" }] }),
    ).toThrow();
    expect(() =>
      run({ ...draft, units: [{ ...draft.units[0], focus: ["x"] }] }),
    ).toThrow();
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

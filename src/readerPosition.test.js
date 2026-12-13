import { it, expect } from "vitest";
import { openReader, readerNavigation } from "./readerPosition.js";

const context = {
  repo: "repo",
  branch: "dev",
  head: "h",
  remote: "remote",
  report: {
    taskId: "t",
    summary: "sensitive",
    units: [{ sha: "one" }, { sha: "two" }],
  },
};
function storage() {
  const values = new Map();
  return {
    getItem: (k) => values.get(k),
    setItem: (k, v) => values.set(k, v),
    values,
  };
}
it("resumes each unit at its own position without storing code or report text", async () => {
  const tab = storage();
  const reader = await openReader(context, tab);
  reader.save("one", {
    y: 320,
    wrap: true,
    files: [{ open: false, x: 400, y: 22, raw: false, path: "private" }],
  });
  reader.save("two", { y: 50, wrap: false, files: [] });
  const restored = await openReader(context, tab);
  expect(restored.current).toBe("two");
  expect(restored.position("one")).toEqual({
    y: 320,
    wrap: true,
    files: [{ open: false, x: 400, y: 22, raw: false }],
  });
  expect(JSON.stringify([...tab.values])).not.toMatch(/private|sensitive/);
  for (const patch of [
    { repo: "another" },
    { branch: "another" },
    { head: "new" },
    { remote: "other" },
    { report: { ...context.report, summary: "new" } },
    { report: { ...context.report, taskId: "new" } },
  ]) {
    const fresh = await openReader({ ...context, ...patch }, tab);
    expect(fresh.current).toBeUndefined();
    expect(fresh.position("one").files).toEqual([]);
  }
});
it("keeps the reader usable when tab storage is unavailable or malformed", async () => {
  for (const tab of [
    {
      getItem() {
        throw new Error();
      },
      setItem() {
        throw new Error();
      },
    },
    { getItem: () => "{", setItem() {} },
  ]) {
    const r = await openReader(context, tab);
    expect(r.current).toBeUndefined();
    r.save("one", { y: 9 });
    expect(r.position("one").y).toBe(9);
  }
});
it("only handles explicit shortcuts outside editing, composition and modal interactions", () => {
  const key = { key: "ArrowDown", altKey: true };
  expect(readerNavigation(key)).toBe(1);
  expect(readerNavigation({ ...key, key: "ArrowUp" })).toBe(-1);
  for (const patch of [
    { ctrlKey: true },
    { altKey: false },
    { metaKey: true },
    { isComposing: true },
    { repeat: true },
    { key: "Enter" },
    { shiftKey: true },
    { defaultPrevented: true },
    { target: { closest: () => true } },
  ]) {
    expect(readerNavigation({ ...key, ...patch })).toBe(0);
  }
});

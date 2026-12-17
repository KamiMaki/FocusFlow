import { it, expect } from "vitest";
import { operations } from "./operations.js";
import { sessionStates } from "../server/connections.js";
it("only relays supported states and timestamps from local OpenChamber", async () => {
  const data = await sessionStates(async (path) => {
    expect(path).toBe("/api/sessions/status");
    return {
      sessions: {
        s: { status: "busy", metadata: "hidden", turnStartedAt: 5 },
        bad: { status: "new" },
      },
      complete: false,
    };
  });
  expect(data).toEqual({
    statuses: { s: { status: "busy", started: 5 } },
    complete: false,
  });
  await expect(sessionStates(async () => ({}))).rejects.toThrow();
});
it("groups active and waiting work, separating idle sessions from review readiness", () => {
  const data = {
    projects: ["A"],
    currentId: "a",
    tasks: [
      { id: "a", project: "A" },
      {
        id: "b",
        project: "A",
        session: { id: "s" },
        cycle: { entries: [{ stage: "waiting", at: 1 }] },
      },
      { id: "c", project: "A", later: { person: "Jim", until: 12 } },
      {
        id: "d",
        project: "A",
        done: true,
        delivery: { ci: { state: "running" } },
      },
      { id: "e", project: "A" },
      { id: "f", project: "A", done: true },
    ],
    history: [],
  };
  const [group] = operations(data, 10, { s: { status: "idle" } });
  expect(group.rows.map((r) => r.label).sort()).toEqual(
    ["目前任務", "等待 AI 開發", "等 Jim 回覆", "CI 執行中"].sort(),
  );
  expect(group.rows.find((r) => r.task.id === "b").state).toBe("閒置");
  expect(
    operations(data, 10, {})[0].rows.find((r) => r.task.id === "b").state,
  ).toBe("狀態未知");
});
it("uses follow-up alerts and keeps canceled builds visible after completion", () => {
  const data = {
    projects: ["A"],
    history: [],
    tasks: [
      { id: "later", later: { person: "Jim", until: 1, alertAt: 5000000 } },
      { id: "dismissed", later: { person: "Kim", until: 1, dismissedAt: 2 } },
      { id: "ai", cycle: { entries: [{ stage: "waiting", at: 1 }] } },
      { id: "ci", done: true, delivery: { ci: { state: "canceled" } } },
    ].map((t) => ({ ...t, project: "A" })),
  };
  const rows = operations(data, 4000000)[0].rows;
  expect(
    rows
      .filter((r) => r.attention)
      .map((r) => r.task.id)
      .sort(),
  ).toEqual(["ai", "ci"]);
  expect(rows.find((r) => r.task.id === "later").until).toBe(5000000);
  expect(rows.find((r) => r.task.id === "dismissed").until).toBeNull();
  expect(
    operations(data, 5000000)[0].rows.find((r) => r.task.id === "later")
      .attention,
  ).toBe(true);
});

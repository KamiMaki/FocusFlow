import { it, expect } from "vitest";
import { evidence, calibration, findEvidence } from "./experience.js";
import { experience } from "./thinking.js";
const sample = {
  id: "a",
  title: "付款重試",
  project: "訂單",
  kind: "工作",
  tags: ["API"],
  done: true,
  review: { acceptedAt: 1 },
  reviewHistory: [{ returnedHead: "sha", feedback: "缺少測試" }],
  estimateMin: 25,
  confirmedPlanId: "p",
  planVersions: [{ id: "p", text: "寫規格", estimateMin: 20 }],
  cycle: {
    entries: [
      { stage: "code", focusSec: 600, endFocusSec: 1200 },
      { stage: "waiting", focusSec: 1200, endFocusSec: 1200 },
    ],
  },
  adjust: "記得測試",
  totalSec: 1200,
};
const data = {
  tasks: [sample],
  history: [{ tasks: [{ ...sample, totalSec: 600, done: false }] }],
};
it("adds daily seconds but only reads the latest plan, review and return", () => {
  const rows = evidence(data);
  expect(rows).toMatchObject([
    { minutes: 30, estimated: 20, reviewMin: 10, returns: ["缺少測試"] },
  ]);
  expect(findEvidence(rows, "訂單", "API 測試 寫規格")).toHaveLength(1);
  expect(findEvidence(rows, "會員", "付款")).toHaveLength(0);
});
it("calibrates confirmed plans only with 3 samples and excludes inferred budgets", () => {
  const rows = evidence({
    tasks: [
      sample,
      { ...sample, id: "b" },
      { ...sample, id: "c", confirmedPlanId: null },
      { ...sample, id: "d", done: false },
    ],
    history: [],
  });
  expect(calibration(rows).ratio).toBeNull();
  expect(calibration(rows).count).toBe(2);
  const memory = experience(
    {
      tasks: ["a", "b", "c"].map((id) => ({ ...sample, id, totalSec: 1800 })),
      history: [],
    },
    { ...sample, id: "new" },
  );
  expect(memory.calibration).toMatchObject({
    count: 3,
    ratio: 1.5,
    returned: 3,
  });
});

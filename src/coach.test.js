import { it, expect } from "vitest";
import { coach } from "./coach.js";
import { discuss } from "./thinking.js";
import { normalizeData, transition } from "./model.js";
const task = {
  id: "x",
  title: "送出付款",
  questionDraft: "還沒寫完",
  confirmedPlanId: "v",
  planVersions: [{ id: "v", text: "舊計畫" }],
  thoughts: [{ id: "t", question: "測試", answer: "私人對話" }],
};
const memory = {
  median: 60,
  p80: 95,
  cases: Array(10).fill({ lesson: "秘密案例" }),
};
const assess = (estimate, share = false) =>
  coach(task, memory, "本次草稿", estimate, share);
it("compares focus to typical cases, allows longer reviews up to P80 and does not extrapolate sparse history", () => {
  expect(assess(30).status).toBe("估時偏短");
  expect(assess(95).status).toBe("接近過往投入");
  expect(assess(96).status).toBe("建議檢查範圍");
  expect(assess(0).valid).toBe(false);
  expect(assess(481).valid).toBe(false);
  expect(assess("").status).toBe("尚未估時");
  expect(
    coach(task, { median: null, p80: null, cases: [] }, "草稿", 25, true)
      .status,
  ).toBe("累積案例中");
});
it("only sends aggregate metrics when opted in and preserves unrelated drafts", async () => {
  const advice = assess(30, true);
  expect(assess(30).prompt).not.toContain("median");
  expect(advice.prompt).toContain('"median":60');
  expect(advice.prompt).toContain("本次草稿");
  expect(advice.prompt).not.toMatch(/私人對話|秘密案例|舊計畫|還沒寫完/);
  let state = normalizeData(
    { tasks: [task], settings: { model: "test/mock" } },
    Date.now(),
  );
  const send = (a) => (state = transition(state, a, Date.now()));
  let payload;
  await discuss(
    send,
    async (_, body) => {
      payload = body;
      return { text: "先拆成兩次" };
    },
    task.id,
    advice.question,
    undefined,
    advice.prompt,
  );
  expect(payload).toEqual({ prompt: advice.prompt, model: "test/mock" });
  expect(state.tasks[0].questionDraft).toBe("還沒寫完");
  expect(state.tasks[0].thoughts.at(-1).answer).toBe("先拆成兩次");
});

it("keeps calibration hints local and only offers a ratio from confirmed cases", () => {
  const learned = {
    ...memory,
    calibration: { ratio: 1.5, count: 3, returned: 2 },
  };
  const advice = coach(task, learned, "草稿", 40, true);
  expect(advice.calibrated).toBe(60);
  expect(advice.prompt).not.toContain("ratio");
  expect(assess(60).calibrated).toBeNull();
});

import { it, expect } from "vitest";
import { reviewQuestion, askReview } from "./reviewqa.js";
import { transition, normalizeData } from "./model.js";
const unit = {
  sha: "abc",
  title: "付款",
  what: "保留編號",
  why: "防止扣兩次",
  private: "other",
};
const payload = {
  unit,
  question: "這有什麼風險？",
  selection: { path: "pay.js", code: "return pay(id)" },
  model: "test/mock",
  taskId: "a",
  repo: "/repo",
};
it("previews only one explanation and optional selected code", () => {
  const prompt = reviewQuestion(payload);
  expect(prompt).toContain("return pay(id)");
  expect(prompt).not.toContain("other");
  expect(reviewQuestion({ ...payload, selection: null })).not.toContain(
    "pay.js",
  );
});
function setup() {
  let data = normalizeData({
    tasks: [
      { id: "a", title: "測試", repo: "/repo", review: { approved: ["abc"] } },
      { id: "b", title: "其他" },
    ],
    settings: { model: "test/mock" },
  });
  return (action) => (data = transition(data, action));
}
it("saves a late reply under the original commit without changing approvals or storing code", async () => {
  const send = setup();
  const promise = askReview(send, async () => ({ text: "避免重扣" }), payload);
  send({ type: "select", id: "b" });
  await promise;
  const [a, b] = send({ type: "tick" }).tasks;
  expect(a.reviewQA[0]).toMatchObject({ sha: "abc", answer: "避免重扣" });
  expect(JSON.stringify(a.reviewQA)).not.toContain("return pay(id)");
  expect(a.review.approved).toEqual(["abc"]);
  expect(b.reviewQA).toBeUndefined();
});
it("doesn't resurrect a removed thread", async () => {
  const send = setup();
  const promise = askReview(send, async () => ({ text: "不要保存" }), payload);
  send({ type: "updateTask", id: "a", patch: { reviewQA: [] } });
  await promise;
  expect(send({ type: "tick" }).tasks[0].reviewQA).toEqual([]);
});

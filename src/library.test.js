import { expect, it } from "vitest";
import { findDocuments, displayTitle } from "./library.js";

const original = {
  id: "a",
  title: "",
  project: "Portal",
  tags: ["回歸"],
  kind: "測試案例",
  body: "  # 登入\n驗證 OTP 失敗",
  updatedAt: 10,
};

it("finds a pasted test case by content, project and tag without mutating the list", () => {
  const docs = [
    original,
    { ...original, id: "b", updatedAt: 20 },
    { ...original, id: "c", archived: true },
    { ...original, id: "d", project: "Other" },
  ];
  expect(displayTitle(original)).toBe("登入");
  expect(
    findDocuments(docs, {
      query: "驗證 otp #回歸",
      project: "Portal",
      kind: "測試案例",
    }).map((d) => d.id),
  ).toEqual(["b", "a"]);
  expect(findDocuments(docs, { archived: true }).map((d) => d.id)).toEqual([
    "c",
  ]);
  expect(findDocuments(docs, { kind: "一般筆記" })).toEqual([]);
  expect(docs[0].id).toBe("a");
});

import { applyFormatting, restoreVersion } from "./library.js";

it("rejects outdated previews and protects originals through reformatting and restoration", () => {
  const proposal = {
    id: original.id,
    source: original.body,
    kind: original.kind,
    text: "## 已排版",
  };
  expect(applyFormatting({ ...original, body: "新修改" }, proposal)).toBeNull();
  expect(applyFormatting({ ...original, kind: "其他" }, proposal)).toBeNull();
  expect(applyFormatting({ ...original, id: "b" }, proposal)).toBeNull();
  expect(applyFormatting(original, { ...proposal, text: "  " })).toBeNull();
  const first = applyFormatting(original, proposal);
  expect(first.body).toBe("## 已排版");
  expect(first.original).toBe(original.body);
  const second = applyFormatting(first, {
    ...proposal,
    source: first.body,
    text: "第二次排版",
  });
  expect(second.original).toBe(original.body);
  expect(restoreVersion(second).body).toBe("## 已排版");
  expect(restoreVersion(restoreVersion(second)).body).toBe("第二次排版");
});

import { expect, it } from "vitest";
import {
  normalizeRepo,
  matchingSessions,
  sessionURL,
} from "./projectSessions.js";

it("matches a Windows repo and its subdirectories without sibling prefix collisions", () => {
  const sessions = [
    "D:/Work/CRM",
    "d:\\work\\crm\\src",
    "D:/work/CRM-v2",
    "D:/Work/CRM/../HR",
  ].map((directory, i) => ({ directory, id: "s" + i }));
  expect(normalizeRepo(' "D:\\Work\\CRM\\" ')).toBe("D:/Work/CRM");
  expect(matchingSessions(sessions, "D:\\WORK\\crm")).toEqual(
    sessions.slice(0, 2),
  );
});
it("keeps only the first session per ID, and preserves POSIX path case", () => {
  const first = { directory: "/app/repo", id: "ses_11", title: "檢查登入" };
  expect(
    matchingSessions(
      [
        first,
        { ...first, title: "old" },
        { directory: "/app/Repo", id: "other" },
        {},
      ],
      "/app/repo",
    ),
  ).toEqual([first]);
  expect(sessionURL("ses_11")).toBe("http://127.0.0.1:5678/?session=ses_11");
  expect(sessionURL("id&dir=other")).toBe(
    "http://127.0.0.1:5678/?session=id%26dir%3Dother",
  );
});
it("does not expose sessions for invalid paths or a drive root", () => {
  for (const path of [
    "",
    "D:",
    "D:/",
    "repo",
    "..",
    "/",
    "//server/share",
    "\\\\host\\repo",
    "/work/../repo",
    "C:/repo/.git",
  ]) {
    expect(normalizeRepo(path)).toBe("");
    expect(
      matchingSessions([{ id: "x", directory: "D:/work/src" }], path),
    ).toEqual([]);
  }
});

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect } from "vitest";
import { AzureDialog } from "./Azure.jsx";

const render = (link) =>
  renderToStaticMarkup(
    <AzureDialog
      taskId="T"
      data={{
        settings: {},
        tasks: [
          { id: "T", title: "登入頁面", note: "案例一", boardLink: link },
        ],
      }}
    />,
  );
it("prefills the task and blocks creating again for an unverified request", () => {
  expect(render(null)).toContain("登入頁面");
  expect(render(null)).toContain("案例一");
  const pending = render({ pending: true, title: "確認規格" });
  expect(pending).toContain("確認規格");
  expect(pending).not.toContain("建立新卡");
});

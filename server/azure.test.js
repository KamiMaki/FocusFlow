import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { validateRequest, verifiedItem, localSettings } from "./azure.js";

const base = {
  organization: "https://devops.intra/tfs/Team/",
  project: "產品 API",
  server: "ado",
  action: "read",
  id: "37",
};
it("requires an explicit trusted collection and numeric item id", () => {
  expect(validateRequest(base)).toMatchObject({
    id: 37,
    organization: "https://devops.intra/tfs/Team",
  });
  for (const patch of [
    { id: 0 },
    { id: "37?x" },
    { organization: "https://user:pw@devops.intra" },
    { organization: "file:///test" },
    { project: "../other" },
    { server: "*" },
    { action: "delete" },
  ]) {
    expect(() => validateRequest({ ...base, ...patch })).toThrow();
  }
});

it("requires matching Azure identity and returns a canonical link without trusting supplied HTML", () => {
  const request = validateRequest(base);
  const item = {
    id: 37,
    url: "https://devops.intra/tfs/Team/_apis/wit/workItems/37",
    fields: {
      "System.Title": "付款",
      "System.State": "Doing",
      "System.TeamProject": "產品 API",
    },
  };
  expect(verifiedItem(item, request)).toEqual({
    id: 37,
    title: "付款",
    state: "Doing",
    url: "https://devops.intra/tfs/Team/%E7%94%A2%E5%93%81%20API/_workitems/edit/37",
    project: "產品 API",
  });
  for (const patch of [
    { id: 38 },
    { url: "https://devops.intra/tfs/Team2/_apis/wit/workItems/37" },
    { url: "https://other/_apis/wit/workItems/37" },
    { url: item.url + "0" },
    { fields: { ...item.fields, "System.TeamProject": "另一專案" } },
  ])
    expect(() => verifiedItem({ ...item, ...patch }, request)).toThrow();
});

it("accepts only a pinned local entry in the configured collection, never a command from the UI", () => {
  const entry = fileURLToPath(import.meta.url);
  const env = {
    FOCUSFLOW_AZURE_MCP_ENTRY: entry,
    FOCUSFLOW_AZURE_COLLECTION: base.organization,
  };
  const config = (settings) => [
    { type: "document", info: { mcp: { servers: { ado: settings } } } },
  ];
  const settings = { type: "local", command: ["node", entry, "--offline"] };
  const request = validateRequest(base);
  expect(localSettings(config(settings), request, env).args).toEqual([
    entry,
    "--offline",
  ]);
  for (const patch of [
    { type: "remote" },
    { disabled: true },
    { command: ["cmd", "/c", entry] },
    { command: ["node", "-e", "1"] },
    { command: ["node", "other"] },
  ]) {
    expect(() =>
      localSettings(config({ ...settings, ...patch }), request, env),
    ).toThrow();
  }
  expect(() =>
    localSettings(config(settings), request, {
      ...env,
      FOCUSFLOW_AZURE_COLLECTION: "https://other",
    }),
  ).toThrow();
});

it("encodes description as plain text and accepts only the published work-item schema", async () => {
  const { itemFields } = await import("./azure.js");
  const req = validateRequest({
    ...base,
    action: "create",
    type: "Task",
    title: "任務",
    description: "<strong>&\n測試",
  });
  expect(itemFields(req)).toEqual([
    { name: "System.Title", value: "任務" },
    { name: "System.Description", value: "&lt;strong&gt;&amp;<br>測試" },
  ]);
});

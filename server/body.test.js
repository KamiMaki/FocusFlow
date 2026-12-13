import { Readable } from "node:stream";
import { it, expect } from "vitest";
import { readBody } from "./body.js";

it("preserves Chinese text and emoji split across request chunks", async () => {
  const data = { documents: [{ body: "驗收成功 ✅ 🌌" }] };
  const bytes = Buffer.from(JSON.stringify(data));
  const stream = Readable.from(
    Array.from(bytes, (byte) => Buffer.from([byte])),
    { objectMode: false },
  );
  expect(JSON.parse(await readBody(stream))).toEqual(data);
});

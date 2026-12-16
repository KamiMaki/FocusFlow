import { reviewAPI } from "./server/review.js";
import { deliveryAPI } from "./server/delivery.js";
import { readBody } from "./server/body.js";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultData } from "./src/seed.js";
import { todayKey } from "./src/logic.js";
import { openCodeAPI } from "./server/opencode.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "focusflow.json");

function ensureSeed() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    const seed = defaultData();
    seed.activeDate = todayKey();
    // New data generation: stale tabs still holding an older generation in
    // memory get their writes rejected (409) instead of resurrecting old data.
    seed.rev = Date.now().toString(36);
    fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2), "utf8");
  }
}

// Local JSON persistence. Registered FIRST in the plugins array so its
// middleware intercepts /api/data before any other plugin can touch it.
function dataApiPlugin() {
  function configure(server) {
    server.middlewares.use("/api/review", reviewAPI());
    server.middlewares.use(
      "/api/delivery",
      deliveryAPI({
        readWorkspace: () => JSON.parse(fs.readFileSync(DATA_FILE, "utf8")),
      }),
    );
    server.middlewares.use("/api/opencode", openCodeAPI());
    server.middlewares.use("/api/data", async (req, res) => {
      try {
        if (req.method === "GET") {
          ensureSeed();
          const body = fs.readFileSync(DATA_FILE, "utf8");
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.end(body);
          return;
        }
        if (req.method === "PUT" || req.method === "POST") {
          // POST is accepted so navigator.sendBeacon (unload flush) can save.
          ensureSeed();
          const raw = await readBody(req);
          let parsed;
          try {
            parsed = JSON.parse(raw);
          } catch {
            res.statusCode = 400;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ ok: false, error: "invalid JSON" }));
            return;
          }
          if (
            !parsed ||
            typeof parsed !== "object" ||
            Array.isArray(parsed) ||
            !Array.isArray(parsed.tasks)
          ) {
            res.statusCode = 400;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ ok: false, error: "invalid data shape" }));
            return;
          }
          // Generation guard: a write must carry the same rev as the file on
          // disk. After a data reset, tabs loaded before the reset hold an
          // older (or missing) rev — reject them so old state can never be
          // flushed back over the new file.
          let diskRev = null;
          let diskData = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
          if (typeof diskData === "string") diskData = JSON.parse(diskData);
          diskRev = diskData.rev ?? null;
          const bodyRev =
            parsed && typeof parsed === "object" && !Array.isArray(parsed)
              ? (parsed.rev ?? null)
              : null;
          if (diskRev !== null && bodyRev !== diskRev) {
            res.statusCode = 409;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(
              JSON.stringify({
                ok: false,
                error: "stale rev — reload the page",
              }),
            );
            return;
          }
          // Rename on the same filesystem prevents interrupted writes from
          // leaving a half-written JSON file behind.
          // Reject stale snapshots from other tabs on every successful save.
          parsed.rev = randomUUID();
          const temporaryFile = DATA_FILE + ".tmp";
          fs.writeFileSync(
            temporaryFile,
            JSON.stringify(parsed, null, 2),
            "utf8",
          );
          fs.renameSync(temporaryFile, DATA_FILE);
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("X-FocusFlow-Rev", parsed.rev);
          res.end(JSON.stringify({ ok: true }));
          return;
        }
        res.statusCode = 405;
        res.end("Method Not Allowed");
      } catch (err) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(
          JSON.stringify({
            ok: false,
            error: String((err && err.message) || err),
          }),
        );
      }
    });
  }
  return {
    name: "focusflow-data-api",
    configureServer: configure,
    configurePreviewServer: configure,
  };
}

export default defineConfig({
  server: { port: 777 },
  preview: { port: 777 },
  // dataApiPlugin MUST stay first (known env gotcha: register the persistence
  // middleware ahead of the framework plugin so /api/data is intercepted).
  plugins: [dataApiPlugin(), react()],
});

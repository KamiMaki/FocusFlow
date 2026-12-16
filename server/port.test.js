import { test, expect } from "vitest";
import config from "../vite.config.js";

test.each(["server", "preview"])("%s defaults to port 777", (mode) => {
  expect(config[mode]?.port).toBe(777);
});

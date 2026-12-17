import { it, expect } from "vitest";
import { sceneLight } from "./sceneLight.js";

it("uses local hours at all five boundaries and midnight", () => {
  for (const [hour, name] of [
    [0, "night"],
    [4, "night"],
    [5, "dawn"],
    [8, "morning"],
    [12, "afternoon"],
    [17, "dusk"],
    [19, "night"],
    [23, "night"],
  ]) {
    expect(sceneLight("auto", new Date(2026, 11, 17, hour).getTime())).toBe(
      name,
    );
  }
});
it("keeps a fixed choice, uses original artwork for older or unknown settings", () => {
  expect(sceneLight("dusk", 0)).toBe("dusk");
  expect(sceneLight()).toBe("original");
  expect(sceneLight("unknown")).toBe("original");
});

export const phases = [
  ["night", "夜間", 0],
  ["dawn", "清晨", 5],
  ["morning", "上午", 8],
  ["afternoon", "午後", 12],
  ["dusk", "傍晚", 17],
  ["night", "夜間", 19],
];

export function sceneLight(mode, now = Date.now()) {
  if (mode === "auto") {
    const hour = new Date(now).getHours();
    return phases.findLast(([, , start]) => hour >= start)?.[0] ?? "original";
  }
  return phases.some(([name]) => name === mode) ? mode : "original";
}

// Session state only. The bookmark never carries text, approval or delivery state.
function cleanPosition(position) {
  const offset = (n) => (Number.isFinite(n) && n > 0 ? n : 0);
  return {
    y: offset(position?.y),
    wrap: position?.wrap === true,
    files: Array.isArray(position?.files)
      ? position.files.map((file) => ({
          open: file?.open === true,
          raw: file?.raw === true,
          x: offset(file?.x),
          y: offset(file?.y),
        }))
      : [],
  };
}

export async function openReader(
  { repo, head, branch, remote, report },
  storage,
) {
  const key = "focusflow.reader.1." + report.taskId;
  const marks = new Map();
  const commits = new Set(report.units.map((u) => u.sha));
  let version, current, tab;
  try {
    const scope = JSON.stringify([repo, head, branch, remote, report]);
    const buffer = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(scope),
    );
    version = Array.from(new Uint8Array(buffer), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    tab = storage ?? window.sessionStorage;
    const saved = JSON.parse(tab.getItem(key) || "null");
    if (saved?.version === version && commits.has(saved.current)) {
      current = saved.current;
      for (const sha of commits)
        if (saved.marks?.[sha]) marks.set(sha, cleanPosition(saved.marks[sha]));
    }
  } catch {
    /* Unavailable or invalid storage leaves an in-memory reader. */
  }
  return {
    get current() {
      return current;
    },
    position(sha) {
      return cleanPosition(marks.get(sha));
    },
    save(sha, position) {
      if (!commits.has(sha)) return;
      current = sha;
      marks.set(sha, cleanPosition(position));
      try {
        tab?.setItem(
          key,
          JSON.stringify({
            version,
            current,
            marks: Object.fromEntries(marks),
          }),
        );
      } catch {
        /* Quota and private browsing cannot prevent a review. */
      }
    },
  };
}

export function readerNavigation(event) {
  if (
    !event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.repeat ||
    event.isComposing ||
    event.defaultPrevented ||
    event.target?.closest?.("input,textarea,select,[contenteditable],dialog")
  )
    return 0;
  return event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
}

// Never match an empty prefix or a sibling repo, e.g. app and app-server.
export function normalizeRepo(value) {
  if (typeof value !== "string") return "";
  const path = value
    .trim()
    .replace(/^"(.*)"$/, "$1")
    .replaceAll("\\", "/")
    .replace(/\/+$/, "");
  if (!/^(?:[a-zA-Z]:)?\/[^/]/.test(path) || /[\0-\x1f]/.test(path)) return "";
  if (
    path
      .split("/")
      .some((part) => [".", "..", ".git"].includes(part.toLowerCase()))
  )
    return "";
  return path.replace(/\/{2,}/g, "/");
}
function key(path) {
  const normalized = normalizeRepo(path);
  return normalized[1] === ":" ? normalized.toLowerCase() : normalized;
}
export function matchingSessions(sessions, root) {
  const path = key(root);
  if (!path) return [];
  const seen = new Set();
  return sessions.filter((session) => {
    if (!session?.id || seen.has(session.id)) return false;
    const directory = key(session.directory);
    if (directory !== path && !directory.startsWith(path + "/")) return false;
    seen.add(session.id);
    return true;
  });
}
export function sessionURL(id) {
  return "http://127.0.0.1:5678/?session=" + encodeURIComponent(id);
}

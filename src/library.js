export function displayTitle(doc) {
  return (
    doc.title.trim() ||
    doc.body
      .trimStart()
      .slice(0, 80)
      .split("\n")[0]
      .replace(/^#+\s*/, "")
      .trim() ||
    "未命名文件"
  );
}

export function findDocuments(
  docs,
  { query = "", project, kind, archived = false },
) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return docs
    .filter((doc) => {
      if (
        !!doc.archived !== archived ||
        (project && project !== doc.project) ||
        (kind && kind !== doc.kind)
      )
        return false;
      if (!terms.length) return true;
      const text = [
        doc.title,
        doc.kind,
        doc.project,
        ...doc.tags.map((tag) => "#" + tag),
        doc.body,
      ]
        .join("\n")
        .toLowerCase();
      return terms.every((term) => text.includes(term));
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

// A late response may only be applied to the exact content the user submitted.
export function applyFormatting(doc, proposal) {
  if (
    !proposal ||
    doc.id !== proposal.id ||
    doc.body !== proposal.source ||
    doc.kind !== proposal.kind ||
    !proposal.text.trim()
  )
    return null;
  return {
    ...doc,
    original: doc.original ?? doc.body,
    previous: doc.body,
    body: proposal.text,
  };
}

export function restoreVersion(doc) {
  return { ...doc, previous: doc.body, body: doc.previous };
}

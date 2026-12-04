export type ManagerRow = {
  id: string;
  label: string;
  grantedAt: string;
  communications: boolean;
  status: "staff" | "newsletter" | "inactive" | "unknown";
};

export type ManagerFilter = "all" | ManagerRow["status"];
export type ManagerOrder = "newest" | "oldest" | "name" | "nameDescending";

export function managerPage(rows: ManagerRow[], locale: string, query: string, filter: ManagerFilter, order: ManagerOrder, page: number, size: number) {
  const terms = query.trim().toLocaleLowerCase(locale).split(/\s+/);
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
  const matches = rows.filter(row => {
    if (filter !== "all" && row.status !== filter) return false;
    const haystack = (row.label + " " + row.id).toLocaleLowerCase(locale);
    return terms.every(term => haystack.includes(term));
  });
  matches.sort((a, b) => {
    const value = order === "name" || order === "nameDescending"
      ? collator.compare(a.label, b.label)
      : a.grantedAt.localeCompare(b.grantedAt);
    return (order === "newest" || order === "nameDescending" ? -value : value) || a.id.localeCompare(b.id);
  });
  const pages = Math.max(1, Math.ceil(matches.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  return { rows: matches.slice(start, start + size), count: matches.length, pages, current, start };
}

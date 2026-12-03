export const draftPageSizes = [10, 25, 50, 100] as const;
export const draftSorts = ["newest", "oldest", "subject", "subject-desc"] as const;

type Params = Record<string, string | string[] | undefined>;

export function readDraftQuery(params: Params) {
  const term = typeof params.q === "string" ? params.q.trim() : "";
  const page = typeof params.page === "string" ? Number(params.page) : 1;
  const language = params.language;
  return {
    q: term.length <= 200 && !term.includes("\0") && !/[\uD800-\uDFFF]/u.test(term) ? term : "",
    language: language === "he" || language === "en" ? language : undefined,
    availableOnly: params.availableOnly === "1",
    sort: draftSorts.find(value => value === params.sort) ?? "newest",
    page: Number.isInteger(page) && page >= 1 && page <= 2147483647 ? page : 1,
    pageSize: draftPageSizes.find(value => String(value) === params.pageSize) ?? 10,
  };
}

export function draftPageHref(home: string, query: ReturnType<typeof readDraftQuery>, page: number) {
  const url = new URLSearchParams();
  if (query.q) url.set("q", query.q);
  if (query.language) url.set("language", query.language);
  if (query.availableOnly) url.set("availableOnly", "1");
  if (query.sort !== "newest") url.set("sort", query.sort);
  if (query.pageSize !== 10) url.set("pageSize", String(query.pageSize));
  if (page !== 1) url.set("page", String(page));
  return home + (url.size ? "?" + url : "") + "#drafts-heading";
}

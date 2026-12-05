"use client";

import { StudioDropdown } from "@local/newsletter-studio/StudioDropdown";
import { useState } from "react";
import { localeInfo, type StudioLocale } from "@local/newsletter-studio/locale";
import { managerPage, type ManagerFilter, type ManagerOrder, type ManagerRow } from "@/lib/newsletter/manager-directory";
import { updateNewsletterManager } from "./actions";

const en = {
  search: "Search by name, email or account ID", filter: "Account", order: "Sort by", size: "Per page",
  statuses: { all: "All accounts", staff: "Staff and newsletter", newsletter: "Studio only", inactive: "Inactive", unknown: "Account unavailable" },
  orders: { newest: "Recently granted", oldest: "Earliest granted", name: "Name A–Z", nameDescending: "Name Z–A" },
  communications: "Communications manager", email: "Email manager",
  reset: "Reset", granted: "Access granted", prev: "Previous", next: "Next", none: "No matching managers.",
  matches: (range: string, count: string) => `${range} of ${count}`,
  revoke: "Revoke access", revokeFor: "Revoke access for", confirm: "Confirm revocation", cancel: "Cancel",
};
const messages: Record<StudioLocale, typeof en> = {
  en,
  he: {
    search: "חיפוש לפי שם, מייל או מזהה חשבון", filter: "חשבון", order: "מיון לפי", size: "בעמוד",
    statuses: { all: "כל החשבונות", staff: "צוות ודיוור", newsletter: "סטודיו בלבד", inactive: "לא פעיל", unknown: "פרטי חשבון לא זמינים" },
    orders: { newest: "הרשאה חדשה תחילה", oldest: "הרשאה ותיקה תחילה", name: "שם מא׳ עד ת׳", nameDescending: "שם מת׳ עד א׳" },
    communications: "ניהול תקשורת", email: "ניהול דיוור במייל",
    reset: "איפוס", granted: "ההרשאה ניתנה", prev: "הקודם", next: "הבא", none: "לא נמצאו מנהלי דיוור מתאימים.",
    matches: (range, count) => `${range} מתוך ${count}`,
    revoke: "הסרת הרשאה", revokeFor: "הסרת הרשאה עבור", confirm: "אישור ההסרה", cancel: "ביטול",
  },
};

const control = "min-h-11 w-full min-w-0 rounded-lg border border-[var(--studio-field-border)] bg-[var(--studio-surface)] px-2 text-base font-normal";
const button = "min-h-11 rounded-lg border border-[var(--studio-field-border)] bg-[var(--studio-surface)] px-3 font-semibold disabled:opacity-45";

export function ManagerDirectory({ rows, locale }: { rows: ManagerRow[]; locale: StudioLocale }) {
  const t = messages[locale];
  const { languageTag } = localeInfo(locale);
  const number = new Intl.NumberFormat(languageTag);
  const date = new Intl.DateTimeFormat(languageTag, { timeZone: "Asia/Jerusalem", dateStyle: "medium" });
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ManagerFilter>("all");
  const [order, setOrder] = useState<ManagerOrder>("newest");
  const [size, setSize] = useState(10);
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState<string>();
  const result = managerPage(rows, languageTag, query, filter, order, page, size);
  function move(next = 1) {
    setPage(next);
    setConfirm(undefined);
  }
  function reset() {
    setQuery(""); setFilter("all"); setOrder("newest"); setSize(10); move();
  }
  return <>
    <div className="grid gap-3 rounded-xl bg-[var(--studio-raised)] p-4 text-sm font-medium sm:grid-cols-2 lg:grid-cols-[2fr_1.25fr_1.25fr_6rem_auto] lg:items-end">
      <label className="grid min-w-0 gap-1">{t.search}
        <input type="search" maxLength={320} autoComplete="off" value={query} className={control}
          onChange={e => { setQuery(e.target.value); move(); }} />
      </label>
      <label className="grid min-w-0 gap-1">{t.filter}
        <StudioDropdown value={filter} className={control} onChange={e => { setFilter(e.target.value as ManagerFilter); move(); }}>
          {Object.entries(t.statuses).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </StudioDropdown>
      </label>
      <label className="grid min-w-0 gap-1">{t.order}
        <StudioDropdown value={order} className={control} onChange={e => { setOrder(e.target.value as ManagerOrder); move(); }}>
          {Object.entries(t.orders).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </StudioDropdown>
      </label>
      <label className="grid min-w-0 gap-1">{t.size}
        <StudioDropdown value={size} className={control} onChange={e => { setSize(Number(e.target.value)); move(); }}>
          {[10,25,50].map(n => <option key={n} value={n}>{number.format(n)}</option>)}
        </StudioDropdown>
      </label>
      <button type="button" className={button} onClick={reset}>{t.reset}</button>
    </div>
    <p role="status" className="my-3 text-sm text-[var(--studio-muted)]">
      {result.count ? t.matches(number.formatRange(result.start + 1, result.start + result.rows.length), number.format(result.count)) : t.none}
    </p>
    <ul className="divide-y divide-[var(--studio-border)] rounded-xl bg-[var(--studio-surface)]">
      {result.rows.map(row => (
        <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="grid min-w-0 gap-1">
            <bdi className="font-semibold wrap-anywhere">{row.label}</bdi>
            <span className="text-sm text-[var(--studio-muted)]">{row.communications ? t.communications : t.email} · {t.statuses[row.status]} · {t.granted} <time dateTime={row.grantedAt}>{date.format(new Date(row.grantedAt))}</time></span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-expanded={confirm === row.id}
              aria-label={(confirm === row.id ? t.cancel : t.revokeFor) + " " + row.label}
              className={button + (confirm === row.id ? "" : " text-[var(--studio-danger)]")}
              onClick={() => setConfirm(confirm === row.id ? undefined : row.id)}>
              {confirm === row.id ? t.cancel : t.revoke}
            </button>
            {confirm === row.id && <form action={updateNewsletterManager}>
              <input type="hidden" name="userId" value={row.id} />
              <button name="operation" value="revoke" className="min-h-11 rounded-lg bg-red-800 px-3 text-white"
                aria-label={t.confirm + " " + row.label}>{t.confirm}</button>
            </form>}
          </div>
        </li>
      ))}
    </ul>
    {result.pages > 1 && <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <button className={button} disabled={result.current === 1} onClick={() => move(result.current - 1)}>{t.prev}</button>
      <bdi dir="ltr">{number.format(result.current)} / {number.format(result.pages)}</bdi>
      <button className={button} disabled={result.current === result.pages} onClick={() => move(result.current + 1)}>{t.next}</button>
    </div>}
  </>;
}

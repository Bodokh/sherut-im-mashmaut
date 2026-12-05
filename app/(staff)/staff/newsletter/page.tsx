import { StudioDropdown } from "@local/newsletter-studio/StudioDropdown";
import { Suspense } from "react";
import { StudioSkeleton } from "@local/newsletter-studio/StudioSkeleton";
import { DraftThumbnail } from "@/components/newsletter/DraftThumbnail";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, MailPlus, PenLine, Search, SlidersHorizontal, X } from "lucide-react";
import { DraftFilters } from "@/components/newsletter/DraftFilters";
import { draftPageHref, draftPageSizes, draftSorts, readDraftQuery } from "@/lib/newsletter/draft-query";
import library from "@/components/newsletter/DraftLibrary.module.css";
import { localeInfo } from "@local/newsletter-studio/locale";
import { getNewsletterLocale, revisionDate, studioText } from "@/lib/newsletter/locale";
import { NewsletterNavigation } from "@/components/newsletter/Navigation";
import { staffPublicPath } from "@/lib/staff-host";
import { requireNewsletterActor } from "@/lib/newsletter/session";
import { readOverview } from "@local/newsletter-studio/overview";
import { Overview } from "@/components/newsletter/Overview";
import { authorized, canUseWorkflows, listDraftPage, NewsletterAccessError } from "@/lib/newsletter/store";
import styles from "@/components/newsletter/Studio.module.css";

export default async function NewsletterIndex({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireNewsletterActor();
  const [params, locale] = await Promise.all([searchParams, getNewsletterLocale()]);
  return (
    <NewsletterNavigation current="" locale={locale} userId={actor.userId}>
      <Suspense fallback={<StudioSkeleton variant="drafts" label={locale === "he" ? "טוענים טיוטות…" : "Loading drafts…"} />}>
        <DraftLibrary actor={actor} locale={locale} query={readDraftQuery(params)} />
      </Suspense>
    </NewsletterNavigation>
  );
}

async function DraftLibrary({ actor, locale, query }: {
  actor: Awaited<ReturnType<typeof requireNewsletterActor>>;
  locale: Awaited<ReturnType<typeof getNewsletterLocale>>;
  query: ReturnType<typeof readDraftQuery>;
}) {
  const [result, overview] = await Promise.all([
    listDraftPage(actor, query).catch(error => {
      if (error instanceof NewsletterAccessError) notFound();
      console.error("Could not load newsletter draft list");
      return null;
    }),
    readOverview(authorized, actor, canUseWorkflows).catch(error => {
      if (error instanceof NewsletterAccessError) notFound();
      console.error("Could not load newsletter overview");
      return null;
    }),
  ]);
  const drafts = result?.items ?? [];
  const page = result?.page ?? 1;
  const total = result?.total ?? 0;
  const pages = Math.ceil(total / query.pageSize);
  const offset = (page - 1) * query.pageSize;
  const firstVisible = Math.max(1, Math.min(page - 1, pages - 2));
  const filtered = Boolean(query.q || query.language || query.availableOnly);
  const customFilters = [query.language, query.availableOnly, query.sort !== "newest", query.pageSize !== 10].filter(Boolean).length;
  const copy = studioText[locale];
  const home = staffPublicPath("/staff/newsletter");
  const number = new Intl.NumberFormat(localeInfo(locale).languageTag);
  const pageLink = (target: number, name: string, Icon: typeof ChevronLeft) =>
    target < 1 || target > pages || page === target
      ? <button type="button" disabled aria-label={name}><Icon size={18} aria-hidden /></button>
      : <Link href={draftPageHref(home, query, target)} prefetch={false} aria-label={name} title={name}>
          <Icon size={18} aria-hidden />
        </Link>;
  return (
    <>
      <header className={styles.banner}>
        <h1>{copy.studio}</h1>
        <Link href={home + "/new"} className={styles.create}>
          <MailPlus size={19} aria-hidden />{copy.newDraft}
        </Link>
      </header>
      <Overview locale={locale} data={overview} home={home} />
      <section aria-labelledby="drafts-heading">
        <div className={styles.listHeading}>
          <h2 id="drafts-heading" className={`${library.heading} text-xl font-bold`}>
            {copy.drafts}{result && ` (${number.format(total)})`}
          </h2>
          {total > 0 && <span role="status">{copy.results(number.format(offset + 1), number.format(offset + drafts.length), number.format(total))}</span>}
        </div>
        <DraftFilters action={home} query={query}>
          <div className={library.search}>
            <input type="search" name="q" dir="auto" maxLength={200} defaultValue={query.q}
              aria-label={copy.draftSearch} placeholder={copy.draftSearch} />
            <button type="submit" aria-label={copy.search} title={copy.search}><Search size={18} aria-hidden /></button>
          </div>
          {/* The browser owns open, including a click before the GET form hydrates. */}
          <details suppressHydrationWarning>
            <summary>
              <SlidersHorizontal size={16} aria-hidden />{copy.filters}
              {customFilters > 0 && <span>{number.format(customFilters)}</span>}
            </summary>
            <div className={library.options}>
              <label>{copy.draftLanguage}
                <StudioDropdown name="language" defaultValue={query.language ?? ""}>
                  <option value="">{copy.allLanguages}</option>
                  {(["he", "en"] as const).map(code => <option key={code} value={code} lang={code}>{localeInfo(code).label}</option>)}
                </StudioDropdown>
              </label>
              <label>{copy.draftSort}
                <StudioDropdown name="sort" defaultValue={query.sort}>
                  {draftSorts.map(value => <option key={value} value={value}>{copy.draftSorts[value]}</option>)}
                </StudioDropdown>
              </label>
              <label>{copy.pageSize}
                <StudioDropdown name="pageSize" defaultValue={query.pageSize}>
                  {draftPageSizes.map(size => <option key={size} value={size}>{number.format(size)}</option>)}
                </StudioDropdown>
              </label>
              <label className={library.available}>
                <input type="checkbox" name="availableOnly" value="1" defaultChecked={query.availableOnly} />{copy.availableOnly}
              </label>
            </div>
          </details>
          {(filtered || customFilters > 0) && <Link href={home + "#drafts-heading"} className={library.reset} prefetch={false}>
            <X size={16} aria-hidden />{copy.reset}
          </Link>}
        </DraftFilters>
        {!result ? (
          <p role="alert" className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-5 py-10 text-center">
            {copy.draftsError} <a className={library.reset} href={draftPageHref(home, query, query.page)}>{copy.tryAgain}</a>
          </p>
        ) : drafts.length === 0 ? (
          <p role="status" className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-5 py-14 text-center">{filtered ? copy.noResults : copy.noDrafts}</p>
        ) : (
          <ul className={styles.library}>
            {drafts.map(draft => (
              <li key={draft.id}>
                <Link prefetch={false} className={styles.preview} href={home + "/" + draft.id + "?revision=" + draft.revision}>
                  <DraftThumbnail thumbnail={draft.thumbnail} />
                  <span className="min-w-0">
                    <strong className="line-clamp-2 text-base leading-snug font-semibold wrap-anywhere sm:text-lg">
                      <bdi lang={draft.language}>{draft.subject}</bdi>
                    </strong>
                    <span className={styles.metadata}>
                      <bdi lang={draft.language}>{localeInfo(draft.language).label}</bdi>
                      <span>{copy.revision} {number.format(draft.revision)}</span>
                      {draft.thumbnail && <span>{locale === "he"
                        ? draft.thumbnail.sections === 1 ? "מקטע אחד" : number.format(draft.thumbnail.sections) + " מקטעים"
                        : draft.thumbnail.sections === 1 ? "1 section" : number.format(draft.thumbnail.sections) + " sections"}</span>}
                      {draft.approved && <span className={library.status}>{copy.approvedLabel}</span>}
                    </span>
                  </span>
                  <time dateTime={draft.updatedAt}>{revisionDate(locale, draft.updatedAt)}</time>
                </Link>
                <Link prefetch={false} className={styles.edit} href={home + "/" + draft.id + "/edit"}>
                  <PenLine size={16} aria-hidden />{draft.approved ? copy.editCopy : copy.edit}
                  <span className="sr-only"> <bdi lang={draft.language}>{draft.subject}</bdi></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {pages > 1 && <nav className={library.pager} aria-label={copy.draftPages}>
          {pageLink(1, copy.firstPage, ChevronsLeft)}
          {pageLink(page - 1, copy.prevPage, ChevronLeft)}
          {Array.from({ length: Math.min(3, pages) }, (_, index) => firstVisible + index).map(target => {
            const value = number.format(target);
            return target === page
              ? <span key={target} aria-current="page"><bdi aria-hidden>{value}</bdi><bdi className="sr-only">{copy.pageLabel(value)}</bdi></span>
              : <Link key={target} href={draftPageHref(home, query, target)} prefetch={false}
                  aria-label={copy.pageLabel(value)}>{value}</Link>;
          })}
          {pageLink(page + 1, copy.nextPage, ChevronRight)}
          {pageLink(pages, copy.lastPage, ChevronsRight)}
        </nav>}
      </section>
    </>
  );
}

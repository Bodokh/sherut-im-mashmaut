import { StudioSurface } from "@local/newsletter-studio/StudioAppearance";
import theme from "@/components/newsletter/ImashmautTheme.module.css";
import { ArrowLeft, History, LockKeyhole, PencilLine } from "lucide-react";
import styles from "@/components/newsletter/Review.module.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getNewsletterLocale, revisionDate, studioText } from "@/lib/newsletter/locale";
import { LocaleSwitch } from "@/components/newsletter/LocaleSwitch";
import { NewsletterPreview } from "@/components/newsletter/Preview";
import { reviewEmail } from "@/lib/newsletter/review";
import { staffPublicPath } from "@/lib/staff-host";
import { requireNewsletterActor } from "@/lib/newsletter/session";
import { getDraft, listVersions } from "@/lib/newsletter/store";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ revision?: string | string[] }> };

export async function generateMetadata() {
  const locale = await getNewsletterLocale();
  return { title: studioText[locale].preview };
}

export default async function ReviewDraft({ params, searchParams }: Props) {
  const actor = await requireNewsletterActor();
  const { id } = await params;
  const { revision } = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();
  if (revision !== undefined && (typeof revision !== "string" || !/^[1-9]\d{0,9}$/.test(revision) || Number(revision) > 2147483647)) notFound();
  const draft = await getDraft(actor, id, revision ? Number(revision) : undefined);
  if (!draft) notFound();
  const [versions, locale] = await Promise.all([listVersions(actor, id), getNewsletterLocale()]);
  const copy = studioText[locale];
  const home = staffPublicPath("/staff/newsletter");
  const path = home + "/" + id;
  const latest = versions[0].revision === draft.revision;
  const editLabel = draft.approved ? copy.editCopy : copy.editLatest;
  return (
    <StudioSurface data-studio-theme="imashmaut" className={theme.studio}>
      <main className={styles.review}>
        <header className={styles.header}>
          <Link href={home} aria-label={copy.back}>
            <ArrowLeft className={styles.arrow} size={18} aria-hidden />
            <span className={styles.long}>{copy.back}</span>
          </Link>
          <div className={styles.title}>
            <LockKeyhole size={15} aria-hidden /><b className={styles.previewLabel}>{copy.preview}</b>
            <span>{copy.revision} {draft.revision}</span>
          </div>
          <Link prefetch={false} className={styles.edit} href={path + "/edit"} aria-label={editLabel}>
            <PencilLine size={16} aria-hidden />
            <span className={styles.long}>{editLabel}</span>
            <span className={styles.short}>{draft.approved || !latest ? editLabel : copy.edit}</span>
          </Link>
        </header>
        <NewsletterPreview locale={locale} key={id + ":" + draft.revision} {...reviewEmail(draft.content)}
          subject={draft.subject} notice={!latest ? copy.previous : draft.approved ? copy.approvedLabel : undefined}>
          <div className={styles.subject} dir={draft.language === "he" ? "rtl" : "ltr"} lang={draft.language}>
            <h1>{draft.subject}</h1>
            <p>{draft.content.preheader}</p>
          </div>
          {!latest && <p className={styles.warning}>{copy.previous} <Link href={path}>{copy.latest}</Link></p>}
          {draft.approved && (
            <p className={styles.approved}>
              {copy.approved} <Link href={home + "/campaigns"}>{copy.reports}</Link>
            </p>
          )}
          {!draft.approved && latest && (
            <Link className={styles.prepare} href={home + "/campaigns?draft=" + id + "&revision=" + draft.revision}>
              {copy.prepare}
            </Link>
          )}
          <details className={styles.history}>
            <summary><History size={16} aria-hidden />{copy.history} ({versions.length})</summary>
            {versions.map(version => (
              <Link key={version.revision} prefetch={false} aria-current={version.revision === draft.revision ? "page" : undefined}
                href={path + "?revision=" + version.revision}>
                {copy.revision} {version.revision} · {revisionDate(locale, version.updatedAt)}
              </Link>
            ))}
          </details>
          <LocaleSwitch locale={locale} />
        </NewsletterPreview>
      </main>
    </StudioSurface>
  );
}

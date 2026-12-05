"use client";

import { useState } from "react";
import { ArrowRightLeft, CheckCircle2, UsersRound } from "lucide-react";
import { localeInfo, type StudioLocale } from "@local/newsletter-studio/locale";
import type { MentoringAudiencePreview } from "@/lib/newsletter/mentoring-audiences";
import styles from "./MentoringAudiences.module.css";

const copy = {
  he: {
    heading: "קהלים ממערך הליווי", description: "התאמה לפי מספר טלפון ייחודי בין חניכות פעילות לאנשי קשר שכבר רשומים לדיוור בדוא״ל או במסרונים. לא יתווספו אנשי קשר ולא ישתנו העדפות הדיוור.",
    before: "לפני שירות", during: "תוך כדי שירות", after: "אחרי שירות · בוגרות", add: "הוספות", remove: "הסרות",
    review: "בדיקת ההתאמות", refresh: "בדיקה חוזרת", approve: "אישור ועדכון הרשימות", working: "מתבצעת בדיקה…",
    total: "ברשימה לאחר העדכון", skipped: "חניכות ללא התאמה ודאית או הרשמה פעילה",
    fields: "עדכונים בשדה שלב השירות", skippedFields: "אנשי קשר שנכללו ברשימות ללא עדכון השדה בגלל מגבלת שדות או שם מתנגש",
    notice: "האישור יחליף את החברות בשלוש רשימות הליווי, כולל שינויים ידניים, ויעדכן את השדה imashmaut.serviceStage. הרשימות הן תמונת מצב. יש לעדכן אותן לפני קמפיין חדש.",
    done: "הרשימות עודכנו. אפשר לבחור אותן במסרונים או בכללי פילוח לדוא״ל. לא נשלחו הודעות.",
    current: "הרשימות מעודכנות.", failure: "הפעולה נכשלה. יש לבדוק מחדש את ההתאמות.",
  },
  en: {
    heading: "Mentoring audiences", description: "Match active participants by unique phone number to existing contacts subscribed to email or SMS. No contacts are created and channel preferences stay unchanged.",
    before: "Before service", during: "During service", after: "After service · Alumni", add: "Added", remove: "Removed",
    review: "Review matches", refresh: "Refresh review", approve: "Approve list updates", working: "Checking…",
    total: "List size after sync", skipped: "Participants without a unique match or active subscription",
    fields: "Service stage field updates", skippedFields: "Contacts included in lists without a field update due to a field limit or name conflict",
    notice: "Approval replaces membership in the three mentoring lists, including manual edits, and updates imashmaut.serviceStage. These are snapshots. Refresh them before each campaign.",
    done: "Lists updated. Use them in SMS or email segment rules. No messages were sent.",
    current: "Lists are up to date.", failure: "The request failed. Review the matches again.",
  },
};

export function MentoringAudiences({ locale, request }: {
  locale: StudioLocale;
  request: (operation: string, input: unknown) => Promise<unknown>;
}) {
  const t = copy[locale];
  const [review, setReview] = useState<MentoringAudiencePreview>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  async function sync(revision?: string) {
    setError("");
    setDone(false);
    setBusy(true);
    try {
      if (revision) {
        await request("mentoring.approve", { revision });
        setReview(undefined);
        setDone(true);
      } else {
        setReview(await request("mentoring.preview", {}) as MentoringAudiencePreview);
      }
    } catch (reason) {
      setReview(undefined);
      setError(reason instanceof Error ? reason.message : t.failure);
    } finally {
      setBusy(false);
    }
  }
  const changed = review && (review.fieldUpdates > 0 || review.groups.some(group => group.added || group.removed));
  return (
    <section className={styles.panel} dir={localeInfo(locale).dir} aria-labelledby="mentoring-audiences">
      <h1 id="mentoring-audiences"><UsersRound aria-hidden size={23} /> {t.heading}</h1>
      <p>{t.description}</p>
      {review && <>
        <div className={styles.groups}>
          {review.groups.map(group => <article key={group.stage}>
            <h2>{t[group.stage]}</h2>
            <span dir="auto">{group.name}</span>
            <strong>{group.total.toLocaleString(locale)}</strong>
            <span>{t.total}</span>
            <div>{t.add} {group.added} · {t.remove} {group.removed}</div>
          </article>)}
        </div>
        <p>{t.skipped} · {review.skipped}<br />{t.fields} · {review.fieldUpdates}</p>
        {review.fieldsSkipped > 0 && <p>{t.skippedFields} · {review.fieldsSkipped}</p>}
        {changed ? <p className={styles.note} role="status">{t.notice}</p> : <p role="status">{t.current}</p>}
      </>}
      {done && <p role="status">{t.done}</p>}
      {error && <p role="alert">{error}</p>}
      <div className={styles.buttons}>
        <button type="button" disabled={busy} onClick={() => sync()}>
          <ArrowRightLeft aria-hidden size={17} /> {busy ? t.working : review ? t.refresh : t.review}
        </button>
        {review && changed && <button type="button" disabled={busy} onClick={() => sync(review.revision)}>
          <CheckCircle2 aria-hidden size={17} /> {t.approve}
        </button>}
      </div>
    </section>
  );
}

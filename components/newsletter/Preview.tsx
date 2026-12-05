"use client";

import styles from "./Review.module.css";
import { useState, type ReactNode } from "react";
import { Info, Monitor, Smartphone, Text } from "lucide-react";
import type { reviewEmail } from "@/lib/newsletter/review";
import type { StudioLocale } from "@local/newsletter-studio/locale";

const formats = [
  ["desktop", Monitor],
  ["mobile", Smartphone],
  ["text", Text],
] as const;

const messages = {
  he: {
    details: "פרטים", desktop: "מחשב", mobile: "נייד", text: "טקסט בלבד",
    title: "תצוגת הודעת הבדיקה",
    hint: "הקישורים בתצוגה זו אינם פעילים.",
    remote: "טעינת תמונות תיצור חיבור לאתרים הבאים",
    hide: "הסתרת תמונות חיצוניות", load: "טעינת תמונות חיצוניות",
  },
  en: {
    details: "Details", desktop: "Desktop", mobile: "Mobile", text: "Plain text",
    title: "Test email preview",
    hint: "Links are disabled in this preview.",
    remote: "Loading images will connect to these sites",
    hide: "Hide external images", load: "Load external images",
  },
};

type Props = ReturnType<typeof reviewEmail> & {
  locale: StudioLocale;
  subject: string;
  notice?: string;
  children: ReactNode;
};

export function NewsletterPreview({ html, text, remoteHosts, language, locale, children, subject, notice }: Props) {
  const copy = messages[locale];
  const [format, setFormat] = useState<(typeof formats)[number][0]>("desktop");
  const [loadImages, setLoadImages] = useState(false);
  const [details, setDetails] = useState(false);
  const source = loadImages ? html.replaceAll('<img data-remote="', '<img src="') : html;

  return (
    <div className={styles.workspace} data-details={details}>
      <div className={styles.mobileBar}>
        {!details && <h1 className="sr-only" lang={language}>{subject}</h1>}
        {notice ? <strong>{notice}</strong> : <bdi lang={language} aria-hidden>{subject}</bdi>}
        <button type="button" aria-controls="review-details" aria-expanded={details}
          onClick={() => setDetails(!details)}>
          <Info size={16} aria-hidden />{details ? copy.title : copy.details}
        </button>
      </div>
      <aside aria-label={copy.details} className={styles.details} id="review-details">
        {children}
      </aside>
      <section className={styles.preview} aria-label={copy.title}>
        <div className={styles.toolbar} role="group" aria-label={copy.title}>
          {formats.map(([key, Icon]) => (
            <button key={key} type="button" aria-pressed={format === key} onClick={() => setFormat(key)}>
              <Icon size={16} aria-hidden />{copy[key]}
            </button>
          ))}
        </div>
        <div className={styles.note}>
          <span>{copy.hint}</span>
          {format !== "text" && remoteHosts.length > 0 && (
            <details className={styles.images}>
              <summary>{loadImages ? copy.hide : copy.load}</summary>
              <div>
                <p>{copy.remote} <bdi dir="ltr">{remoteHosts.join(", ")}</bdi></p>
                <button type="button" onClick={event => {
                  setLoadImages(!loadImages);
                  const disclosure = event.currentTarget.closest("details");
                  disclosure?.removeAttribute("open");
                  disclosure?.querySelector("summary")?.focus();
                }}>
                  {loadImages ? copy.hide : copy.load}
                </button>
              </div>
            </details>
          )}
        </div>
        {format === "text" ? (
          <pre tabIndex={0} aria-label={copy.text} role="region" lang={language} dir={language === "he" ? "rtl" : "ltr"} className={styles.sheet}>{text}</pre>
        ) : (
          <iframe title={copy.title} sandbox="" referrerPolicy="no-referrer" srcDoc={source}
            style={{ maxWidth: format === "mobile" ? 375 : 660 }} className={styles.sheet} />
        )}
      </section>
    </div>
  );
}

import Link from "next/link";
import { ArrowRight, ChartNoAxesCombined, Files, UsersRound } from "lucide-react";
import type { readOverview } from "@local/newsletter-studio/overview";
import { localeInfo, type StudioLocale } from "@local/newsletter-studio/locale";
import styles from "./Studio.module.css";

export function Overview({ data, locale, home }: {
  data: Awaited<ReturnType<typeof readOverview>> | null;
  locale: StudioLocale;
  home: string;
}) {
  const he = locale === "he";
  if (!data) return <p role="status" className="mt-4">{he ? "לא ניתן לטעון את נתוני הסקירה." : "Overview unavailable."}</p>;
  const number = new Intl.NumberFormat(localeInfo(locale).languageTag);
  const cards = [
    { path: "?availableOnly=1#drafts-heading", Icon: Files, label: he ? "טיוטות זמינות" : "Available drafts",
      value: data.available, total: data.drafts, unit: he ? "טיוטות" : "drafts" },
    { path: "/audience", Icon: UsersRound, label: he ? "זכאים לקבלת דיוור" : "Eligible subscribers",
      value: data.eligible, total: data.contacts, unit: he ? "אנשי קשר" : "contacts" },
    { path: "/campaigns", Icon: ChartNoAxesCombined, label: he ? "קמפיינים שהושלמו" : "Completed campaigns",
      value: data.completed, total: data.campaigns, unit: he ? "קמפיינים" : "campaigns" },
  ];
  return (
    <nav aria-label={he ? "סקירה כללית" : "Overview"} className={styles.overview}>
      {cards.map(({ Icon, label, value, total, unit, path }) => (
        <Link key={path} href={home + path} prefetch={false}>
          <span className={styles.gauge} aria-hidden>
            <svg viewBox="0 0 44 44" fill="none" strokeWidth="3">
              <circle cx="22" cy="22" r="19" stroke="white" opacity=".16" />
              {value > 0 && total > 0 && <circle cx="22" cy="22" r="19" stroke="currentColor"
                pathLength="100" strokeDasharray={`${100 * value / total} 100`} strokeLinecap="round" />}
            </svg>
            <Icon size={18} />
          </span>
          <span className={styles.metricTitle}>{label}</span>
          <span className={styles.stat}><strong>{number.format(value)}</strong>
            {he ? "מתוך" : "of"} {number.format(total)} {unit}</span>
          <ArrowRight className={he ? "rotate-180" : undefined} size={16} aria-hidden />
          {path === "/campaigns" && data.paused > 0 && <span className={styles.paused}>
            {he ? "בהשהיה" : "Paused"} · {number.format(data.paused)}
          </span>}
        </Link>
      ))}
    </nav>
  );
}

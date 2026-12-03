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
          <span className={styles.metricTitle}><Icon size={18} aria-hidden />{label}
            <ArrowRight className={he ? "ms-auto rotate-180" : "ms-auto"} size={16} aria-hidden /></span>
          <span className={styles.stat}><strong>{number.format(value)}</strong>
            {he ? "מתוך" : "of"} {number.format(total)} {unit}</span>
          <span className={styles.track} aria-hidden><span style={{ width: (total ? 100 * value / total : 0) + "%" }} /></span>
          {path === "/campaigns" && data.paused > 0 && <span className="text-sm text-amber-900">
            {he ? "בהשהיה" : "Paused"} · {number.format(data.paused)}
          </span>}
        </Link>
      ))}
    </nav>
  );
}

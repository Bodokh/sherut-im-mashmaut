import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChartNoAxesCombined, Files, LogOut, MailPlus, Plug, UsersRound } from "lucide-react";
import { localeInfo, type StudioLocale } from "@local/newsletter-studio/locale";
import { staffPublicPath } from "@/lib/staff-host";
import styles from "./Studio.module.css";

function NewsletterArtwork() {
  return (
    <svg className={styles.artwork} viewBox="0 0 350 180" aria-hidden="true" fill="none">
      <path stroke="#77c5bc" strokeDasharray="4 6" strokeLinecap="round" strokeWidth="1.5"
        d="M-8 104C52 146 122 91 92 69C66 51 33 141 148 112S307 16 366 55" />
      <g transform="rotate(10 221 96)">
        <path fill="#13867e" d="m145 80 71-57q5-4 10 0l71 57v90H145Z" />
        <rect x="157" y="43" width="128" height="113" rx="6" fill="#f3fffc" />
        <path stroke="#20445a" strokeWidth="6" d="M171 60h69" />
        <path stroke="#8eadb5" strokeWidth="3" d="M171 71h100M171 81h100M171 91h64" />
        <path fill="#f0b764" d="M258 54h13v11h-13z" />
        <path fill="#5ac8b3" d="M145 80l76 50 76-50v85q0 5-5 5H150q-5 0-5-5Z" />
        <path fill="#a7eddb" d="m145 168 71-51q5-4 10 0l71 51q-1 2-5 2H150q-4 0-5-2Z" />
      </g>
    </svg>
  );
}

const shortcuts = [
  { path: "", Icon: Files, en: ["Drafts", "Continue writing or review a saved version."], he: ["טיוטות", "המשך עריכה ותצוגה מקדימה של גרסאות שמורות."] },
  { path: "/audience", Icon: UsersRound, en: ["Audience", "Manage subscribers and build segments."], he: ["קהל היעד", "ניהול מנויים וחלוקה לקבוצות תפוצה."] },
  { path: "/campaigns", Icon: ChartNoAxesCombined, en: ["Campaigns", "Schedule a send or compare campaign results."], he: ["קמפיינים", "תזמון שליחה והשוואת תוצאות בין קמפיינים."] },
  { path: "/connections", Icon: Plug, en: ["MCP connections", "Connect an AI assistant to create drafts."], he: ["חיבורי MCP", "חיבור עוזר בינה מלאכותית ליצירת טיוטות."] },
] as const;

export function NewsletterHome({ locale }: { locale: StudioLocale }) {
  const he = locale === "he";
  const home = staffPublicPath("/staff/newsletter");
  return (
    <main lang={locale} dir={localeInfo(locale).dir} className="mx-auto max-w-5xl px-4 py-7 text-[#102d40]">
      <header className={styles.brand}>
        <Image src="/images/logo-mark.png" alt="" width={46} height={46} />
        <div><strong>{he ? "שירות עם משמעות" : "Service with Meaning"}</strong>
          <p>{he ? "סביבת הצוות" : "Staff workspace"}</p>
        </div>
        <Link href={staffPublicPath("/staff/logout")} prefetch={false}><LogOut size={17} aria-hidden />{he ? "יציאה" : "Sign out"}</Link>
      </header>
      <section className={styles.masthead}>
        <h1 className="text-3xl font-bold sm:text-4xl">{he ? "סטודיו לדיוור" : "Newsletter Studio"}</h1>
        <p className="mt-2 text-[#c9e2e8]">{he ? "מהטיוטה הראשונה ועד לתוצאות השליחה." : "Write your newsletter, choose an audience and track results."}</p>
        <Link href={home + "/new"} className={styles.create} prefetch={false}><MailPlus size={19} aria-hidden />{he ? "טיוטה חדשה" : "New draft"}</Link>
        <Link href={home} className={styles.openStudio} prefetch={false}>{he ? "כניסה לסטודיו" : "Open studio"}</Link>
        <NewsletterArtwork />
      </section>
      <nav className={styles.shortcuts} aria-label={he ? "קיצורי דרך" : "Shortcuts"}>
        {shortcuts.map(({ path, Icon, ...labels }) => (
          <Link key={path} href={home + path + (path ? "" : "#drafts-heading")} prefetch={false}>
            <span className={styles.badge}><Icon size={23} aria-hidden /></span>
            <div><strong>{labels[locale][0]}</strong><p>{labels[locale][1]}</p></div>
            <ArrowRight className={he ? "rotate-180" : undefined} size={19} aria-hidden />
          </Link>
        ))}
      </nav>
    </main>
  );
}

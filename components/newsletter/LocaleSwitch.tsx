import { StudioModeToggle } from "@local/newsletter-studio/StudioAppearance";
import { cookies } from "next/headers";
import { Languages } from "lucide-react";
import { localeInfo, studioLocales, type StudioLocale } from "@local/newsletter-studio/locale";
import { localeCookie, studioText } from "@/lib/newsletter/locale";
import { requireNewsletterActor } from "@/lib/newsletter/session";
import styles from "./Studio.module.css";

async function changeLocale(form: FormData) {
  "use server";
  await requireNewsletterActor();
  const locale = studioLocales.find(code => code === form.get("locale"));
  if (!locale) return;
  (await cookies()).set(localeCookie, locale, {
    path: "/", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    maxAge: 365 * 24 * 60 * 60,
  });
}

export function LocaleSwitch({ locale }: { locale: StudioLocale }) {
  return (
    <form action={changeLocale} className={styles.languages}>
      <StudioModeToggle locale={locale} />
      {studioLocales.filter(code => code !== locale).map(code => (
        <button key={code} name="locale" value={code} title={studioText[locale].language}
          className={styles.switch}>
          <Languages size={16} aria-hidden />
          <span className="sr-only">{studioText[locale].language} </span>
          <bdi lang={code}>{localeInfo(code).label}</bdi>
        </button>
      ))}
    </form>
  );
}

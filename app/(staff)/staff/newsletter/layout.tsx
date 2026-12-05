import "@local/newsletter-studio/theme.css";
import theme from "@/components/newsletter/ImashmautTheme.module.css";
import type { ReactNode } from "react";
import { localeInfo } from "@local/newsletter-studio/locale";
import { getNewsletterLocale, studioText } from "@/lib/newsletter/locale";
import { newsletterBrand } from "@/lib/newsletter/brand";

export async function generateMetadata() {
  const locale = await getNewsletterLocale();
  return { title: { absolute: studioText[locale].studio + " | " + newsletterBrand.name[locale] } };
}

export default async function NewsletterLayout({ children }: { children: ReactNode }) {
  const { languageTag, dir } = localeInfo(await getNewsletterLocale());
  return <div data-studio-theme="imashmaut" className={theme.studio} lang={languageTag} dir={dir}>{children}</div>;
}

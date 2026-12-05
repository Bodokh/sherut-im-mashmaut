import "@local/newsletter-studio/theme.css";
import { StudioAppearance } from "@local/newsletter-studio/StudioAppearance";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { localeInfo } from "@local/newsletter-studio/locale";
import { getNewsletterLocale, studioText } from "@/lib/newsletter/locale";
import { newsletterBrand } from "@/lib/newsletter/brand";

export async function generateMetadata() {
  const locale = await getNewsletterLocale();
  const studio = studioText[locale].studio + " | " + newsletterBrand.name[locale];
  return { title: { default: studio, template: "%s · " + studio } };
}

export default async function NewsletterLayout({ children }: { children: ReactNode }) {
  const { languageTag, dir } = localeInfo(await getNewsletterLocale());
  const mode = (await cookies()).get("newsletter_studio_mode")?.value;
  return (
    <StudioAppearance initialMode={mode === "dark" ? "dark" : "light"} remember>
      <div lang={languageTag} dir={dir}>{children}</div>
    </StudioAppearance>
  );
}

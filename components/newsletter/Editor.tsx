import { StudioSurface } from "@local/newsletter-studio/StudioAppearance";
import theme from "@/components/newsletter/ImashmautTheme.module.css";
import { NewsletterEditor as Editor } from "@local/newsletter-studio/Editor";
import type { DraftVersion } from "@/lib/newsletter/model";
import { newsletterBrand } from "@/lib/newsletter/brand";
import { staffPublicPath } from "@/lib/staff-host";
import { getNewsletterLocale } from "@/lib/newsletter/locale";
import { LocaleSwitch } from "./LocaleSwitch";

export async function NewsletterEditor({ initial, accountId }: { initial?: DraftVersion; accountId: string }) {
  const locale = await getNewsletterLocale();
  return (
    <StudioSurface data-studio-theme="imashmaut" className={theme.studio}>
      <main>
        <Editor
          initial={initial}
          brand={newsletterBrand}
          locale={locale}
          toolbarExtra={<LocaleSwitch locale={locale} />}
          root={staffPublicPath("/staff/newsletter")}
          operationsApi="/api/staff/newsletter/operations"
          draftsApi="/api/staff/newsletter/drafts"
          requestHeaders={{ "X-Mentoring-Account": accountId, "X-Newsletter-Locale": locale }}
        />
      </main>
    </StudioSurface>
  );
}

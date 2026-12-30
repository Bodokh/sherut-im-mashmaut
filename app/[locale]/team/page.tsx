import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { Header, buildHeaderCopy } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { RelatedLinks } from "@/components/site/RelatedLinks";
import { JsonLd } from "@/components/seo/JsonLd";
import { Section } from "@/components/ui/Section";
import { Button } from "@/components/ui/Button";
import { TeamProfiles } from "@/components/site/TeamProfiles";
import { localizedPath } from "@/lib/routes";
import { resolvePageMetadata } from "@/lib/seo";
import { teamPageGraph } from "@/lib/structured-data";
import styles from "./team.module.css";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return resolvePageMetadata(locale, "team");
}

export default async function TeamPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);
  const t = dict.teamPage;

  return (
    <>
      <Header locale={locale} currentRoute="team" copy={buildHeaderCopy(dict)} />
      <JsonLd data={teamPageGraph(locale, dict)} />
      <main id="main" className="pt-[var(--header-h)]">
        <section id="leadership" className={styles.hero} data-theme="dark">
          <div className={`shell ${styles.heroInner}`}>
            <div className={styles.breadcrumbs}>
              <Breadcrumbs locale={locale} route="team" dict={dict} />
            </div>
            <div className={styles.intro}>
              <h1>{t.title}</h1>
              <p>{t.lead}</p>
            </div>
          </div>
        </section>

        <Section className={styles.profiles}>
          <TeamProfiles locale={locale} copy={t} view="team" />
          <div className={styles.volunteers}>
            <p>{t.volunteersNote}</p>
          </div>
        </Section>

        <Section className={styles.invitation}>
          <div className={styles.invitationInner}>
            <div>
              <h2>{t.ctaTitle}</h2>
              <p>{t.ctaText}</p>
            </div>
            <Button href={localizedPath(locale, "contact")} size="lg" arrow>
              {t.cta}
            </Button>
          </div>
        </Section>

        <Section className="py-14 sm:py-16">
          <RelatedLinks locale={locale} dict={dict} routes={["lectures", "guidance", "getInvolved", "contact"]} />
        </Section>
      </main>
      <Footer locale={locale} dict={dict} />
    </>
  );
}

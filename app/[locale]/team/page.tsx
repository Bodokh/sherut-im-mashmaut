import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { Header, buildHeaderCopy } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { RelatedLinks } from "@/components/site/RelatedLinks";
import { JsonLd } from "@/components/seo/JsonLd";
import { Section } from "@/components/ui/Section";
import { Button } from "@/components/ui/Button";
import { lectureLabels } from "@/i18n/lecturers";
import { contactLinks } from "@/lib/contact";
import { teamMembers, type TeamMember } from "@/lib/team";
import { localizedPath } from "@/lib/routes";
import { resolvePageMetadata } from "@/lib/seo";
import { teamPageGraph } from "@/lib/structured-data";
import { LectureDialog } from "./LectureDialog";
import styles from "./team.module.css";

const BIO_LINK_CLASS =
  "font-semibold text-brand-700 underline decoration-brand-300 underline-offset-4 transition-colors hover:text-brand-900";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return resolvePageMetadata(locale, "team");
}

function LectureDetails({ locale, lecture }: { locale: Locale; lecture: NonNullable<TeamMember["lecture"]> }) {
  const labels = lectureLabels[locale];
  return (
    <LectureDialog
      speaker={lecture.name}
      title={lecture.title}
      titleLabel={lecture.proposed ? labels.proposedTitle : labels.title}
      detailsLabel={labels.details}
      closeLabel={labels.close}
    >
      <p>{lecture.role}</p>
      <h3>{labels.bio}</h3>
      {lecture.bio.map(text => <p key={text}>{text}</p>)}
      <h3>{labels.summary}</h3>
      {lecture.summary.map(text => <p key={text}>{text}</p>)}
      <h3>{labels.goals}</h3>
      <ul>{lecture.goals.map(goal => <li key={goal}>{goal}</li>)}</ul>
      <h3>{labels.unique}</h3>
      {lecture.unique.map(text => <p key={text}>{text}</p>)}
      <p><strong>{labels.audience}</strong></p>
      <p className={styles.closing}>{lecture.closing}</p>
    </LectureDialog>
  );
}

function EranBio({ copy }: { copy: Dictionary["teamPage"]["eran"] }) {
  return (
    <>
      {copy.bioExperience} {copy.bioBeforeDevShift}
      <a href="https://devshift.biz" target="_blank" rel="noreferrer" className={BIO_LINK_CLASS}>
        <bdi>{copy.devshiftName}</bdi>
      </a>
      {copy.bioBetweenCompanies}
      <a href="https://www.ai-crafters.com/" target="_blank" rel="noreferrer" className={BIO_LINK_CLASS}>
        <bdi>{copy.aiCraftersName}</bdi>
      </a>
      {copy.bioAfterCompanies}
    </>
  );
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
  const members = teamMembers(locale, t);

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
          <ul className={styles.memberList}>
            {members.map(({ id, name, role, bio, image, imagePosition, email, lecture, serviceLead }, index) => (
              <li key={id} id={id} className={`${styles.profile} ${serviceLead ? styles.serviceLead : ""}`}>
                {image ? (
                  <div className={styles.portrait}>
                    <Image
                      src={image}
                      alt=""
                      fill
                      preload={index === 0}
                      sizes="(max-width: 640px) 90vw, (max-width: 980px) 44vw, 415px"
                      className={styles.photo}
                      style={{ objectPosition: imagePosition }}
                    />
                  </div>
                ) : (
                  <span className={styles.initials} aria-hidden="true">
                    {name.split(" ").map(word => word[0]).join("")}
                  </span>
                )}
                <div className={styles.profileCopy}>
                  <h2>{name}</h2>
                  <p className={styles.role}>{role}</p>
                  <p className={styles.bio}>{name === t.eran.name ? <EranBio copy={t.eran} /> : bio}</p>
                  <a
                    className={styles.email}
                    href={email ? `mailto:${email}` : `mailto:${contactLinks.officeEmailAddress}?subject=${encodeURIComponent(name)}`}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <rect x="2" y="5" width="20" height="14" rx="2" />
                      <path d="m3 6 9 7 9-7" />
                    </svg>
                    {!email && <span>{t.office}</span>}
                    <bdi dir="ltr">{email ?? contactLinks.officeEmailAddress}</bdi>
                    <span className="sr-only"> · {name}</span>
                  </a>
                  {lecture && <LectureDetails locale={locale} lecture={lecture} />}
                </div>
              </li>
            ))}
          </ul>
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

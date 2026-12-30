import Link from "next/link";
import { ContactNumbers } from "@/components/site/ContactNumbers";
import { CopyEmail } from "@/components/site/CopyEmail";
import { SocialLinks } from "@/components/site/SocialLinks";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";
import { Section } from "@/components/ui/Section";
import { communityLinks } from "@/lib/contact";
import { localizedPath } from "@/lib/routes";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import styles from "./Contact.module.css";

export function Contact({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const t = dict.contact;
  const d = t.details;
  const groups = [
    { href: communityLinks.educators, label: t.groups.educators },
    { href: communityLinks.parents, label: t.groups.parents },
    { href: communityLinks.girlsBlog, label: t.groups.girlsBlog },
  ];

  return (
    <Section id="contact" className={styles.contact}>
      <div className={styles.opening}>
        <div className={styles.intro}>
          <p className={styles.sectionName}>{t.kicker}</p>
          <h2>{t.title}</h2>
          <p className={styles.lead}>{t.lead}</p>
          <p className={styles.disclaimer}>{dict.support.disclaimer}</p>
          <dl className={styles.direct}>
            <ContactNumbers details={d} />
          </dl>
        </div>

        <div className={styles.invitation}>
          <h3>{t.inviteTitle}</h3>
          <p>{t.inviteText}</p>
          <Link
            href={localizedPath(locale, "contact")}
            className={styles.inviteCta}
          >
            <span>{t.inviteCta}</span>
            <span className={styles.arrowCircle} aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
                <path d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            </span>
          </Link>
        </div>
      </div>

      <div className={styles.connections}>
        <div className={styles.community}>
          <p className={styles.connectionLabel}>{t.groupsTitle}</p>
          <ul>
            {groups.map((group) => (
              <li key={group.label}>
                <a href={group.href} target="_blank" rel="noopener noreferrer">
                  <WhatsAppIcon className={styles.smallIcon} />
                  {group.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.email}>
          <p className={styles.connectionLabel}>{t.orWrite}</p>
          <CopyEmail email={d.email} copyLabel={t.copyEmail} copiedLabel={t.copiedEmail} className={styles.emailControl} />
        </div>
        <div className={styles.social}>
          <p className={styles.connectionLabel}>{dict.footer.followTitle}</p>
          <SocialLinks labels={dict.footer.social} className={styles.socialLinks} />
        </div>
      </div>
    </Section>
  );
}

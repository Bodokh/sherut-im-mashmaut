import Image from "next/image";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { lectureLabels } from "@/i18n/lecturers";
import { cn } from "@/lib/cn";
import { contactLinks } from "@/lib/contact";
import { teamMembers, type TeamMember } from "@/lib/team";
import { LectureDialog } from "./LectureDialog";
import styles from "./TeamProfiles.module.css";

const BIO_LINK_CLASS =
  "font-semibold text-brand-700 underline decoration-brand-300 underline-offset-4 transition-colors hover:text-brand-900";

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
      {copy.bioAfterDevShift}
    </>
  );
}

export function TeamProfiles({ locale, copy, view }: {
  locale: Locale;
  copy: Dictionary["teamPage"];
  view: "team" | "lectures";
}) {
  const showTeam = view === "team";
  const members = teamMembers(locale, copy);
  const profiles = showTeam ? members : members.filter(member => member.lecture);
  const Heading = showTeam ? "h2" : "h3";

  return (
    <ul className={styles.memberList}>
      {profiles.map(({ id, name, role, bio, image, imagePosition, email, lecture, serviceLead }, index) => (
        <li key={id} id={id} className={cn(
          styles.profile,
          lecture && styles.speaker,
          serviceLead && styles.serviceLead,
          image && !lecture && styles.compact,
        )}>
          {image ? (
            <div className={styles.portrait}>
              <Image
                src={image}
                alt=""
                fill
                preload={showTeam && index === 0}
                sizes={lecture ? "(max-width: 640px) 90vw, (max-width: 980px) 44vw, (max-width: 1440px) 22vw, 320px" : "112px"}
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
            <Heading>{name}</Heading>
            {showTeam && (
              <>
                <p className={styles.role}>{role}</p>
                <p className={styles.bio}>{name === copy.eran.name ? <EranBio copy={copy.eran} /> : bio}</p>
                <a
                  className={styles.email}
                  href={email ? `mailto:${email}` : `mailto:${contactLinks.officeEmailAddress}?subject=${encodeURIComponent(name)}`}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                    <rect x="2" y="5" width="20" height="14" rx="2" />
                    <path d="m3 6 9 7 9-7" />
                  </svg>
                  {!email && <span>{copy.office}</span>}
                  <bdi dir="ltr">{email ?? contactLinks.officeEmailAddress}</bdi>
                  <span className="sr-only"> · {name}</span>
                </a>
              </>
            )}
          </div>
          {lecture && <LectureDetails locale={locale} lecture={lecture} />}
        </li>
      ))}
    </ul>
  );
}

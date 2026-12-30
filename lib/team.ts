import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { lecturers, type Lecturer } from "@/i18n/lecturers";
import { media } from "@/lib/media";

export type TeamMember = {
  id: string;
  name: string;
  role: string;
  bio: string;
  email?: string;
  image?: string;
  imagePosition?: string;
  lecture?: Lecturer & { proposed?: boolean };
  serviceLead?: boolean;
};

export function teamMembers(locale: Locale, t: Dictionary["teamPage"]): TeamMember[] {
  const [odelia, hillel, roi, eshed] = t.members;
  const { eran } = t;
  const speakers = lecturers[locale];

  // Keep existing profile URLs stable even when cards move in the grid.
  return [
    { id: "team-member-1", ...t.daniel, image: media.danielBodokh, email: "daniel@imashmaut.co.il" },
    { id: "team-member-2", ...odelia, image: media.team[0], lecture: speakers.odelia },
    {
      id: "team-member-5",
      name: eran.name,
      role: eran.role,
      bio: `${eran.bioExperience} ${eran.bioBeforeDevShift}${eran.devshiftName}${eran.bioBetweenCompanies}${eran.aiCraftersName}${eran.bioAfterCompanies}`,
      image: media.eranBodokh,
      email: "eran@imashmaut.co.il",
    },
    ...(["hila", "liron", "tal"] as const).map((key) => ({
      id: `team-member-${key}`,
      name: speakers[key].name,
      role: t.lecturer,
      bio: speakers[key].role,
      ...media.speakers[key],
      lecture: { ...speakers[key], proposed: true },
    })),
    { id: "team-member-7", ...eshed, serviceLead: true, email: "eshed@imashmaut.co.il" },
    { id: "team-member-arava", ...t.arava, serviceLead: true, email: "aravalgot@imashmaut.co.il" },
    { id: "team-member-3", ...hillel },
    { id: "team-member-4", ...roi },
    { id: "team-member-6", ...t.talia },
  ];
}

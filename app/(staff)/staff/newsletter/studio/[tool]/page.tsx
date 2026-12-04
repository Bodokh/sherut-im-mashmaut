import { notFound } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { NewsletterNavigation } from "@/components/newsletter/Navigation";
import { getNewsletterLocale } from "@/lib/newsletter/locale";
import { isNewsletterCeo } from "@/lib/newsletter/managers";
import { requireSmsActor } from "@/lib/newsletter/session";
import { staffPublicPath } from "@/lib/staff-host";
import { StudioTool } from "./StudioTool";
import styles from "./tools.module.css";

const tools = {
  projects: { en: "Projects & calendar", he: "פרויקטים ולוח שנה" },
  insights: { en: "Insights", he: "נתונים ומגמות" },
  flows: { en: "Automations", he: "אוטומציות" },
  forms: { en: "Forms & events", he: "טפסים ואירועים" },
  mentoring: { en: "Mentoring", he: "ליווי" },
  limits: { en: "Limits & alerts", he: "מגבלות והתראות" },
};
export type Tool = keyof typeof tools;
function isTool(value: string): value is Tool {
  return Object.hasOwn(tools, value);
}

export default async function StudioPage({ params, searchParams }: {
  params: Promise<{ tool: string }>;
  searchParams: Promise<{ proposal?: string | string[] }>;
}) {
  const [actor, locale, { tool }, query] = await Promise.all([requireSmsActor(), getNewsletterLocale(), params, searchParams]);
  if (!isTool(tool)) notFound();
  const ceo = await isNewsletterCeo(actor.userId);
  if (tool === "mentoring" && !ceo) notFound();
  const proposal = z.uuid().optional().safeParse(query.proposal);
  if (!proposal.success || (proposal.data && tool !== "projects")) notFound();
  const root = staffPublicPath("/staff/newsletter");
  return <NewsletterNavigation current="/studio/projects" locale={locale} userId={actor.userId}>
    <nav className={styles.tools} aria-label={locale === "he" ? "כלי הסטודיו" : "Studio tools"}>
      {Object.entries(tools).map(([key, label]) => key === "mentoring" && !ceo ? null :
        <Link key={key} href={root + "/studio/" + key} prefetch={false}
          aria-current={key === tool ? "page" : undefined}>{label[locale]}</Link>)}
    </nav>
    <StudioTool key={[actor.userId, tool, proposal.data].join(":")} accountId={actor.userId}
      locale={locale} tool={tool} root={root} ceo={ceo} proposalId={proposal.data} />
  </NewsletterNavigation>;
}

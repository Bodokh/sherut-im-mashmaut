import { notFound } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { NewsletterNavigation } from "@/components/newsletter/Navigation";
import { getNewsletterLocale } from "@/lib/newsletter/locale";
import { isNewsletterCeo } from "@/lib/newsletter/managers";
import { requireSmsActor } from "@/lib/newsletter/session";
import { staffPublicPath } from "@/lib/staff-host";
import { StudioTool } from "./StudioTool";
import { CalendarDays, ChartNoAxesCombined, Workflow, ClipboardList, GraduationCap, BellRing } from "lucide-react";

const tools = {
  projects: { Icon: CalendarDays, en: "Projects & calendar", he: "פרויקטים ולוח שנה" },
  insights: { Icon: ChartNoAxesCombined, en: "Insights", he: "נתונים ומגמות" },
  flows: { Icon: Workflow, en: "Automations", he: "אוטומציות" },
  forms: { Icon: ClipboardList, en: "Forms & events", he: "טפסים ואירועים" },
  mentoring: { Icon: GraduationCap, en: "Mentoring", he: "ליווי" },
  limits: { Icon: BellRing, en: "Limits & alerts", he: "מגבלות והתראות" },
};
export type Tool = keyof typeof tools;
function isTool(value: string): value is Tool {
  return Object.hasOwn(tools, value);
}

export async function generateMetadata({ params }: { params: Promise<{ tool: string }> }) {
  const { tool } = await params;
  if (!isTool(tool)) notFound();
  return { title: tools[tool][await getNewsletterLocale()] };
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
  const links = Object.entries(tools).map(([key, { Icon, ...label }]) =>
    key === "mentoring" && !ceo ? null : (
      <Link key={key} href={root + "/studio/" + key} prefetch={false}
        aria-current={key === tool ? "page" : undefined}>
        <Icon size={16} aria-hidden />{label[locale]}
      </Link>
    ));
  return <NewsletterNavigation current="/studio/projects" locale={locale} userId={actor.userId}
    tools={{ current: tools[tool][locale], links }}>
    <StudioTool key={[actor.userId, tool, proposal.data].join(":")} accountId={actor.userId}
      locale={locale} tool={tool} root={root} ceo={ceo} proposalId={proposal.data} />
  </NewsletterNavigation>;
}

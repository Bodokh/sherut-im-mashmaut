import { StudioSurface } from "@local/newsletter-studio/StudioAppearance";
import theme from "./ImashmautTheme.module.css";
import type { ReactNode } from "react";
import Link from "next/link";
import { PanelsTopLeft, BookUser, ChartNoAxesCombined, Files, House, LogOut, MessageSquareText, Plug, Users, UsersRound } from "lucide-react";
import { localeInfo, type StudioLocale } from "@local/newsletter-studio/locale";
import { NewsletterFrame } from "@/components/mentoring/staff-frame";
import { resolveStaffIdentity } from "@/lib/mentoring/server/repository";
import { staffPublicPath } from "@/lib/staff-host";
import { canManageCommunications } from "@/lib/newsletter/managers";
import { studioText } from "@/lib/newsletter/locale";
import { StudioSelect } from "./StudioSelect";
import { LocaleSwitch } from "./LocaleSwitch";
import styles from "./Studio.module.css";
import nav from "./StudioSelect.module.css";

const tabs = [
  ["", "drafts", Files],
  ["/campaigns", "campaigns", ChartNoAxesCombined],
  ["/sms", "sms", MessageSquareText],
  ["/audience", "audience", UsersRound],
  ["/contacts", "contacts", BookUser],
  ["/studio/projects", "tools", PanelsTopLeft],
  ["/connections", "connections", Plug],
] as const;

export async function NewsletterNavigation({ current, locale, userId, tools, children }: {
  current: (typeof tabs)[number][0] | "/managers";
  locale: StudioLocale;
  userId: string;
  tools?: { current: string; links: ReactNode };
  children: ReactNode;
}) {
  // Use only the already-bound identity. A newsletter grant does not establish
  // a mentoring membership. Each page has already checked its own permissions.
  const [member, canManage] = await Promise.all([resolveStaffIdentity(userId), canManageCommunications(userId)]);
  const ceo = member?.role === "ceo";
  const he = locale === "he";
  const copy = {
    ...studioText[locale],
    contacts: he ? "אנשי קשר ורשימות" : "Contacts and lists",
    sms: "SMS",
    tools: he ? "כלי הסטודיו" : "Studio tools",
    connections: he ? "חיבורי MCP" : "MCP connections",
    ...(ceo && { audience: he ? "מנויים ופלחים" : "Subscribers", campaigns: he ? "קמפיינים במייל" : "Email campaigns" }),
  };
  const { languageTag, dir } = localeInfo(locale);
  const visibleTabs = tabs.filter(([path]) => canManage ||
    (path !== "/contacts" && path !== "/sms" && path !== "/studio/projects"));
  const active = visibleTabs.find(([path]) => path === current);
  const primary = (
    <nav aria-label={copy.studio} className={nav.tabs}>
      {visibleTabs.map(([path, label, Icon]) => (
        <Link key={path} href={staffPublicPath("/staff/newsletter" + path)} prefetch={false}
          data-divider={path === "/audience" || path === (canManage ? "/studio/projects" : "/connections") || undefined}
          aria-current={current === path ? (tools ? "location" : "page") : undefined}>
          <Icon size={17} aria-hidden />{copy[label]}
        </Link>
      ))}
    </nav>
  );
  const secondary = tools && canManage && (
    <nav aria-label={copy.tools} className={nav.tools}>{tools.links}</nav>
  );
  const content = (
    <div lang={languageTag} dir={dir} className="mx-auto w-full max-w-6xl px-4 py-5">
      {!member && (
        <nav className={styles.utilities} aria-label={copy.staff}>
          <Link href={staffPublicPath("/staff")} prefetch={false}><House size={16} aria-hidden />{copy.staff}</Link>
          <LocaleSwitch locale={locale} />
          <Link href={staffPublicPath("/staff/logout")} prefetch={false}><LogOut size={16} aria-hidden />{copy.signOut}</Link>
        </nav>
      )}
      <div className={nav.navigation}>
        <div className={nav.wide}>{primary}{secondary}</div>
        <StudioSelect icon={active?.[2] ?? Users} label={active ? copy[active[1]] : copy.permissions}
          tool={canManage ? tools?.current : undefined}>
          {secondary}{primary}
        </StudioSelect>
      </div>
      <div className={current === "/managers" ? "space-y-6" : undefined}>{children}</div>
    </div>
  );
  const toolbar = member && (
    <div className={styles.staffTools} lang={languageTag} dir={dir}>
      {ceo && <Link href={staffPublicPath("/staff/newsletter/managers")} prefetch={false} aria-label={copy.permissions}
        aria-current={current === "/managers" ? "page" : undefined}>
        <Users size={17} aria-hidden /><span className="hidden sm:inline">{copy.permissions}</span>
      </Link>}
      <LocaleSwitch locale={locale} />
    </div>
  );
  return (
    <NewsletterFrame communicationsAllowed={canManage} userId={userId} member={member && { displayName: member.displayName, role: member.role, departmentHead: member.departmentHead }} toolbar={toolbar}>
      <StudioSurface data-studio-theme="imashmaut" className={member ? theme.studio + " " + theme.embedded : theme.studio}>
        {content}
      </StudioSurface>
    </NewsletterFrame>
  );
}

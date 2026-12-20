"use client";

import { type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { StudioSurface } from "@local/newsletter-studio/StudioAppearance";
import theme from "@/components/newsletter/ImashmautTheme.module.css";
import { useAuth } from "@clerk/nextjs";
import type { StaffProfile } from "@/lib/mentoring/contracts";
import {
  ActivityIcon,
  ArrowLeftRightIcon,
  CalendarCheck2Icon,
  BellRingIcon,
  ClipboardCheckIcon,
  CheckCheckIcon,
  ContactRoundIcon,
  HomeIcon,
  LogOutIcon,
  MailIcon,
  MessageSquareTextIcon,
  BookUserIcon,
  PlugIcon,
  NetworkIcon,
  Settings2Icon,
  ShieldCheckIcon,
  UsersRoundIcon,
  UsersIcon,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/staff/ui/avatar";
import { Badge } from "@/components/staff/ui/badge";
import { Button } from "@/components/staff/ui/button";
import { Separator } from "@/components/staff/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/staff/ui/sidebar";
import { staffPublicPath, toStaffInternalPath } from "@/lib/staff-host";
import { initials } from "./format";
import { staffRoleLabel } from "./common";
import { hasExecutiveAccess } from "@/lib/mentoring/domain";

const navigation = [
  { href: "/staff", label: "האזור האישי שלי", icon: HomeIcon },
  { href: "/staff/participants", label: "החניכות", icon: UsersRoundIcon },
  { href: "/staff/contacts/new", label: "תיעוד קשר", icon: CalendarCheck2Icon },
  { href: "/staff/reminders", label: "התזכורות שלי", icon: BellRingIcon },
];
const management = [
  { href: "/staff/transfers", label: "העברות שיוך", icon: ArrowLeftRightIcon },
  { href: "/staff/reviews", label: "בקרה ואישורים", icon: CheckCheckIcon },
  { href: "/staff/oversight", label: "בקרה חודשית", icon: ClipboardCheckIcon },
  { href: "/staff/team", label: "הצוות", icon: ShieldCheckIcon },
  { href: "/staff/coordinators", label: "צוותי הרכזות", icon: UsersIcon },
  { href: "/staff/mentors", label: "כרטיסי חונכות", icon: ContactRoundIcon },
];
const ceoManagement = [{ href: "/staff/tree", label: "עץ הארגון", icon: NetworkIcon }];
const smsTools = [
  { href: "/staff/newsletter/contacts", label: "אנשי קשר ורשימות", icon: BookUserIcon },
  { href: "/staff/newsletter/sms", label: "קמפיינים ב־SMS", icon: MessageSquareTextIcon },
];
const accountTools = [
  { href: "/staff/conflicts", label: "עדכונים לבדיקה", icon: ActivityIcon },
  { href: "/staff/settings", label: "הגדרות", icon: Settings2Icon },
];
const newsletterTools = [
  { href: "/staff/newsletter", label: "סטודיו לדיוור", icon: MailIcon },
  { href: "/staff/newsletter/connections", label: "חיבורי MCP", icon: PlugIcon },
];

function NavigationItems({
  entries,
  pathname,
  badges,
}: {
  entries: typeof navigation;
  pathname: string;
  badges?: Readonly<Record<string, number>>;
}) {
  const { setOpenMobile } = useSidebar();
  const active = entries.find(item => item.href === pathname) ??
    entries.find(item => item.href !== "/staff" && pathname.startsWith(item.href + "/"));
  return (
    <SidebarMenu>
      {entries.map(({ href, label, icon: Icon }) => (
        <SidebarMenuItem key={href}>
          <SidebarMenuButton
            size="lg"
            isActive={active?.href === href}
            aria-current={active?.href === href ? (pathname === href ? "page" : "location") : undefined}
            render={<Link href={staffPublicPath(href)} onNavigate={() => setOpenMobile(false)} prefetch={href.startsWith("/staff/newsletter") ? false : undefined} />}
          >
            <Icon />
            <span className="flex-1 truncate">{label}</span>
            {(badges?.[href] ?? 0) > 0 && <Badge className="ms-auto">{badges?.[href]}</Badge>}
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

type SidebarActor = Pick<StaffProfile, "displayName" | "role" | "departmentHead">;

export function NewsletterFrame({ userId, member, communicationsAllowed, children, toolbar }: {
  userId: string;
  member: SidebarActor | null;
  communicationsAllowed: boolean;
  toolbar: ReactNode;
  children: ReactNode;
}) {
  const auth = useAuth();
  if (auth.isLoaded && auth.userId !== userId) {
    return <Link className="block p-6 underline" href={staffPublicPath("/staff")} prefetch={false}>חזרה לסביבת הצוות</Link>;
  }
  if (!member) return <main>{children}</main>;
  return <StaffFrame actor={member} newsletterAllowed communicationsAllowed={communicationsAllowed} studio toolbar={toolbar}>{children}</StaffFrame>;
}

// Only navigation is shared. Visiting the newsletter never loads mentoring
// cases, prepares an offline vault or starts the mentoring sync controller.
export function StaffFrame({ actor, newsletterAllowed, communicationsAllowed, toolbar, children, incomingTransfers = 0, studio = false }: {
  actor: SidebarActor;
  newsletterAllowed: boolean;
  communicationsAllowed: boolean;
  toolbar: ReactNode;
  children: ReactNode;
  studio?: boolean;
  incomingTransfers?: number;
}) {
  const pathname = toStaffInternalPath(usePathname());
  const tools = communicationsAllowed ? [...newsletterTools, ...smsTools] : newsletterTools;
  const executive = hasExecutiveAccess(actor);
  const isManagement = executive || actor.role === "coordinator";
  const managementEntries = executive ? [...management, ...ceoManagement] : management;
  const items = [
    ...navigation,
    ...(newsletterAllowed ? tools : []),
    ...(isManagement ? managementEntries : []),
    ...accountTools,
  ];
  const current = items.find((item) => item.href === pathname) ?? items.find(
    (item) =>
      (item.href !== "/staff" && pathname.startsWith(`${item.href}/`)),
  );
  const headerContent = (
    <>
      <div className="flex h-11 min-w-0 items-center gap-2">
        <SidebarTrigger aria-label="פתיחת תפריט ניווט" />
        <Separator
          orientation="vertical"
          aria-hidden="true"
          className="mx-1 data-vertical:h-5 data-vertical:self-center"
        />
        <p className="truncate text-sm font-medium">
          {current?.label ?? "סביבת הליווי"}
        </p>
      </div>
      {toolbar}
    </>
  );
  return (
    <SidebarProvider dir="rtl" lang="he" style={{ "--sidebar-width": "16.5rem" } as CSSProperties}>
      <a href="#mentoring-content" className="sr-only focus:not-sr-only">
        דילוג לתוכן
      </a>
      <Sidebar side="right" collapsible="offcanvas" aria-label="ניווט בסביבת הצוות">
        <SidebarHeader className="border-b border-sidebar-border px-5 py-7">
          <Link href={staffPublicPath("/staff")} className="flex items-center gap-3">
            <Image src="/images/logo-mark.png" alt="" width={44} height={44} />
            <span className="flex flex-col gap-1">
              <strong className="text-base font-semibold">
                שירות עם משמעות
              </strong>
              <span className="text-xs text-muted-foreground">
                מערך הליווי האישי
              </span>
            </span>
          </Link>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>הליווי האישי</SidebarGroupLabel>
            <SidebarGroupContent>
              <NavigationItems entries={navigation} pathname={pathname} />
            </SidebarGroupContent>
          </SidebarGroup>
          {newsletterAllowed && (
            <SidebarGroup>
              <SidebarGroupLabel>דיוור וחיבורים</SidebarGroupLabel>
              <SidebarGroupContent>
                <NavigationItems entries={tools} pathname={pathname} />
              </SidebarGroupContent>
            </SidebarGroup>
          )}
          {isManagement && (
            <SidebarGroup>
              <SidebarGroupLabel>ניהול ובקרה</SidebarGroupLabel>
              <SidebarGroupContent>
                <NavigationItems entries={managementEntries} pathname={pathname} badges={{ "/staff/transfers": incomingTransfers }} />
              </SidebarGroupContent>
            </SidebarGroup>
          )}
          <SidebarGroup>
            <SidebarGroupContent>
              <NavigationItems entries={accountTools} pathname={pathname} />
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="gap-4 p-5">
          <Separator />
          <div className="flex items-center gap-3">
            <Avatar className="size-11">
              <AvatarFallback>{initials(actor.displayName)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {actor.displayName}
              </p>
              <p className="text-xs text-muted-foreground">
                {staffRoleLabel(actor)}
              </p>
            </div>
            <Button
              size="icon"
              variant="ghost"
              aria-label="יציאה מהמערכת"
              nativeButton={false}
              render={<Link href={staffPublicPath("/staff/logout")} />}
            >
              <LogOutIcon />
            </Button>
          </div>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0">
        {studio ? (
          <header className="sticky top-0 z-20">
            <StudioSurface data-studio-theme="imashmaut" className={theme.header}>
              {headerContent}
            </StudioSurface>
          </header>
        ) : (
          <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-2 border-b bg-card px-4 md:px-6">
            {headerContent}
          </header>
        )}
        <div id="mentoring-content" tabIndex={-1}
          className={studio ? "min-w-0" : "mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 px-5 py-7 md:px-9 md:py-9"}>
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

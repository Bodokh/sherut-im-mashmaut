import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { LangToggle } from "./LangToggle";
import { MobileMenu } from "./MobileMenu";
import { UserWayAccessibilityTrigger } from "./UserWayAccessibilityTrigger";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { donationLink } from "@/lib/contact";
import { localizedPath, type SiteRouteKey } from "@/lib/routes";
import styles from "./Header.module.css";

const PRIMARY_ROUTES = ["lectures", "guidance", "videos", "gallery", "getInvolved", "faq", "contact"] as const;

type HeaderNavKey =
  | (typeof PRIMARY_ROUTES)[number]
  | "team"
  | "vision"
  | "about"
  | "organization"
  | "donate";

export type HeaderCopy = {
  brandName: string;
  joinMentoring: string;
  langName: string;
  nav: Pick<Dictionary["nav"], HeaderNavKey>;
  a11y: Pick<
    Dictionary["a11y"],
    | "skip"
    | "openMenu"
    | "closeMenu"
    | "menu"
    | "aboutMenu"
    | "langSwitch"
    | "accessibilityMenu"
  >;
};

export function buildHeaderCopy(dict: Dictionary): HeaderCopy {
  return {
    brandName: dict.brand.name,
    joinMentoring: dict.joinMentoring.title,
    langName: dict.langName,
    nav: {
      about: dict.nav.about,
      organization: dict.nav.organization,
      team: dict.nav.team,
      vision: dict.nav.vision,
      contact: dict.nav.contact,
      donate: dict.nav.donate,
      lectures: dict.nav.lectures,
      guidance: dict.nav.guidance,
      videos: dict.nav.videos,
      gallery: dict.nav.gallery,
      getInvolved: dict.nav.getInvolved,
      faq: dict.nav.faq,
    },
    a11y: {
      skip: dict.a11y.skip,
      openMenu: dict.a11y.openMenu,
      closeMenu: dict.a11y.closeMenu,
      menu: dict.a11y.menu,
      aboutMenu: dict.a11y.aboutMenu,
      langSwitch: dict.a11y.langSwitch,
      accessibilityMenu: dict.a11y.accessibilityMenu,
    },
  };
}

type AboutLink = { id: string; label: string; href: string; route?: SiteRouteKey };

function aboutLinks(locale: Locale, nav: HeaderCopy["nav"]): AboutLink[] {
  return [
    { id: "organization", label: nav.organization, href: localizedPath(locale, "about"), route: "about" },
    { id: "team", label: nav.team, href: localizedPath(locale, "team"), route: "team" },
    { id: "vision", label: nav.vision, href: `${localizedPath(locale, "home")}#manifesto` },
  ];
}

function Chevron() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4 w-4 opacity-70 transition-transform duration-200 ease-out-quart group-hover:rotate-180 group-focus-within:rotate-180"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Header({
  locale,
  currentRoute,
  copy,
}: {
  locale: Locale;
  currentRoute: SiteRouteKey;
  copy: HeaderCopy;
}) {
  const links = PRIMARY_ROUTES.map((id) => ({
    id,
    label: copy.nav[id],
    href: localizedPath(locale, id),
  }));
  const about = aboutLinks(locale, copy.nav);

  return (
    <header className={`fixed inset-x-0 top-0 z-[200] border-b border-line/80 bg-paper/90 shadow-soft backdrop-blur-md ${styles.home}`}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:inset-inline-start-4 focus:top-3 focus:z-[300] focus:rounded-full focus:bg-brand-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        {copy.a11y.skip}
      </a>

      <div className="shell flex h-[var(--header-h)] items-center justify-between gap-3">
        <Link
          href={localizedPath(locale, "home")}
          aria-label={copy.brandName}
          className="inline-flex min-w-0 shrink-0 rounded-lg text-ink-950 transition-opacity hover:opacity-85"
        >
          <Logo name={copy.brandName} className={styles.headerLogo} priority />
        </Link>

        <Link className={styles.joinBubble} href={`${localizedPath(locale, "guidance")}#join`}>
          <svg viewBox="0 0 32 32" width="32" height="32" fill="none" aria-hidden="true">
            <path fill="#dceee2" d="M16 2C8.2 2 2 7.4 2 14.3c0 3.7 1.8 6.9 4.5 9.1L5 30l7.4-3.8c1.2.3 2.4.4 3.6.4 7.8 0 14-5.4 14-12.3S23.8 2 16 2Z" />
            <path fill="#295e50" d="M16 21s-7-4.1-7-8.3a3.8 3.8 0 0 1 7-2 3.8 3.8 0 0 1 7 2C23 17 16 21 16 21Z" />
          </svg>
          {copy.joinMentoring}
        </Link>

        <nav aria-label={copy.a11y.menu} className="hidden items-center gap-0.5 xl:flex">
          <div className="group relative">
            <Link
              href={`${localizedPath(locale, "home")}#about`}
              aria-haspopup="true"
              className="inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-[0.95rem] font-medium text-ink-700 transition-colors hover:bg-brand-50 hover:text-brand-800"
            >
              {copy.nav.about}
              <Chevron />
            </Link>
            <div
              role="group"
              aria-label={copy.a11y.aboutMenu}
              className="invisible absolute inset-inline-start-0 top-full w-56 translate-y-1 pt-2 opacity-0 transition-[opacity,transform,visibility] duration-200 ease-out-quart group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100"
            >
              <ul className="rounded-2xl border border-line bg-paper p-2 shadow-lift">
                {about.map((link) => (
                  <li key={link.id}>
                    <Link
                      href={link.href}
                      aria-current={link.route === currentRoute ? "page" : undefined}
                      className="block rounded-xl px-3.5 py-2.5 text-[0.95rem] font-medium text-ink-700 transition-colors hover:bg-brand-50 hover:text-brand-800"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {links.map((link) => (
            <Link
              key={link.id}
              href={link.href}
              aria-current={currentRoute === link.id ? "page" : undefined}
              className="rounded-full px-3.5 py-2 text-[0.95rem] font-medium text-ink-700 transition-colors hover:bg-brand-50 hover:text-brand-800"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1.5">
          <UserWayAccessibilityTrigger label={copy.a11y.accessibilityMenu} />

          <div className="hidden items-center gap-1.5 sm:flex">
            <LangToggle
              locale={locale}
              label={copy.langName}
              a11yLabel={copy.a11y.langSwitch}
              currentRoute={currentRoute}
              className="text-ink-700 hover:bg-brand-50 hover:text-brand-800"
            />
            <Button href={donationLink} external variant="give">
              {copy.nav.donate}
            </Button>
          </div>

          <MobileMenu
            openLabel={copy.a11y.openMenu}
            closeLabel={copy.a11y.closeMenu}
            menuLabel={copy.a11y.menu}
          >
            <p className="border-b border-line/70 py-4 font-display text-2xl font-bold text-ink-900">
              {copy.nav.about}
            </p>
            <ul className="border-b border-line/70 pb-4 pt-1">
              {about.map((link) => (
                <li key={link.id}>
                  <Link
                    href={link.href}
                    aria-current={link.route === currentRoute ? "page" : undefined}
                    className="block py-2.5 ps-4 text-lg font-semibold text-ink-700 transition-colors hover:text-brand-700"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>

            {links.map((link, index) => (
              <Link
                key={link.id}
                href={link.href}
                aria-current={currentRoute === link.id ? "page" : undefined}
                style={{ transitionDelay: `${60 + index * 35}ms` }}
                className="border-b border-line/70 py-4 font-display text-2xl font-bold text-ink-900 transition-colors duration-300 hover:text-brand-700"
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-6 flex items-center gap-3">
              <Button href={donationLink} external variant="give" size="lg" arrow className="flex-1">
                {copy.nav.donate}
              </Button>
              <LangToggle
                locale={locale}
                label={copy.langName}
                a11yLabel={copy.a11y.langSwitch}
                currentRoute={currentRoute}
                className="min-h-12 border border-line text-ink-800"
              />
            </div>
          </MobileMenu>
        </div>
      </div>
    </header>
  );
}

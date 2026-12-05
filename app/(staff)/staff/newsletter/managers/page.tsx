import { StudioDropdown } from "@local/newsletter-studio/StudioDropdown";
import { clerkClient } from "@clerk/nextjs/server";
import { notFound } from "next/navigation";
import { getVerifiedIdentity } from "@/lib/mentoring/server/auth";
import { NewsletterNavigation } from "@/components/newsletter/Navigation";
import { getNewsletterLocale, studioText } from "@/lib/newsletter/locale";
import { managerGrants } from "@/lib/newsletter/managers";
import type { ManagerRow } from "@/lib/newsletter/manager-directory";
import { ManagerDirectory } from "./ManagerDirectory";
import { updateNewsletterManager } from "./actions";

const access = {
  he: {
    title: "הרשאות ניהול דיוור",
    summary: "מנהלי דיוור יכולים לערוך ולשלוח מיילים ולנהל מנויים. מנהלי תקשורת יכולים גם לנהל אנשי קשר ולשלוח הודעות בתשלום. לשינוי תפקיד יש להזין שוב את כתובת המייל ולבחור תפקיד חדש. ההרשאות למערכת הליווי נפרדות.",
    email: "כתובת המייל הראשית והמאומתת של חשבון קיים",
    role: "תפקיד", choose: "בחירת תפקיד", emailOnly: "ניהול דיוור במייל", communications: "ניהול תקשורת כולל הודעות בתשלום",
    grant: "שמירת הרשאה",
    heading: "הרשאות שניתנו",
    empty: "טרם נוספו מנהלי דיוור. למנכ״ל יש גישה קבועה.",
    directoryFailed: "חלק מפרטי החשבונות אינם זמינים כרגע. אפשר לחפש לפי מזהה חשבון.",
    messages: {
      granted: "הרשאת הניהול נשמרה.",
      existing: "לחשבון הזה כבר יש את התפקיד הזה.",
      ceo: "לחשבון הזה כבר יש גישה מתוקף תפקיד המנכ״ל.",
      inactive: "חשבון הצוות הזה אינו פעיל.",
      revoked: "הרשאת ניהול הדיוור הוסרה.",
      invalid: "יש לבדוק את הפרטים ולנסות שוב.",
      missing: "לא נמצא חשבון פעיל שהכתובת הזו היא הכתובת הראשית והמאומתת שלו.",
      unavailable: "לא ניתן לעדכן הרשאות כרגע. יש לנסות שוב.",
    },
  },
  en: {
    title: "Newsletter permissions",
    summary: "Email managers can edit drafts, manage subscribers and send email. Communications managers can also manage contacts and send paid messages. Enter an existing manager’s email again to change their role. Mentoring access is separate.",
    email: "Verified primary email of an existing account",
    role: "Role", choose: "Choose a role", emailOnly: "Email manager", communications: "Communications manager · includes paid messages",
    grant: "Save access",
    heading: "Newsletter managers",
    empty: "No newsletter managers yet. The CEO always has access.",
    directoryFailed: "Some account details are unavailable. You can still search by account ID.",
    messages: {
      granted: "Manager access saved.",
      existing: "This account already has that role.",
      ceo: "The CEO already has newsletter access.",
      inactive: "This staff account is inactive.",
      revoked: "Newsletter access revoked.",
      invalid: "Check the details and try again.",
      missing: "No active account has this verified primary email.",
      unavailable: "Couldn’t update permissions. Please try again.",
    },
  },
};

async function directory(grants: NonNullable<Awaited<ReturnType<typeof managerGrants>>>) {
  const profiles = new Map<string, { label: string; inactive: boolean }>();
  if (grants.length) {
    const clerk = await clerkClient();
    for (let i = 0; i < grants.length; i += 100) {
      const ids = grants.slice(i, i + 100).map(grant => grant.id);
      const { data } = await clerk.users.getUserList({ userId: ids, limit: 100 });
      for (const user of data) {
        const label = [user.fullName, user.primaryEmailAddress?.emailAddress].filter(Boolean).join(" · ");
        profiles.set(user.id, { label, inactive: Boolean(user.banned || user.locked || user.deprovisioned) });
      }
    }
  }
  return profiles;
}

export async function generateMetadata() {
  const locale = await getNewsletterLocale();
  return { title: studioText[locale].permissions };
}

export default async function ManagersPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string | string[] }>;
}) {
  const identity = await getVerifiedIdentity();
  if (!identity) notFound();
  const grants = await managerGrants(identity.userId);
  if (!grants) notFound();

  // Revocation must remain available even for deleted Clerk accounts.
  const profiles = await directory(grants).catch(() => null);
  const rows = grants.map<ManagerRow>(({ id, grantedAt, active, communications }) => {
    const profile = profiles?.get(id);
    const status = active === false || profile?.inactive ? "inactive"
      : !profile ? "unknown" : active ? "staff" : "newsletter";
    return { id, grantedAt, communications, label: profile?.label || id, status };
  });
  const { result } = await searchParams;
  const locale = await getNewsletterLocale();
  const copy = access[locale];
  const { messages } = copy;
  const message = typeof result === "string" && Object.hasOwn(messages, result)
    ? messages[result as keyof typeof messages] : null;

  return (
    <NewsletterNavigation current="/managers" locale={locale} userId={identity.userId}>
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">{copy.title}</h1>
        <p>{copy.summary}</p>
      </div>
      <form action={updateNewsletterManager} className="flex flex-wrap items-end gap-3 rounded-xl bg-[var(--studio-surface)] p-4">
        <label className="min-w-0 grow">
          {copy.email}
          <input required type="email" dir="ltr" name="email" maxLength={320} autoComplete="off"
            className="mt-2 block min-h-11 w-full rounded-lg border border-[var(--studio-field-border)] bg-[var(--studio-surface)] px-3" />
        </label>
        <label className="min-w-0 max-w-full">
          {copy.role}
          <StudioDropdown required name="role" defaultValue="" className="mt-2 block min-h-11 w-full rounded-lg border border-[var(--studio-field-border)] bg-[var(--studio-surface)] px-3">
            <option value="" disabled>{copy.choose}</option>
            <option value="email">{copy.emailOnly}</option>
            <option value="communications">{copy.communications}</option>
          </StudioDropdown>
        </label>
        <button name="operation" value="grant" className="min-h-11 rounded-lg bg-[var(--studio-accent)] px-5 text-[var(--studio-on-accent)]">
          {copy.grant}
        </button>
      </form>
      {message && <p role="status" className="rounded-lg bg-[var(--studio-accent-soft)] p-3">{message}</p>}
      <section>
        <h2 className="mb-3 text-xl font-semibold">{copy.heading}</h2>
        {!profiles && <p role="alert" className="mb-3 rounded-lg bg-[var(--studio-warning-soft)] p-3 text-[var(--studio-warning)]">{copy.directoryFailed}</p>}
        {rows.length ? <ManagerDirectory rows={rows} locale={locale} /> : <p>{copy.empty}</p>}
      </section>
    </NewsletterNavigation>
  );
}

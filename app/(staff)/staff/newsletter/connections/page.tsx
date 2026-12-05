import { ChartNoAxesCombined, ContactRound, Files, MessageSquareText, ShieldCheck, UsersRound } from "lucide-react";
import { NewsletterNavigation } from "@/components/newsletter/Navigation";
import { getNewsletterLocale } from "@/lib/newsletter/locale";
import { requireNewsletterActor } from "@/lib/newsletter/session";
import { contactListScope, draftScope, reportScope, segmentScope, smsDraftScope, staffConnection } from "@/lib/staff-mcp/config";
import { onboarding } from "@/lib/staff-mcp/onboarding";
import { ServerAddress } from "./ServerAddress";

const messages = {
  en: {
    title: "Connect your AI assistant",
    intro: "Create a newsletter in your chat, then open the private preview link to review it in the studio.",
    local: "Local development only",
    configured: "MCP server address",
    unavailable: "Setup required",
    setup: "Ask your staff administrator to configure the MCP server and OAuth sign-in.",
    connect: "Add this URL as a remote MCP server in your AI app and choose OAuth. Leave the client ID and secret blank. Sign in with your staff account, check the app name and domain, and approve only the permissions you need.",
    both: "Compatible apps can connect automatically using CIMD or dynamic registration.",
    dcr: "Use an app that supports dynamic client registration (DCR).",
    cimd: "Use an app that supports Client ID Metadata Documents (CIMD).",
    disabled: "Automatic setup is off for this environment. Ask your administrator to enable client onboarding in Clerk once for the whole environment.",
    unknown: "We couldn’t verify automatic setup. Refresh to check again. Existing connections may still work.",
    localHint: "Only clients running on this computer can reach this address.",
    permissions: "What your assistant can access",
    required: "Required",
    optional: "Optional",
    drafts: "Read, create and edit drafts using the newsletter template.",
    segments: "View audience segments and recipient counts.",
    reports: "Read campaign summaries, delivery and engagement totals.",
    ceo: "Optional · CEO or communications manager",
    sms: "Create an unsent SMS template and open it in Staff to choose recipients.",
    lists: "View list names and counts or create an empty list. Also allows reading and editing personalized workflow drafts and, with report access, viewing their campaign reports.",
    combined: "With SMS drafts and contact lists enabled, add segments to estimate costs and propose a combined email and SMS campaign. Add reports for performance trends and suggestions.",
    privacy: "Drafts may contain personal details. The assistant cannot browse individual contact records, change consent or send messages. Staff approve campaigns in the studio.",
  },
  he: {
    title: "חיבור לעוזר הבינה המלאכותית",
    intro: "אפשר ליצור דיוור בצ׳אט ולפתוח את הקישור הפרטי לתצוגה מקדימה בסטודיו.",
    local: "לפיתוח מקומי בלבד",
    configured: "כתובת שרת MCP",
    unavailable: "נדרשת הגדרה",
    setup: "יש לפנות למנהל המערכת להגדרת שרת MCP והתחברות באמצעות OAuth.",
    connect: "מוסיפים את הכתובת באפליקציית הצ׳אט כשרת MCP מרוחק ובוחרים ב־OAuth. משאירים את שדות מזהה הלקוח והסוד ריקים. נכנסים עם חשבון הצוות, בודקים את שם האפליקציה ואת הדומיין שלה ומאשרים רק את ההרשאות הנחוצות.",
    both: "אפליקציות תומכות יכולות להתחבר אוטומטית באמצעות CIMD או רישום דינמי.",
    dcr: "יש להשתמש באפליקציה שתומכת ברישום לקוחות דינמי (DCR).",
    cimd: "יש להשתמש באפליקציה שתומכת בזיהוי לקוחות באמצעות מסמך מטא־נתונים (CIMD).",
    disabled: "החיבור האוטומטי כבוי בסביבה הזו. יש לבקש ממנהל המערכת להפעיל אותו פעם אחת ב־Clerk עבור כל הסביבה.",
    unknown: "לא הצלחנו לבדוק אם החיבור האוטומטי זמין. אפשר לרענן ולנסות שוב. ייתכן שחיבורים קיימים עדיין פעילים.",
    localHint: "הכתובת זמינה רק לאפליקציות שפועלות במחשב הזה.",
    permissions: "הרשאות הגישה של העוזר",
    required: "חובה",
    optional: "לבחירה",
    drafts: "קריאה, יצירה ועריכה של טיוטות באמצעות תבנית הדיוור.",
    segments: "צפייה בפלחי קהל ובמספר הנמענים בכל פלח.",
    reports: "צפייה בסיכומי קמפיינים ובנתוני מסירה ומעורבות מצטברים.",
    ceo: "לבחירה · למנכ״ל או למנהלי תקשורת",
    sms: "יצירת תבנית SMS ללא שליחה ופתיחתה במערכת הצוות לבחירת נמענים.",
    lists: "צפייה בשמות הרשימות ובמספר אנשי הקשר ויצירת רשימה ריקה. ההרשאה מאפשרת גם לקרוא ולערוך טיוטות אישיות של תהליכי עבודה, ועם הרשאה לדוחות גם לצפות בדוחות שלהן.",
    combined: "אחרי מתן הרשאות לטיוטות SMS ולרשימות אנשי קשר, אפשר להוסיף הרשאה לפלחי קהל כדי לקבל אומדן עלויות והצעה לקמפיין משולב בדוא״ל ובמסרונים. הרשאה לדוחות מאפשרת לקבל מגמות והמלצות.",
    privacy: "טיוטות עשויות להכיל פרטים אישיים. לעוזר אין גישה לכרטיסי אנשי הקשר ואין לו אפשרות לשנות הסכמה או לשלוח הודעות. אישור השליחה נעשה בסטודיו.",
  },
};

export async function generateMetadata() {
  const locale = await getNewsletterLocale();
  return { title: messages[locale].title };
}

export default async function ConnectionsPage() {
  const actor = await requireNewsletterActor();
  const locale = await getNewsletterLocale();
  const copy = messages[locale];
  const config = staffConnection();
  const method = config ? await onboarding(config.metadata.authorization_servers[0]) : null;
  const local = config?.origin.startsWith("http://localhost:");
  const permissions = [
    [draftScope, Files, copy.drafts, copy.required],
    [segmentScope, UsersRound, copy.segments, copy.optional],
    [reportScope, ChartNoAxesCombined, copy.reports, copy.optional],
    [smsDraftScope, MessageSquareText, copy.sms, copy.ceo],
    [contactListScope, ContactRound, copy.lists, copy.ceo],
  ] as const;

  return (
    <NewsletterNavigation current="/connections" locale={locale} userId={actor.userId}>
      <section className="space-y-4 rounded-2xl bg-[var(--studio-primary)] p-5 text-[var(--studio-on-primary)] sm:p-8">
        <p className="text-sm font-semibold text-[#a7eddb]">
          {!config ? copy.unavailable : local ? copy.local : copy.configured}
        </p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{copy.title}</h1>
        <p className="text-lg">{copy.intro}</p>
        {config && method ? (
          <>
            <ServerAddress url={config.metadata.resource} locale={locale} />
            <p className="max-w-3xl font-medium">{copy[method]}</p>
            {method !== "disabled" && method !== "unknown" && (
              <p className="max-w-3xl leading-relaxed text-slate-200">{copy.connect}</p>
            )}
            {local && <p className="text-sm text-[#a7eddb]">{copy.localHint}</p>}
          </>
        ) : <p className="text-slate-200">{copy.setup}</p>}
      </section>
      <section className="mt-7">
        <h2 className="mb-3 text-xl font-semibold">{copy.permissions}</h2>
        <ul className="divide-y divide-[var(--studio-border)] rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)]">
          {permissions.map(([scope, Icon, description, requirement]) => (
            <li key={scope} className="flex items-start gap-3 p-4 sm:items-center sm:gap-5 sm:px-6">
              <Icon className="mt-1 shrink-0 text-[var(--studio-accent)] sm:mt-0" size={21} aria-hidden />
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                <code dir="ltr" className="break-all text-sm font-semibold">{scope}</code>
                <span className="text-sm font-medium text-[var(--studio-muted)]">{requirement}</span>
                <p className="w-full">{description}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 max-w-3xl leading-7">{copy.combined}</p>
        <p className="mt-4 flex items-start gap-2 text-sm leading-6 text-[var(--studio-muted)]">
          <ShieldCheck className="mt-0.5 shrink-0 text-[var(--studio-accent)]" size={19} aria-hidden />
          {copy.privacy}
        </p>
      </section>
    </NewsletterNavigation>
  );
}

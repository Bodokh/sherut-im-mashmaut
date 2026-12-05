import { ChartNoAxesCombined, ContactRound, Files, MessageSquareText, ShieldCheck, UsersRound } from "lucide-react";
import { NewsletterNavigation } from "@/components/newsletter/Navigation";
import { getNewsletterLocale } from "@/lib/newsletter/locale";
import { requireNewsletterActor } from "@/lib/newsletter/session";
import { contactListScope, draftScope, reportScope, segmentScope, smsDraftScope, staffConnection } from "@/lib/staff-mcp/config";
import { ServerAddress } from "./ServerAddress";

const messages = {
  en: {
    title: "Connect your AI assistant",
    intro: "Create a newsletter in your chat, then open the private preview link to review it in the studio.",
    local: "Local development only",
    configured: "MCP server address",
    unavailable: "Setup required",
    setup: "Ask your staff administrator to configure the MCP server and OAuth sign-in.",
    connect: "Your administrator must register the OAuth client and its redirect URL in Clerk first. Then add this URL as a remote MCP server in your AI app. Choose OAuth, sign in with your staff account and review the permissions. Check the connection status in your AI app.",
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
    connect: "תחילה יש לרשום ב־Clerk את לקוח ה־OAuth ואת כתובת החזרה שלו. לאחר מכן באפליקציית הצ׳אט מוסיפים את הכתובת כשרת MCP מרוחק, בוחרים ב־OAuth, נכנסים עם חשבון הצוות ובודקים את ההרשאות. מצב החיבור מופיע באפליקציית הצ׳אט.",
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

export default async function ConnectionsPage() {
  const actor = await requireNewsletterActor();
  const locale = await getNewsletterLocale();
  const copy = messages[locale];
  const config = staffConnection();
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
      <section className="space-y-4 rounded-2xl bg-[var(--studio-primary)] p-5 text-white sm:p-8">
        <p className="text-sm font-semibold text-[#a7eddb]">
          {!config ? copy.unavailable : local ? copy.local : copy.configured}
        </p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{copy.title}</h1>
        <p className="text-lg">{copy.intro}</p>
        {config ? (
          <>
            <ServerAddress url={config.metadata.resource} locale={locale} />
            <p className="max-w-3xl leading-relaxed text-slate-200">{copy.connect}</p>
            {local && <p className="text-sm text-[#a7eddb]">{copy.localHint}</p>}
          </>
        ) : <p className="text-slate-200">{copy.setup}</p>}
      </section>
      <section className="mt-7">
        <h2 className="mb-3 text-xl font-semibold">{copy.permissions}</h2>
        <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
          {permissions.map(([scope, Icon, description, requirement]) => (
            <li key={scope} className="flex items-start gap-3 p-4 sm:items-center sm:gap-5 sm:px-6">
              <Icon className="mt-1 shrink-0 text-[var(--studio-accent)] sm:mt-0" size={21} aria-hidden />
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                <code dir="ltr" className="break-all text-sm font-semibold">{scope}</code>
                <span className="text-sm font-medium text-[#496272]">{requirement}</span>
                <p className="w-full">{description}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 max-w-3xl leading-7">{copy.combined}</p>
        <p className="mt-4 flex items-start gap-2 text-sm leading-6 text-[#496272]">
          <ShieldCheck className="mt-0.5 shrink-0 text-[var(--studio-accent)]" size={19} aria-hidden />
          {copy.privacy}
        </p>
      </section>
    </NewsletterNavigation>
  );
}

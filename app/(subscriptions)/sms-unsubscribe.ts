import { privateHeaders } from "@/lib/mentoring/server/http";
import { sms } from "@/lib/newsletter/sms-services";

type Context = { params: Promise<{ token: string }> };

const messages = {
  confirm: {
    he: "הסרה מרשימת המסרונים",
    en: "Unsubscribe from SMS",
    detailHe: "להפסיק לקבל עדכונים במסרונים למספר שקיבל את הקישור? ההרשמה לדיוור בדוא״ל לא תשתנה.",
    detailEn: "Stop SMS updates to the number that received this link? Your email preferences will stay the same.",
  },
  done: {
    he: "ההסרה הושלמה",
    en: "Unsubscribed",
    detailHe: "לא נשלח עוד עדכונים במסרונים למספר הזה. ההרשמה לדיוור בדוא״ל לא השתנתה.",
    detailEn: "We won’t send any more SMS updates to this number. Your email preferences are unchanged.",
  },
  invalid: {
    he: "הקישור אינו תקין",
    en: "Invalid link",
    detailHe: "יש לפתוח את הקישור המלא מהמסרון האחרון שקיבלת.",
    detailEn: "Open the full link in your most recent text message.",
  },
  browser: {
    he: "יש לפתוח את הקישור בדפדפן",
    en: "Open the link in your browser",
    detailHe: "לא הצלחנו לאמת את הבקשה. יש לפתוח את הקישור המקורי מהמסרון בדפדפן המכשיר ולאשר שם את ההסרה.",
    detailEn: "We couldn’t verify the request. Open the original SMS link in your device’s browser and confirm there.",
  },
  retry: {
    he: "לא ניתן לאשר את ההסרה כרגע",
    en: "We couldn’t confirm your request",
    detailHe: "אפשר לנסות שוב בעוד כמה רגעים.",
    detailEn: "Please try again in a moment.",
  },
};

// Render only fixed copy. Do not serialize the recipient token, load analytics,
// or include a form action URL. The browser posts to the same document.
function renderPage(state: keyof typeof messages, status: number, bilingual: boolean) {
  const copy = messages[state];
  const confirm = state === "confirm" || state === "retry";
  return new Response(`<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${copy.he} · שירות עם משמעות</title>
<style>
* { box-sizing:border-box }
body { margin:0; padding:1rem; min-height:100vh; min-height:100svh; display:grid; place-items:center;
  color:#102d40; background:#eff5f6; font:1.0625rem/1.55 system-ui,Arial,sans-serif }
main { width:min(100%,29rem); padding:clamp(1.25rem,5vw,2rem); border:1px solid #d6e2e7; border-radius:1.5rem;
  background:white; box-shadow:0 12px 40px #102d400c; text-align:center; overflow-wrap:anywhere }
header { display:flex; justify-content:center; align-items:center; gap:.7rem; font-weight:700 }
h1,h2 { font-size:1.35rem; line-height:1.3; margin:1.3rem 0 .4rem }
p { color:#405c6a; margin:0 }
section { margin:1.25rem 0 0; border-top:1px solid #d6e2e7 }
button { border:none; border-radius:.8rem; font:inherit; font-weight:650; min-height:3rem;
  width:100%; padding:.8rem; margin-top:1.5rem; background:#10695e; color:white; cursor:pointer }
button:hover { background:#08554c }
button:focus-visible { outline:3px solid #102d40; outline-offset:4px }
button span { display:block; font-size:.95rem }
</style>
</head>
<body><main>
<header><img src="/images/logo-mark.png" alt="" width="44" height="44">שירות עם משמעות</header>
<h1>${copy.he}</h1><p>${copy.detailHe}</p>
${bilingual ? `<section lang="en" dir="ltr"><h2>${copy.en}</h2><p>${copy.detailEn}</p></section>` : ""}
${confirm ? `<form method="post"><button type="submit" name="confirm" value="unsubscribe">${bilingual ? 'אישור הסרה ממסרונים<span lang="en" dir="ltr">Confirm SMS unsubscribe</span>' : "אישור הסרה"}</button></form>` : ""}
</main></body></html>`, {
    status,
    headers: {
      ...privateHeaders,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
    },
  });
}

async function confirmed(request: Request) {
  const mime = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (!request.body || mime !== "application/x-www-form-urlencoded") return false;
  const expected = "confirm=unsubscribe";
  const reader = request.body.getReader();
  let offset = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return offset === expected.length;
      for (const byte of value) {
        if (byte !== expected.charCodeAt(offset++)) {
          await reader.cancel();
          return false;
        }
      }
    }
  } catch {
    return false;
  } finally {
    reader.releaseLock();
  }
}

export function smsUnsubscribeHandlers(format: "short" | "legacy") {
  const tokenPattern = format === "short" ? /^[A-Za-z0-9_-]{22}$/ : /^[A-Za-z0-9_-]{32}$/;
  const page = (state: keyof typeof messages, status: number) => renderPage(state, status, format === "legacy");

  async function GET(_request: Request, { params }: Context) {
    return tokenPattern.test((await params).token) ? page("confirm", 200) : page("invalid", 400);
  }

  async function POST(request: Request, { params }: Context) {
    const { token } = await params;
    if (!tokenPattern.test(token)) return page("invalid", 400);
    const site = request.headers.get("sec-fetch-site");
    const origin = request.headers.get("origin");
    // A no-referrer form may carry Origin: null even on a same-origin POST.
    if ((site && site !== "same-origin") ||
        (origin !== new URL(request.url).origin && !(site === "same-origin" && (!origin || origin === "null")))) {
      return page("browser", 403);
    }
    if (!(await confirmed(request))) return page("invalid", 400);
    try {
      return await sms.unsubscribe(token) ? page("done", 200) : page("invalid", 410);
    } catch {
      return page("retry", 503);
    }
  }

  return { GET, POST };
}

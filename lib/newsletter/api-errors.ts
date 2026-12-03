import { resolveStudioLocale } from "@local/newsletter-studio/locale";
import { errorMessages, type StudioErrorCode } from "@local/newsletter-studio/locales/errors";
import { privateHeaders } from "../mentoring/server/http";

export function newsletterFailure(request: Request) {
  const locale = resolveStudioLocale(request.headers.get("X-Newsletter-Locale"), "he");
  const messages = errorMessages[locale];
  return (status: number, key: StudioErrorCode) => {
    const error = Object.hasOwn(messages, key) ? messages[key] : messages.unavailable;
    const body = key === "approved" || key === "conflict" ? { error, code: key } : { error };
    return Response.json(body, { status, headers: privateHeaders });
  };
}

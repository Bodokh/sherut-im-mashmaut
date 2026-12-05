"use client";

import { useCallback } from "react";
import type { StudioLocale } from "@local/newsletter-studio/locale";

export function useNewsletterRequest(accountId: string, locale: StudioLocale) {
  return useCallback(async (operation: string, input: unknown) => {
    const response = await fetch("/api/staff/newsletter/operations", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Mentoring-Account": accountId, "X-Newsletter-Locale": locale },
      body: JSON.stringify({ operation, input }),
      cache: "no-store",
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      const message = result?.error || (locale === "he" ? "הפעולה לא הושלמה. נסי שוב." : "The request failed. Please try again.");
      throw Object.assign(new Error(message), { status: response.status });
    }
    return result.data;
  }, [accountId, locale]);
}

"use client";

import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import type { StudioLocale } from "@local/newsletter-studio/locale";

const messages = {
  en: { label: "MCP server URL", copy: "Copy URL", copied: "URL copied", manual: "URL selected. Use your device’s Copy command." },
  he: { label: "כתובת שרת MCP", copy: "העתקת הכתובת", copied: "הכתובת הועתקה", manual: "הכתובת מסומנת. אפשר להעתיק אותה באמצעות פעולת ההעתקה במכשיר." },
};

export function ServerAddress({ url, locale }: { url: string; locale: StudioLocale }) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"copied" | "manual" | null>(null);
  const copy = messages[locale];

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      input.current?.focus();
      input.current?.select();
      setStatus("manual");
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input ref={input} aria-label={copy.label} dir="ltr" value={url} readOnly
          onFocus={event => event.currentTarget.select()}
          className="min-h-12 min-w-0 flex-1 rounded-lg border border-[var(--studio-field-border)] bg-[var(--studio-surface)] px-3 font-mono text-sm text-[var(--studio-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a7eddb]" />
        <button type="button" onClick={copyUrl}
          className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#a7eddb] px-5 font-semibold text-[#102d40] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
          {status === "copied" ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
          {copy.copy}
        </button>
      </div>
      <p role="status" className="text-sm text-[#a7eddb] not-empty:mt-2">{status && copy[status]}</p>
    </div>
  );
}

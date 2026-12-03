import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { dir, isLocale } from "@/i18n/config";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// Links contain a bearer token. Keep these pages free of third-party scripts.
export default async function SubscriptionLayout({ children, params }: {
  children: ReactNode; params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <html lang={locale} dir={dir(locale)}>
    <body style={{ margin: 0, font: "17px Arial, Helvetica, sans-serif" }}>{children}</body>
  </html>;
}

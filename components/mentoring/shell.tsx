"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { NewsletterHome } from "@/components/newsletter/NewsletterHome";
import { resolveStudioLocale, type StudioLocale } from "@local/newsletter-studio/locale";
import { useAuth } from "@clerk/nextjs";
import { ActivityIcon, ArrowRightIcon, CloudOffIcon, RefreshCwIcon, ShieldCheckIcon } from "lucide-react";
import { StaffFrame } from "./staff-frame";
import { pendingIncomingTransferCount } from "./transfer-state";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/staff/ui/alert";
import { Badge } from "@/components/staff/ui/badge";
import { Button } from "@/components/staff/ui/button";
import { Skeleton } from "@/components/staff/ui/skeleton";
import { useWorkspace } from "@/lib/mentoring/workspace-client";
import { staffPublicPath } from "@/lib/staff-host";
import { readableError } from "./common";

export function MentoringShell({ children }: { children: ReactNode }) {
  const { snapshot, loading, error, connection, pendingCount, refresh } =
    useWorkspace();

  const { userId } = useAuth();
  const [newsletterAccess, setNewsletterAccess] = useState<{ userId: string; allowed: boolean; communications?: boolean; locale?: StudioLocale }>();
  const account = snapshot?.actor.authUserId;
  const offline = connection === "offline";
  const deniedMentoring = error?.code === "not_staff";
  const lookupId = !offline && userId && (account === userId || deniedMentoring) ? userId : null;
  const newsletterAllowed = lookupId && newsletterAccess?.userId === lookupId && newsletterAccess.allowed;
  const accessRetry = deniedMentoring ? error : null;
  useEffect(() => {
    if (!lookupId) return;
    const controller = new AbortController();
    fetch("/api/staff/newsletter/access", { cache: "no-store", signal: controller.signal })
      .then(async (response) => response.ok ? await response.json() : undefined)
      .then((access) => {
        if (!controller.signal.aborted) setNewsletterAccess({
          userId: lookupId, allowed: access?.userId === lookupId, communications: access?.communications === true, locale: resolveStudioLocale(access?.locale, "he"),
        });
      })
      .catch(() => { if (!controller.signal.aborted) setNewsletterAccess({ userId: lookupId, allowed: false }); });
    return () => controller.abort();
  }, [lookupId, accessRetry]);

  if (!snapshot) {
    if (!loading && deniedMentoring && newsletterAllowed) {
      return <NewsletterHome locale={newsletterAccess.locale ?? "he"} />;
    }
    const needsPassword = error?.code === "password_setup_required";
    const locked = error?.code === "not_authenticated" || error?.code === "expired" || error?.code === "account_changed";
    const denied = error?.code === "not_staff" || error?.code === "forbidden";
    return (
      <div className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-8 px-6 py-12">
        <Link href={staffPublicPath("/staff")} className="flex items-center gap-3 font-semibold">
          <Image src="/images/logo-mark.png" alt="" width={44} height={44} />
          שירות עם משמעות
          <span className="text-sm font-normal text-muted-foreground">
            סביבת הצוות
          </span>
        </Link>
        {loading || (deniedMentoring && lookupId && newsletterAccess?.userId !== lookupId) ? (
          <div
            className="flex flex-col gap-5"
            aria-label="טעינת סביבת הליווי"
            role="status"
          >
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : (
          <Alert>
            <ShieldCheckIcon />
            <AlertTitle>{needsPassword ? "הגדרת סיסמה לחשבון הצוות" : denied ? "החשבון אינו מורשה לפתוח את סביבת הליווי" : locked ? "סביבת הליווי נעולה עד לאימות מחדש" : "סביבת הליווי אינה זמינה כרגע"}</AlertTitle>
            <AlertDescription>
              <p>{readableError(error)}</p>
              {(locked || denied) && <p>עבודה מקומית שלא הושלמה נשמרת נעולה. לאחר כניסה לאותו חשבון ואימות ההרשאות, אפשר לבדוק את אפשרויות השחזור במסך העדכונים לבדיקה.</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                {needsPassword ? (
                  <Button nativeButton={false} render={<Link href={staffPublicPath("/staff/setup")} />}>
                    להגדרת סיסמה
                  </Button>
                ) : (
                  <>
                    <Button onClick={() => void refresh()}>
                      <RefreshCwIcon data-icon="inline-start" />
                      ניסיון נוסף
                    </Button>
                    <Button
                      variant="outline"
                      nativeButton={false}
                      render={<Link href={staffPublicPath("/staff/login")} />}
                    >
                      <ArrowRightIcon data-icon="inline-start" />
                      לכניסה למערכת
                    </Button>
                  </>
                )}
              </div>
            </AlertDescription>
          </Alert>
        )}
      </div>
    );
  }

  const connectionText =
    connection === "offline"
      ? "Offline"
      : connection === "syncing"
        ? "מעדכנת את המערכת"
        : connection === "conflict"
          ? "יש עדכון לבדיקה"
          : "Online";

  const status = (
    <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
      <Badge
        variant="outline"
        dir="auto"
        data-connection={connection}
        className="h-7 gap-1.5 px-2.5"
        aria-live="polite"
      >
        {connection === "offline" ? (
          <CloudOffIcon data-icon="inline-start" />
        ) : (
          <ActivityIcon data-icon="inline-start" />
        )}
        {connectionText}
      </Badge>
      {pendingCount > 0 && (
        <span className="text-xs text-muted-foreground">
          {pendingCount} ממתינות לעדכון
        </span>
      )}
    </div>
  );
  return (
    <StaffFrame
      actor={snapshot.actor}
      newsletterAllowed={Boolean(newsletterAllowed && account === userId)}
      communicationsAllowed={Boolean(newsletterAllowed && account === userId && newsletterAccess?.communications)}
      incomingTransfers={pendingIncomingTransferCount(snapshot.actor, snapshot.transferRequests)}
      toolbar={status}
    >
      {connection === "offline" && (
        <Alert>
          <CloudOffIcon />
          <AlertTitle>אפשר להמשיך גם ללא חיבור</AlertTitle>
          <AlertDescription>
            השינויים הממתינים מוצגים בנפרד. הם יעודכנו במערכת רק לאחר חידוש
            החיבור ובדיקת ההרשאות.
          </AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <ActivityIcon />
          <AlertTitle>יש עדכון שדורש תשומת לב</AlertTitle>
          <AlertDescription>{readableError(error)}</AlertDescription>
        </Alert>
      )}
      {children}
    </StaffFrame>
  );
}

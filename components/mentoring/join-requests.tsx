"use client";

import { useEffect, useState } from "react";
import { CheckIcon, ChevronDownIcon, RefreshCwIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/staff/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/staff/ui/card";
import { JOIN_PAGE_SIZE, type JoinRequest, type JoinRequestPage } from "@/lib/mentoring/features/join/contracts";
import { useWorkspace } from "@/lib/mentoring/workspace-client";
import { InlineError, serviceNames, serviceStageNames, useCommandIntent } from "./common";
import { formatDateTime } from "./format";

function Application({ request, onReviewed }: { request: JoinRequest; onReviewed: () => void }) {
  const { submitOnline } = useWorkspace();
  const intent = useCommandIntent();
  const [confirmDismiss, setConfirmDismiss] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function review(decision: "approve" | "dismiss") {
    if (busy) return;
    setBusy(true);
    setError(null);
    const action = { type: "review_join_request", requestId: request.id, decision } as const;
    try {
      const result = await submitOnline({ ...action, operationId: intent.operationId(action) });
      if (!result.ok) {
        const { code, field, message } = result.error;
        if (code === "conflict" && field === "requestId") {
          toast.info("הבקשה כבר טופלה.");
          onReviewed();
        } else {
          setError(code === "conflict" && field === "duplicatePhone"
            ? "מספר הטלפון כבר מופיע בכרטיס חניכה. יש לבדוק את הפרטים לפני סגירת הבקשה."
            : message);
        }
        return;
      }
      toast.success(decision === "approve" ? "נוצר כרטיס חניכה חדש שממתין לשיוך." : "הבקשה נסגרה ללא צירוף.");
      onReviewed();
    } catch {
      setError("לא התקבל אישור. יש לרענן את רשימת הבקשות ולבדוק אם הבקשה טופלה.");
    } finally {
      setBusy(false);
    }
  }

  const details = [
    request.serviceType && serviceNames[request.serviceType],
    request.serviceStage && serviceStageNames[request.serviceStage],
    request.servicePlace && `מקום השירות · ${request.servicePlace}`,
    request.serviceRole && `תפקיד · ${request.serviceRole}`,
  ].filter(Boolean);
  return (
    <li className="grid min-w-0 gap-3 border-t pt-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h3 className="font-semibold wrap-anywhere"><bdi>{request.displayName}</bdi></h3>
        <a dir="ltr" className="text-sm text-primary underline underline-offset-4" href={`tel:${request.phone}`}>{request.phone}</a>
        <time dateTime={request.createdAt} className="text-xs text-muted-foreground">{formatDateTime(request.createdAt)}</time>
      </div>
      {details.length > 0 && <p className="text-sm wrap-anywhere">{details.join("  /  ")}</p>}
      <InlineError message={error} />
      {confirmDismiss ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm">למחוק את הבקשה בלי לפתוח כרטיס חניכה?</p>
          <Button disabled={busy} variant="destructive" onClick={() => review("dismiss")}>מחיקת הבקשה</Button>
          <Button disabled={busy} variant="outline" onClick={() => setConfirmDismiss(false)}>ביטול</Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => review("approve")}><CheckIcon />אישור הצטרפות</Button>
          <Button disabled={busy} variant="outline" onClick={() => setConfirmDismiss(true)}>סגירה ללא צירוף</Button>
        </div>
      )}
    </li>
  );
}

export function JoinRequests({ account, refreshedAt }: { account: string; refreshedAt: string }) {
  const [{ total, requests }, setPage] = useState<JoinRequestPage>({ total: 0, requests: [] });
  const [offset, setOffset] = useState<number | null>(null);
  const expanded = offset !== null;
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const query = offset === null ? "" : `?offset=${offset}`;
      const response = await fetch("/api/mentoring/join-requests" + query, {
        signal: controller.signal, cache: "no-store", headers: { "X-Mentoring-Account": account },
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!Number.isSafeInteger(data.total) || !Array.isArray(data.requests)) throw new Error();
      if (controller.signal.aborted) return;
      if (!data.total) setOffset(null);
      else if (offset !== null && offset >= data.total) setOffset(0);
      setPage(data);
      setFailed(false);
    }
    load().catch(() => {
      if (controller.signal.aborted) return;
      setPage({ total: 0, requests: [] });
      setFailed(true);
    });
    return () => controller.abort();
  }, [account, refreshedAt, reload, offset]);

  function showPage(nextOffset: number | null) {
    setPage({ total, requests: [] });
    setOffset(nextOffset);
  }

  if (failed) return (
    <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
      לא ניתן לטעון את בקשות ההצטרפות מהאתר.
      <Button variant="outline" onClick={() => setReload(reload + 1)}>ניסיון חוזר</Button>
    </div>
  );
  if (!total) return null;
  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>בקשות הצטרפות למערך הליווי ({total})</CardTitle>
          <CardDescription>הבקשות התקבלו דרך האתר. אישור יפתח כרטיס חניכה חדש לשיוך.</CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Button aria-expanded={expanded} onClick={() => showPage(expanded ? null : 0)}>
            {expanded ? "הסתרת בקשות" : "לצפייה בבקשות"}
            <ChevronDownIcon className={expanded ? "rotate-180" : ""} />
          </Button>
          <Button variant="ghost" size="icon" aria-label="רענון בקשות הצטרפות" onClick={() => setReload(reload + 1)}>
            <RefreshCwIcon />
          </Button>
        </div>
      </CardHeader>
      {expanded && (
        <CardContent>
          {!requests.length && <p role="status">טעינת בקשות…</p>}
          <ul className="grid gap-5">
            {requests.map((request) => (
              <Application key={request.id} request={request}
                onReviewed={() => {
                  setPage((page) => ({ ...page, requests: page.requests.filter((item) => item.id !== request.id) }));
                  setReload((value) => value + 1);
                }} />
            ))}
          </ul>
          {total > JOIN_PAGE_SIZE && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button variant="outline" disabled={!offset} onClick={() => showPage(offset - JOIN_PAGE_SIZE)}>הקודמות</Button>
              <span className="text-sm">{offset + 1}–{Math.min(offset + JOIN_PAGE_SIZE, total)} מתוך {total}</span>
              <Button variant="outline" disabled={offset + JOIN_PAGE_SIZE >= total} onClick={() => showPage(offset + JOIN_PAGE_SIZE)}>הבאות</Button>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}

"use client";

import Link from "next/link";
import { staffPublicPath } from "@/lib/staff-host";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, MessageSquare, RefreshCw, Send, WifiOff } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/staff/ui/alert";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/staff/ui/alert-dialog";
import { Badge } from "@/components/staff/ui/badge";
import { Button } from "@/components/staff/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/staff/ui/card";
import { Input } from "@/components/staff/ui/input";
import { Label } from "@/components/staff/ui/label";
import { Spinner } from "@/components/staff/ui/spinner";
import { Textarea } from "@/components/staff/ui/textarea";
import type { WorkspaceSnapshot } from "@/lib/mentoring/contracts";
import { hasExecutiveAccess, isOrganizationCeo } from "@/lib/mentoring/domain";
import { MAX_STAFF_SMS_RECIPIENTS, staffSmsRecipientKey, type StaffSmsBatchView, type StaffSmsDeliveryView, type StaffSmsRecipient } from "@/lib/mentoring/features/staff-messages/contracts";
import { normalizeStaffMobile } from "@/lib/mentoring/features/reminders/policy";
import type { WorkspaceContextValue } from "@/lib/mentoring/workspace-client";
import { InlineError, readableError, staffRoleLabel, useCommandIntent } from "./common";
import { formatDateTime } from "./format";

type ComposerProps = Pick<WorkspaceContextValue, "snapshot" | "isOnline" | "submitOnline" | "refresh">;
type ReviewRecipient = {
  readonly key: string;
  readonly target: StaffSmsRecipient;
  readonly name: string;
  readonly phone: string;
};
type DirectoryTarget = Exclude<StaffSmsRecipient, { readonly phone: string }>;
type DirectoryRecipient = Omit<ReviewRecipient, "target"> & { readonly target: DirectoryTarget };
type DirectoryOption = Omit<DirectoryRecipient, "phone"> & {
  readonly phone: string | null;
  readonly unavailableReason: string | null;
  readonly detail?: string;
};
type Review = {
  readonly operationId: string;
  readonly message: string;
  readonly recipients: readonly ReviewRecipient[];
  readonly attempted: boolean;
};

const stateNames: Record<StaffSmsDeliveryView["state"], string> = {
  pending: "ממתינה לשליחה", dispatching: "השליחה בתהליך", provider_accepted: "הספק קיבל את הבקשה",
  delivered: "המסירה אושרה", failed: "השליחה נכשלה", uncertain: "תוצאת השליחה אינה ידועה", cancelled: "השליחה בוטלה",
};
const reasonNames: Record<NonNullable<StaffSmsDeliveryView["reason"]>, string> = {
  sender_ineligible: "הרשאת השולח השתנתה", recipient_ineligible: "פרטי הנמען או הזכאות לקבלת SMS השתנו",
  provider_rejected: "הספק דחה את הבקשה", provider_outcome_unknown: "נדרש בירור אצל הספק לפני ניסיון נוסף",
  lease_expired: "תהליך השליחה נקטע והתוצאה דורשת בירור",
};

function directoryOption(target: DirectoryTarget, name: string, inputPhone: string | null, unavailableReason: string | null, detail?: string): DirectoryOption {
  const phone = normalizeStaffMobile(inputPhone);
  return {
    key: staffSmsRecipientKey(target), target, name, phone, detail,
    unavailableReason: unavailableReason ?? (phone ? null : inputPhone ? "נדרש מספר נייד ישראלי תקין" : "לא הוגדר מספר נייד"),
  };
}

function RecipientGroup({ options, selected, setSelection, selectAllLabel, listLabel, emptyLabel, initiallyOpen }: {
  options: readonly DirectoryOption[];
  selected: ReadonlySet<string>;
  setSelection: (keys: readonly string[], checked: boolean) => void;
  selectAllLabel: string;
  listLabel: string;
  emptyLabel: string;
  initiallyOpen?: boolean;
}) {
  const eligibleKeys = options.filter((option) => !option.unavailableReason).map((option) => option.key);
  const selectedCount = eligibleKeys.filter((key) => selected.has(key)).length;
  const allSelected = eligibleKeys.length > 0 && selectedCount === eligibleKeys.length;
  return (
    <div className="overflow-hidden rounded-lg border">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 bg-muted/60 px-3 py-2 text-sm font-medium">
        <input
          type="checkbox"
          className="size-4 shrink-0 accent-primary"
          aria-label={selectAllLabel}
          checked={allSelected}
          ref={(node) => { if (node) node.indeterminate = selectedCount > 0 && !allSelected; }}
          onChange={(event) => setSelection(eligibleKeys, event.target.checked)}
          disabled={eligibleKeys.length === 0}
        />
        <span>{selectAllLabel} ({eligibleKeys.length})</span>
      </label>
      {options.length > 0 ? (
        <details open={initiallyOpen}>
          <summary className="min-h-11 cursor-pointer border-t px-3 py-2.5 text-sm">{listLabel} ({selectedCount} נבחרו)</summary>
          <div className="max-h-52 overflow-y-auto border-t">
            {options.map((option) => (
              <label
                key={option.key}
                className={`flex min-h-14 items-start gap-3 border-b px-3 py-3 last:border-b-0 ${option.unavailableReason ? "cursor-not-allowed bg-muted/30 text-muted-foreground" : "cursor-pointer hover:bg-muted/40"}`}
              >
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0 accent-primary"
                  checked={!option.unavailableReason && selected.has(option.key)}
                  disabled={Boolean(option.unavailableReason)}
                  onChange={(event) => setSelection([option.key], event.target.checked)}
                />
                <span className="min-w-0 text-sm">
                  <span className="font-medium">{option.name}</span>
                  {option.detail && <span className="ms-2 text-xs text-muted-foreground">{option.detail}</span>}
                  <span className="mt-1 block text-xs text-muted-foreground">{option.unavailableReason ?? <bdi>{option.phone}</bdi>}</span>
                </span>
              </label>
            ))}
          </div>
        </details>
      ) : <p className="px-3 py-2 text-sm text-muted-foreground">{emptyLabel}</p>}
    </div>
  );
}

function MessageHistory({ batches, isOnline, refresh }: { batches: readonly StaffSmsBatchView[]; isOnline: boolean; refresh: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return <div className="space-y-3 border-t pt-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">הודעות אחרונות</h3><Button variant="ghost" size="sm" disabled={!isOnline || busy} onClick={() => { setBusy(true); setError(null); void refresh().catch((failure) => setError(readableError(failure))).finally(() => setBusy(false)); }}>{busy ? <Spinner data-icon="inline-start" /> : <RefreshCw data-icon="inline-start" />}עדכון מצב ההודעות</Button></div>
    <InlineError message={error} />
    <p className="text-sm leading-relaxed text-muted-foreground">אישור מסירה לטלפון מופיע כשהספק מאשר שההודעה הגיעה. אם תוצאת השליחה אינה ידועה, אפשר לברר אותה מול הספק.</p>
    {batches.length === 0 ? <p className="py-2 text-sm text-muted-foreground">עדיין אין הודעות.</p> : batches.map((batch) => <details key={batch.id} className="rounded-lg border px-4">
      <summary className="min-h-11 cursor-pointer py-3"><span className="block whitespace-pre-wrap break-words text-sm font-medium">{batch.message}</span><span className="mt-1 block text-xs text-muted-foreground">{formatDateTime(batch.createdAt)} · {batch.senderName} · {batch.recipientCount} נמענים · {batch.deliveries.length} מספרי טלפון</span></summary>
      <ul className="space-y-3 border-t py-4">{batch.deliveries.map((delivery) => <li key={delivery.id} className="space-y-1 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2"><span>{delivery.recipientNames.join(", ")}</span><Badge variant={delivery.state === "failed" || delivery.state === "uncertain" ? "destructive" : "outline"}>{stateNames[delivery.state]}</Badge></div>
        {delivery.recipientNames.length > 1 && <p className="text-xs text-muted-foreground">מספר טלפון משותף — נשלחת הודעה אחת.</p>}
        {delivery.reason && <p className="text-muted-foreground">{reasonNames[delivery.reason]}</p>}
        {delivery.providerReference && <p className="break-words text-xs text-muted-foreground">אסמכתה אצל הספק: <bdi>{delivery.providerReference}</bdi></p>}
      </li>)}</ul>
    </details>)}
  </div>;
}

function StaffSmsForm({ snapshot, isOnline, submitOnline, refresh, scope }: Omit<ComposerProps, "snapshot"> & { snapshot: WorkspaceSnapshot; scope: string }) {
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [phoneDraft, setPhoneDraft] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [manualPhones, setManualPhones] = useState<readonly string[]>([]);
  const [review, setReview] = useState<Review | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const sending = useRef(false);
  const mounted = useRef(true);
  const intent = useCommandIntent();
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const organizationId = snapshot.actor.organizationId;
  const staff = snapshot.staff
    .filter((member) => member.organizationId === organizationId && member.active)
    .map((member) => directoryOption(
      { staffId: member.id, expectedVersion: member.version },
      member.displayName,
      member.phone,
      member.localPending ? "פרטי הצוות טרם נשמרו במערכת" : hasExecutiveAccess(member) && member.smsMuted ? "הודעות SMS מושתקות בחשבון זה" : null,
      staffRoleLabel(member),
    ));
  const mentees = snapshot.participants
    .map(({ participant }) => participant)
    .filter((participant) => participant.organizationId === organizationId && participant.lifecycle === "active" && !participant.deletedAt)
    .map((participant) => directoryOption(
      { participantId: participant.id, expectedVersion: participant.version },
      participant.displayName,
      participant.phone,
      participant.localPending ? "כרטיס החניכה טרם נשמר במערכת" : null,
    ));
  const directory = new Map<string, DirectoryRecipient>();
  for (const option of [...staff, ...mentees]) {
    if (option.phone && !option.unavailableReason) directory.set(option.key, { ...option, phone: option.phone });
  }
  const recipients: readonly ReviewRecipient[] = [
    ...[...directory.values()].filter(({ key }) => selected.has(key)),
    ...manualPhones.map((phone) => ({ key: staffSmsRecipientKey({ phone }), target: { phone }, name: "מספר שהוזן ידנית", phone })),
  ];
  const phoneCount = new Set(recipients.map((recipient) => recipient.phone)).size;
  const reviewPhoneCount = new Set(review?.recipients.map((recipient) => recipient.phone)).size;
  const reviewStale = Boolean(review && !review.attempted && review.recipients.some(({ key, target, phone }) => {
    if ("phone" in target) return false;
    const current = directory.get(key);
    return !current || current.phone !== phone || current.target.expectedVersion !== target.expectedVersion;
  }));
  const history = snapshot.staffSmsBatches ?? [];
  const acceptedReview = review?.attempted ? history.find((batch) => batch.id === review.operationId) : undefined;
  const exceedsLimit = recipients.length > MAX_STAFF_SMS_RECIPIENTS;
  const canReview = isOnline && !busy && !review && Boolean(message.trim()) && message.trim().length <= 1000
    && recipients.length > 0 && !exceedsLimit && !phoneDraft.trim();

  function setSelection(keys: readonly string[], checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      for (const key of keys) {
        if (checked) next.add(key);
        else next.delete(key);
      }
      return next;
    });
  }

  function addPhone() {
    if (busy || review || !phoneDraft.trim()) return;
    const phone = normalizeStaffMobile(phoneDraft);
    if (!phone) {
      setPhoneError("יש להזין מספר נייד ישראלי תקין.");
      return;
    }
    if (manualPhones.includes(phone)) {
      setPhoneError("המספר כבר נוסף לרשימת הנמענים.");
      return;
    }
    setManualPhones((current) => current.includes(phone) ? current : [...current, phone]);
    setPhoneDraft("");
    setPhoneError(null);
  }

  function prepareReview() {
    if (!canReview) return;
    const frozen = [...recipients].sort((left, right) => left.key < right.key ? -1 : left.key > right.key ? 1 : 0);
    const text = message.trim();
    setReview({ operationId: intent.operationId({ scope, message: text, recipients: frozen.map(({ target }) => target) }), message: text, recipients: frozen, attempted: false });
    setReviewOpen(true); setError(null); setNotice(null);
  }

  function clearDraft() {
    setReview(null);
    setReviewOpen(false);
    setMessage("");
    setSelected(new Set());
    setPhoneDraft("");
    setPhoneError(null);
    setManualPhones([]);
    intent.clear();
  }

  async function send() {
    if (!review || sending.current || !isOnline || reviewStale) return;
    sending.current = true;
    setBusy(true); setError(null); setNotice(null);
    setReview({ ...review, attempted: true });
    try {
      const result = await submitOnline({ type: "send_staff_sms", operationId: review.operationId, message: review.message, recipients: review.recipients.map(({ target }) => target) });
      if (!mounted.current) return;
      if (!result.ok) {
        setError(result.error.message);
        if (!["unavailable", "not_configured"].includes(result.error.code)) { setReview(null); setReviewOpen(false); }
        return;
      }
      if (result.acceptance !== "accepted" || !result.staffSmsBatchId) { setError("לא התקבל אישור מלא לבקשה. יש לבדוק את אותה בקשה לפני יצירת הודעה נוספת."); return; }
      setNotice("בקשת השליחה התקבלה. שליחה לקבוצה מתבצעת בהדרגה. בהודעות האחרונות אפשר לעקוב אחר מצב השליחה לכל מספר.");
      clearDraft();
    } catch (failure) {
      if (mounted.current) setError(readableError(failure));
    } finally {
      sending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function closeReview(open: boolean) {
    if (busy) return;
    setReviewOpen(open);
    if (!open && !review?.attempted) setReview(null);
  }

  function acknowledgeAccepted() {
    if (sending.current) return;
    clearDraft();
    setError(null);
    setNotice("הבקשה הקודמת נמצאה בהיסטוריית ההודעות. אפשר לעקוב שם אחר תוצאות השליחה.");
  }

  return <Card>
    <CardHeader><CardTitle className="flex items-center gap-2"><MessageSquare className="size-5" aria-hidden="true" />שליחת SMS</CardTitle><CardDescription>אפשר לבחור אנשי צוות וחניכות או להוסיף מספר נייד ידנית. לכל מספר תישלח הודעה אחת.</CardDescription>
      {isOnline && isOrganizationCeo(snapshot.actor) && <nav className="flex flex-wrap gap-x-5 text-sm font-medium text-ink-800" aria-label="דיוור לרשימות חיצוניות">
        <Link className="inline-flex min-h-11 items-center underline underline-offset-4" href={staffPublicPath("/staff/newsletter/contacts")} prefetch={false}>אנשי קשר ורשימות</Link>
        <Link className="inline-flex min-h-11 items-center underline underline-offset-4" href={staffPublicPath("/staff/newsletter/sms")} prefetch={false}>שליחת SMS לרשימות</Link>
      </nav>}
    </CardHeader>
    <CardContent className="space-y-6">
      {!isOnline && <Alert><WifiOff /><AlertTitle>נדרש חיבור לשליחת הודעה</AlertTitle><AlertDescription>יש להתחבר לאינטרנט ולבדוק שוב את ההודעה והנמענים לפני השליחה.</AlertDescription></Alert>}
      <div aria-live="polite" aria-atomic="true">{notice && <Alert><CheckCircle2 /><AlertTitle>מצב ההודעה</AlertTitle><AlertDescription>{notice}</AlertDescription></Alert>}<InlineError message={error} /></div>
      {review?.attempted && <Alert><MessageSquare /><AlertTitle>{acceptedReview ? "הבקשה הקודמת נמצאה בהיסטוריה" : "יש לבדוק את בקשת השליחה הקודמת"}</AlertTitle><AlertDescription>{acceptedReview ? "הבקשה התקבלה במערכת. אפשר לראות את תוצאותיה בהודעות האחרונות." : "ייתכן שהבקשה כבר התקבלה. אפשר לעדכן את ההיסטוריה או לבדוק שוב עם אותו מזהה; לא תיווצר בקשה כפולה."}</AlertDescription><div className="mt-3">{acceptedReview ? <Button variant="outline" disabled={busy} onClick={acknowledgeAccepted}>המשך להודעה חדשה</Button> : <Button variant="outline" disabled={busy} onClick={() => setReviewOpen(true)}>בדיקת הבקשה הקודמת</Button>}</div></Alert>}
      <div className="grid gap-6 lg:grid-cols-2">
        <fieldset disabled={busy || Boolean(review)} className="min-w-0 space-y-3">
          <legend className="mb-3 text-sm font-semibold">נמענים ({recipients.length} נבחרו)</legend>
          <RecipientGroup
            options={staff}
            selected={selected}
            setSelection={setSelection}
            selectAllLabel="בחירת כל אנשי הצוות הזמינים"
            listLabel="רשימת אנשי הצוות"
            emptyLabel="אין אנשי צוות פעילים."
            initiallyOpen
          />
          <RecipientGroup
            options={mentees}
            selected={selected}
            setSelection={setSelection}
            selectAllLabel="בחירת כל החניכות הפעילות הזמינות"
            listLabel="רשימת החניכות הפעילות"
            emptyLabel="אין חניכות פעילות."
          />
          <div className="space-y-2 rounded-lg border p-3">
            <Label htmlFor="staff-sms-phone">הוספת מספר נייד</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id="staff-sms-phone"
                type="tel"
                dir="ltr"
                maxLength={32}
                className="min-w-36 flex-1"
                value={phoneDraft}
                placeholder="050-1234567"
                aria-invalid={Boolean(phoneError)}
                aria-describedby="staff-sms-phone-help"
                onChange={(event) => { setPhoneDraft(event.target.value); setPhoneError(null); }}
                onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addPhone(); } }}
              />
              <Button type="button" variant="outline" disabled={!phoneDraft.trim()} onClick={addPhone}>הוספת מספר</Button>
            </div>
            <p id="staff-sms-phone-help" className={`text-xs ${phoneError ? "text-destructive" : "text-muted-foreground"}`} aria-live="polite">
              {phoneError ?? (phoneDraft.trim() ? "כדי להמשיך לבדיקה, יש להוסיף את המספר לרשימה או לנקות את השדה." : "אפשר להוסיף מספר נייד ישראלי גם אם הוא לא שמור במערכת.")}
            </p>
            {manualPhones.length > 0 && (
              <ul className="divide-y">
                {manualPhones.map((phone) => (
                  <li key={phone} className="flex flex-wrap items-center justify-between gap-1 py-1 text-sm">
                    <bdi>{phone}</bdi>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`הסרת המספר ${phone}`}
                      onClick={() => setManualPhones((current) => current.filter((entry) => entry !== phone))}
                    >הסרה</Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </fieldset>
        <div className="flex min-w-0 flex-col gap-3">
          <Label htmlFor="staff-sms-message">תוכן ההודעה</Label>
          <Textarea id="staff-sms-message" value={message} maxLength={1000} dir="auto" className="min-h-48" disabled={busy || Boolean(review)} aria-describedby="staff-sms-message-help" placeholder="לדוגמה: בדיקת SMS משירות עם משמעות. נא לאשר לדניאל שההודעה התקבלה." onChange={(event) => setMessage(event.target.value)} />
          <p id="staff-sms-message-help" className="text-xs leading-relaxed text-muted-foreground">{message.length}/1000 תווים · ההודעה תישלח כפי שתופיע במסך האישור.</p>
          <p className="text-sm" aria-live="polite">{recipients.length} נמענים נבחרו · {phoneCount} מספרי טלפון ייחודיים</p>
          {exceedsLimit && <p role="alert" className="text-sm text-destructive">אפשר לבחור עד {MAX_STAFF_SMS_RECIPIENTS} נמענים בכל הודעה. יש להסיר נמענים לפני המשך.</p>}
          <Button className="mt-auto self-start" disabled={!canReview} onClick={prepareReview}><Send data-icon="inline-start" />בדיקת ההודעה והנמענים</Button>
        </div>
      </div>
      <MessageHistory batches={history} isOnline={isOnline} refresh={refresh} />
    </CardContent>
    <AlertDialog open={reviewOpen && Boolean(review)} onOpenChange={closeReview}>
      <AlertDialogContent className="max-h-[90dvh] overflow-y-auto">
        <AlertDialogHeader><AlertDialogTitle>{review?.attempted ? "בדיקת בקשת השליחה הקודמת" : "לשלוח את ההודעה לנמענים שנבחרו?"}</AlertDialogTitle><AlertDialogDescription>{review?.recipients.length ?? 0} נמענים נבחרו · {reviewPhoneCount} מספרי טלפון ייחודיים. לאחר תחילת השליחה אי אפשר לבטל אותה.</AlertDialogDescription></AlertDialogHeader>
        <p dir="auto" className="whitespace-pre-wrap break-words rounded-lg bg-muted p-4 text-sm leading-relaxed">{review?.message}</p>
        <ul tabIndex={0} aria-label="רשימת הנמענים לאישור" className="max-h-48 space-y-2 overflow-y-auto rounded-sm text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{review?.recipients.map((recipient) => <li key={recipient.key} className="flex flex-wrap justify-between gap-2"><span>{recipient.name}</span><bdi>{recipient.phone}</bdi></li>)}</ul>
        {reviewStale && <p role="alert" className="text-sm text-destructive">פרטי הנמענים השתנו מאז הבדיקה. יש לחזור לעריכה ולבדוק את הרשימה המעודכנת.</p>}
        {review?.attempted && !acceptedReview && <p className="text-sm leading-relaxed text-muted-foreground">הבדיקה משתמשת באותו מזהה בקשה. אם הבקשה הקודמת כבר התקבלה, היא לא תישלח שוב. אם טרם התקבלה, היא תישלח כעת.</p>}
        <InlineError message={error} />
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>{review?.attempted ? "סגירה" : "חזרה לעריכה"}</AlertDialogCancel>{acceptedReview ? <AlertDialogAction disabled={busy} onClick={acknowledgeAccepted}>מעבר לתוצאות השליחה</AlertDialogAction> : <AlertDialogAction disabled={!isOnline || busy || reviewStale} onClick={(event) => { event.preventDefault(); void send(); }}>{busy ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" />}{review?.attempted ? "בדיקה ושליחה באותו מזהה" : "שליחת SMS"}</AlertDialogAction>}</AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Card>;
}

export function StaffSmsComposer(props: ComposerProps) {
  const { snapshot } = props;
  if (!snapshot?.actor.active || snapshot.actor.role !== "ceo") return null;
  const scope = `${snapshot.actor.organizationId}:${snapshot.actor.id}:${snapshot.actor.authUserId}`;
  return <StaffSmsForm key={scope} {...props} snapshot={snapshot} scope={scope} />;
}

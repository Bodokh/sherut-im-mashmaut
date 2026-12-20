"use client";

import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/staff/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/staff/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/staff/ui/dialog";
import { Field, FieldLabel } from "@/components/staff/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/staff/ui/select";
import { Spinner } from "@/components/staff/ui/spinner";
import type { StaffProfile } from "@/lib/mentoring/contracts";
import { canAppointDepartmentHead, isOrganizationCeo, type ServiceType } from "@/lib/mentoring/domain";
import { useWorkspace } from "@/lib/mentoring/workspace-client";
import { departmentHeadNames, useCommandIntent } from "./common";

export function DepartmentHeads() {
  const { snapshot, isOnline } = useWorkspace();
  if (!snapshot?.actor.active || !isOrganizationCeo(snapshot.actor)) return null;
  const { actor, staff } = snapshot;
  const team = staff.filter((member) => member.organizationId === actor.organizationId);
  const candidates = team.filter((member) => canAppointDepartmentHead(member) && !member.localPending);
  return (
    <Card>
      <CardHeader>
        <CardTitle>ראשי תחומים</CardTitle>
        <CardDescription>
          המינוי מקנה הרשאות ניהול בכל מערך הליווי. רק המנכ״ל רשאי לשנות מינויים ולנהל את חשבונות ההנהלה.
        </CardDescription>
      </CardHeader>
      <CardContent className="divide-y">
        {(["national", "military"] as const).map((department) => {
          const holder = team.find((member) => member.departmentHead === department);
          // Close any open confirmation if the reviewed holder or account changes.
          return <Appointment key={[actor.id, department, holder?.id, holder?.version].join(":")}
            department={department} holder={holder} candidates={candidates} />;
        })}
        {!isOnline ? (
          <p className="pt-3 text-muted-foreground">לשינוי מינוי נדרש חיבור לאינטרנט.</p>
        ) : candidates.length === 0 && (
          <p className="pt-3 text-muted-foreground">אפשר למנות רק חברי צוות שכבר נכנסו לחשבון פעיל ושאין להם מינוי אחר.</p>
        )}
      </CardContent>
    </Card>
  );
}

function Appointment({ department, holder, candidates }: {
  department: ServiceType;
  holder?: StaffProfile;
  candidates: readonly StaffProfile[];
}) {
  const { isOnline, submitOnline, refresh } = useWorkspace();
  const id = useId();
  const intent = useCommandIntent();
  const submitting = useRef(false);
  const [mode, setMode] = useState<"appoint" | "remove" | null>(null);
  const [selection, setSelection] = useState<StaffProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const title = departmentHeadNames[department];
  const action = holder ? "החלפה" : "מינוי";
  const items = candidates.map((member) => ({
    value: member.id, label: [member.displayName, member.email || member.phone || member.authUserId].join(" · "),
  }));
  const available = isOnline && !holder?.localPending;
  const stale = selection && !candidates.some((member) => member.id === selection.id && member.version === selection.version);
  const ready = available && (mode === "remove" ? Boolean(holder) : mode === "appoint" && selection && !stale);
  function close() {
    setMode(null);
    setSelection(null);
    setError(null);
    intent.clear();
  }
  async function save() {
    if (!ready || submitting.current) return;
    const payload = {
      type: "set_department_head" as const, department,
      expectedHolderId: holder?.id ?? null, expectedHolderVersion: holder?.version ?? null,
      staffId: selection?.id ?? null, expectedVersion: selection?.version ?? null,
    };
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await submitOnline({ ...payload, operationId: intent.operationId(payload) });
      if (!result.ok) {
        setError(result.error.message);
        if (result.error.code === "conflict" || result.error.code === "unavailable") void refresh();
        return;
      }
      toast.success(selection ? "המינוי עודכן" : "המינוי הוסר");
      close();
    } catch {
      setError("לא התקבל אישור. יש לרענן את רשימת הצוות ולבדוק את המינוי לפני ניסיון נוסף.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h3 className="font-medium">{title}</h3>
        <p className="mt-1 text-muted-foreground [overflow-wrap:anywhere]">
          {holder ? <>{holder.displayName} {holder.email && <bdi dir="ltr">{holder.email}</bdi>}</> : "טרם מונה ראש תחום"}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Button variant="outline" aria-label={action + " " + title} disabled={!available || !items.length} onClick={() => setMode("appoint")}>{action}</Button>
        {holder && <Button variant="ghost" aria-label={"הסרת מינוי " + title} disabled={!available} onClick={() => setMode("remove")}>הסרת מינוי</Button>}
      </div>
      <Dialog open={mode !== null} onOpenChange={(next, details) => { if (busy) details.cancel(); else if (!next) close(); }}>
        <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {holder ? <>הסרת המינוי של {holder.displayName} תבטל את הרשאות הניהול המורחבות. תפקיד הצוות והשיוכים הקיימים יישמרו.</>
                : "יש לוודא את זהות בעלת החשבון לפני מתן גישה לכל החניכות ולניהול הצוות."}
            </DialogDescription>
          </DialogHeader>
          {mode === "appoint" && <Field>
            <FieldLabel htmlFor={id}>בחירת חשבון צוות</FieldLabel>
            <Select items={items} value={stale ? null : selection?.id ?? null} disabled={busy || !available} onValueChange={(value) => {
              setSelection(candidates.find((member) => member.id === value) ?? null);
              setError(null);
            }}>
              <SelectTrigger id={id} className="w-full min-w-0"><SelectValue placeholder="בחירת חשבון פעיל" /></SelectTrigger>
              <SelectContent>{items.map((item) => <SelectItem key={item.value} value={item.value} className="min-h-11 [overflow-wrap:anywhere]">{item.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>}
          {selection && !stale && <p className="[overflow-wrap:anywhere]">
            הרשאות ניהול בכל מערך הליווי יינתנו לחשבון של <strong>{selection.displayName}</strong>{" "}
            <bdi dir="ltr">{selection.email || selection.phone || selection.authUserId}</bdi>.
          </p>}
          {stale && <p role="alert">פרטי החשבון השתנו. יש לבחור חשבון מחדש.</p>}
          {!available && <p role="alert">יש להמתין לסנכרון עם המערכת לפני שינוי המינוי.</p>}
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={close}>ביטול</Button>
            <Button variant={mode === "remove" ? "destructive" : "default"} disabled={!ready || busy} onClick={save}>
              {busy && <Spinner data-icon="inline-start" />}
              {mode === "remove" ? "אישור הסרת המינוי" : holder ? "אישור ההחלפה" : "אישור המינוי"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

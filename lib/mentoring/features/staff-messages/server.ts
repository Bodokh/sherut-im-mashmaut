import "server-only";

import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import type { StaffProfile } from "../../contracts";
import { hasExecutiveAccess } from "../../domain";
import { MentoringServerError } from "../../server/db";
import { iso, staffFromRow } from "../../server/repository";
import { normalizeStaffMobile } from "../reminders/policy";
import { configuredReminderTransport, transportBlockedReason, validProviderName, type ReminderTransport } from "../reminders/transport";
import { MAX_STAFF_SMS_RECIPIENTS, staffSmsRecipientKey, type SendStaffSmsCommand, type StaffSmsBatchView, type StaffSmsDeliveryView } from "./contracts";

const MAX_BATCH_HISTORY = 20;

type ParticipantSmsAddress = {
  readonly id: string;
  readonly phone: string | null;
  readonly version: number;
  readonly lifecycle: string;
  readonly deleted_at: Date | null;
};

type SmsDestination = {
  readonly id: string;
  readonly phone: string;
  readonly staffIds: string[];
  readonly staffNames: string[];
  readonly participantIds: string[];
  manual: boolean;
};

export function eligibleStaffSmsPhone(staff: StaffProfile): string | null {
  return staff.active && !(hasExecutiveAccess(staff) && staff.smsMuted) ? normalizeStaffMobile(staff.phone) : null;
}

export function eligibleParticipantSmsPhone(participant: ParticipantSmsAddress): string | null {
  return participant.lifecycle === "active" && !participant.deleted_at ? normalizeStaffMobile(participant.phone) : null;
}

export async function lockSmsParticipantRecipients(client: PoolClient, organizationId: string, ids: readonly string[]): Promise<readonly ParticipantSmsAddress[]> {
  if (!ids.length) return [];
  return (await client.query<ParticipantSmsAddress>(`SELECT id,phone,version,lifecycle,deleted_at FROM mentoring.participants
    WHERE organization_id=$1 AND id=ANY($2::uuid[]) ORDER BY id FOR SHARE`, [organizationId, ids])).rows;
}

/** The command receipt and audit must commit in this same transaction. */
export async function createStaffSmsBatch(client: PoolClient, actor: StaffProfile, command: SendStaffSmsCommand, now: string, transport: ReminderTransport | null = configuredReminderTransport()): Promise<{ batchId: string; recipientCount: number; deliveryCount: number }> {
  const staffIds = command.recipients.flatMap((recipient) => "staffId" in recipient ? [recipient.staffId] : []);
  const members = await client.query("SELECT * FROM mentoring.memberships WHERE organization_id=$1 AND id=ANY($2::uuid[]) ORDER BY id FOR SHARE", [actor.organizationId, [...new Set([actor.id, ...staffIds])]]);
  const staff = new Map(members.rows.map(staffFromRow).map((member) => [member.id, member]));
  const currentActor = staff.get(actor.id);
  if (!currentActor?.active || !hasExecutiveAccess(currentActor)) throw new MentoringServerError("forbidden", "שליחת הודעות SMS זמינה להנהלה בלבד.");
  if (!transport || transportBlockedReason(transport) || !validProviderName(transport.provider)) throw new MentoringServerError("unavailable", "שליחת SMS אינה זמינה כעת. ההודעה לא נשמרה לשליחה מאוחרת.");
  if (typeof command.message !== "string" || !command.message.trim() || command.message.length > 1_000
    || command.recipients.length === 0 || command.recipients.length > MAX_STAFF_SMS_RECIPIENTS
    || new Set(command.recipients.map(staffSmsRecipientKey)).size !== command.recipients.length) {
    throw new MentoringServerError("validation", "יש להזין הודעה באורך של עד 1,000 תווים ולבחור נמענים.");
  }
  const participantIds = command.recipients.flatMap((recipient) => "participantId" in recipient ? [recipient.participantId] : []);
  const participants = new Map((await lockSmsParticipantRecipients(client, actor.organizationId, participantIds)).map((participant) => [participant.id, participant]));
  const destinations = new Map<string, SmsDestination>();
  const changedRecipient = () => new MentoringServerError("conflict", "פרטי אחד הנמענים השתנו. יש לרענן ולבדוק את בחירת הנמענים לפני השליחה.", "recipients");
  for (const recipient of command.recipients) {
    const member = "staffId" in recipient ? staff.get(recipient.staffId) : undefined;
    const participant = "participantId" in recipient ? participants.get(recipient.participantId) : undefined;
    if ("staffId" in recipient && member?.version !== recipient.expectedVersion) throw changedRecipient();
    if ("participantId" in recipient && participant?.version !== recipient.expectedVersion) throw changedRecipient();
    const phone = member ? eligibleStaffSmsPhone(member)
      : participant ? eligibleParticipantSmsPhone(participant)
        : "phone" in recipient ? normalizeStaffMobile(recipient.phone) : null;
    if (!phone) throw new MentoringServerError("validation", "אחד הנמענים אינו זמין לשליחת SMS. יש לבדוק שהכרטיס פעיל ושמספר הנייד תקין.", "recipients");

    const destination = destinations.get(phone) ?? { id: randomUUID(), phone, staffIds: [], staffNames: [], participantIds: [], manual: false };
    if (member) {
      destination.staffIds.push(member.id);
      destination.staffNames.push(member.displayName);
    }
    if (participant) destination.participantIds.push(participant.id);
    if ("phone" in recipient) destination.manual = true;
    destinations.set(phone, destination);
  }
  await client.query(`INSERT INTO mentoring.staff_sms_batches(id,organization_id,sender_staff_id,operation_id,message,selected_recipients,created_at)
    VALUES($1,$2,$3,$1,$4,$5::jsonb,$6)`, [command.operationId, actor.organizationId, actor.id, command.message, JSON.stringify(command.recipients), now]);
  await client.query(`INSERT INTO mentoring.staff_sms_deliveries(id,organization_id,batch_id,destination,recipient_staff_ids,recipient_names,recipient_participant_ids,has_manual_recipient,state,created_at,updated_at)
    SELECT id,$1,$2,phone,"staffIds","staffNames","participantIds",manual,'pending',$3,$3
    FROM jsonb_to_recordset($4::jsonb) AS destination(id uuid,phone text,"staffIds" uuid[],"staffNames" text[],"participantIds" uuid[],manual boolean)`,
  [actor.organizationId, command.operationId, now, JSON.stringify([...destinations.values()])]);
  return { batchId: command.operationId, recipientCount: command.recipients.length, deliveryCount: destinations.size };
}

export async function loadStaffSmsBatches(client: PoolClient, actor: StaffProfile): Promise<readonly StaffSmsBatchView[]> {
  if (!actor.active || !hasExecutiveAccess(actor)) return [];
  const batches = await client.query(`SELECT b.*,m.display_name AS sender_name FROM mentoring.staff_sms_batches b
    JOIN mentoring.memberships m ON m.organization_id=b.organization_id AND m.id=b.sender_staff_id
    JOIN mentoring.memberships viewer ON viewer.organization_id=b.organization_id AND viewer.id=$2 AND viewer.active=true
      AND (viewer.role='ceo' OR viewer.department_head IS NOT NULL)
    WHERE b.organization_id=$1 ORDER BY b.created_at DESC,b.id LIMIT $3`, [actor.organizationId, actor.id, MAX_BATCH_HISTORY]);
  if (!batches.rows.length) return [];
  const deliveries = await client.query("SELECT * FROM mentoring.staff_sms_deliveries WHERE organization_id=$1 AND batch_id=ANY($2::uuid[]) ORDER BY created_at,id", [actor.organizationId, batches.rows.map((batch) => batch.id)]);
  const participantIds = [...new Set<string>(deliveries.rows.flatMap((delivery) => delivery.recipient_participant_ids ?? []))];
  const names = new Map<string, string>();
  if (participantIds.length) {
    const participants = await client.query<{ id: string; display_name: string }>("SELECT id,display_name FROM mentoring.participants WHERE organization_id=$1 AND id=ANY($2::uuid[])", [actor.organizationId, participantIds]);
    for (const participant of participants.rows) names.set(participant.id, participant.display_name);
  }

  return batches.rows.map((batch): StaffSmsBatchView => ({
    id: String(batch.id), message: String(batch.message), senderName: String(batch.sender_name), createdAt: iso(batch.created_at), recipientCount: batch.selected_recipients.length,
    deliveries: deliveries.rows.filter((delivery) => delivery.batch_id === batch.id).map((delivery): StaffSmsDeliveryView => {
      const recipientParticipantIds: readonly string[] = delivery.recipient_participant_ids ?? [];
      const recipientNames = [...delivery.recipient_names, ...recipientParticipantIds.map((id) => names.get(id) ?? "חניכה")];
      if (delivery.has_manual_recipient) recipientNames.push(`מספר ידני ••••${String(delivery.destination).slice(-4)}`);
      return {
        id: String(delivery.id), recipientStaffIds: delivery.recipient_staff_ids,
        ...(recipientParticipantIds.length ? { recipientParticipantIds } : {}), recipientNames,
        state: delivery.state, reason: delivery.reason, providerReference: delivery.provider_reference, updatedAt: iso(delivery.updated_at),
      };
    }),
  }));
}

/** Caller holds the participant row lock used by SMS creation and claim. */
export async function purgeParticipantStaffSms(client: PoolClient, organizationId: string, participantId: string): Promise<"dispatching" | "uncertain" | null> {
  const columns = await client.query<{ count: number }>(`SELECT count(*)::int AS count FROM pg_attribute
    WHERE attrelid=to_regclass('mentoring.staff_sms_deliveries') AND NOT attisdropped
    AND attname IN ('recipient_participant_ids','has_manual_recipient')`);
  const count = columns.rows[0]?.count ?? 0;
  if (!count) return null;
  if (count !== 2) throw new MentoringServerError("not_configured", "לא ניתן להשלים מחיקה לצמיתות כרגע. יש לנסות שוב מאוחר יותר.");

  const args = [organizationId, participantId];
  // Serialize removals by batch before locking deliveries: two participants
  // from the same batch can be purged concurrently by separate accounts.
  const batches = await client.query<{ id: string }>(`SELECT b.id FROM mentoring.staff_sms_batches b
    WHERE b.organization_id=$1 AND EXISTS (
      SELECT 1 FROM mentoring.staff_sms_deliveries d WHERE d.organization_id=b.organization_id AND d.batch_id=b.id
      AND d.recipient_participant_ids @> ARRAY[$2]::uuid[]
    ) ORDER BY b.id FOR UPDATE`, args);
  if (!batches.rows.length) return null;
  const linked = await client.query<{ state: string }>(`SELECT state FROM mentoring.staff_sms_deliveries
    WHERE organization_id=$1 AND recipient_participant_ids @> ARRAY[$2]::uuid[] ORDER BY id FOR UPDATE`, args);
  if (linked.rows.some((delivery) => delivery.state === "dispatching")) return "dispatching";
  if (linked.rows.some((delivery) => delivery.state === "uncertain")) return "uncertain";

  await client.query(`DELETE FROM mentoring.staff_sms_deliveries
    WHERE organization_id=$1 AND recipient_participant_ids=ARRAY[$2]::uuid[]
    AND cardinality(recipient_staff_ids)=0 AND NOT has_manual_recipient`, args);
  await client.query(`UPDATE mentoring.staff_sms_deliveries SET recipient_participant_ids=array_remove(recipient_participant_ids,$2::uuid)
    WHERE organization_id=$1 AND recipient_participant_ids @> ARRAY[$2]::uuid[]`, args);
  const batchIds = batches.rows.map((batch) => batch.id);
  await client.query(`DELETE FROM mentoring.staff_sms_batches b WHERE b.organization_id=$1 AND b.id=ANY($2::uuid[])
    AND NOT EXISTS (SELECT 1 FROM mentoring.staff_sms_deliveries d WHERE d.organization_id=b.organization_id AND d.batch_id=b.id)`,
  [organizationId, batchIds]);
  await client.query(`UPDATE mentoring.staff_sms_batches b SET selected_recipients=(
      SELECT jsonb_agg(recipient.value ORDER BY recipient.position)
      FROM jsonb_array_elements(b.selected_recipients) WITH ORDINALITY AS recipient(value,position)
      WHERE recipient.value->>'participantId' IS DISTINCT FROM $2::text
    ) WHERE b.organization_id=$1 AND b.id=ANY($3::uuid[])`, [...args, batchIds]);
  return null;
}

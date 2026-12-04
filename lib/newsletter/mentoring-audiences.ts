import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { customFieldsSchema, normalizeContactPhone } from "@local/newsletter-studio/contactModel";
import { StudioError } from "@local/newsletter-studio/locales/errors";
import { ORGANIZATION_ID, withTransaction } from "../mentoring/server/db";
import { activeCeo } from "./managers";
import { NewsletterAccessError, type NewsletterActor } from "./store";

// Stable, organization-scoped identities distinguish synchronized lists from
// hand-curated lists, including those with an identical display name.
const lists = [
  { stage: "before", id: "9ac139fd-78e0-4796-b6f1-d625503855bb", name: "ליווי · לפני שירות / Before service" },
  { stage: "during", id: "fcb64819-01a7-4234-b152-4d27d02a3416", name: "ליווי · תוך כדי שירות / During service" },
  { stage: "after", id: "8d0bd170-5c0d-48c4-ac9f-38d74c9be8e8", name: "ליווי · אחרי שירות / Alumni" },
] as const;
type Stage = typeof lists[number]["stage"];
const stageKey = "imashmaut.serviceStage";
type Participant = { phone: string | null; stage: Stage | null; active: boolean };
type Profile = {
  id: string; phone: string | null; revision: string; eligible: boolean;
  custom_fields: Record<string, string>;
};

async function synchronize(actor: NewsletterActor, approved?: string) {
  const org = actor.organizationId;
  return withTransaction(async client => {
    if (org !== ORGANIZATION_ID || !await activeCeo(client, actor.userId)) throw new NewsletterAccessError();

    // Treat a phone shared with a paused or closed record as ambiguous too.
    const participants = await client.query<Participant>(
      `SELECT phone, service_stage AS stage, lifecycle='active' AS active
         FROM mentoring.participants WHERE organization_id=$1 AND deleted_at IS NULL`, [org]);
    const byPhone = new Map<string, Stage | null>();
    let candidates = 0;
    for (const { phone, stage, active } of participants.rows) {
      if (active && stage) candidates++;
      const number = normalizeContactPhone(phone ?? "");
      if (number) byPhone.set(number, byPhone.has(number) || !active ? null : stage);
    }

    const directory = await client.query<Profile>(
      `SELECT id, phone, revision, custom_fields,
          NOT archived AND (sms_status='subscribed' OR email_status='subscribed') AS eligible
         FROM newsletter.contact_directory WHERE organization_id=$1
           AND (phone=ANY($2::text[]) OR custom_fields ? $3) ORDER BY id`, [org, [...byPhone.keys()], stageKey]);
    const matched = new Map<Stage, string[]>(lists.map(list => [list.stage, []]));
    const edits: { id: string; stage: Stage | null }[] = [];
    let fieldsSkipped = 0;
    for (const profile of directory.rows) {
      const stage = profile.eligible && profile.phone ? byPhone.get(profile.phone) ?? null : null;
      if (stage) matched.get(stage)!.push(profile.id);
      const previous = profile.custom_fields[stageKey] ?? null;
      if (previous === stage) continue;
      // Preserve a pre-existing free-text value, even on an unmatched profile.
      if (previous !== null && !lists.some(list => list.stage === previous)) {
        if (stage) fieldsSkipped++;
        continue;
      }
      if (stage && !customFieldsSchema.safeParse({ ...profile.custom_fields, [stageKey]: stage }).success) {
        fieldsSkipped++;
        continue;
      }
      edits.push({ id: profile.id, stage });
    }

    const existing = await client.query<{ id: string; name: string; revision: string; members: string[] }>(
      `SELECT id, name, xmin::text AS revision, ARRAY(
          SELECT contact_id FROM newsletter.contact_members
          WHERE organization_id=l.organization_id AND list_id=l.id ORDER BY contact_id) AS members
         FROM newsletter.contact_lists l WHERE organization_id=$1
         AND (id=ANY($2::uuid[]) OR lower(name)=ANY($3::text[])) ORDER BY id`,
      [org, lists.map(l => l.id), lists.map(l => l.name.toLowerCase())]);
    const plan = lists.map(list => {
      const current = existing.rows.find(row => row.id === list.id);
      const old = new Set(current?.members);
      const next = new Set(matched.get(list.stage));
      const added = [...next].filter(id => !old.has(id));
      const removed = [...old].filter(id => !next.has(id));
      const create = !current && next.size > 0;
      if (create && existing.rows.some(row => row.name.toLowerCase() === list.name.toLowerCase())) {
        throw new StudioError(409, "listNameTaken");
      }
      return { ...list, name: current?.name ?? list.name, create, added, removed, total: next.size };
    });
    const summary = {
      groups: plan.map(({ stage, name, total, added, removed }) => ({ stage, name, total, added: added.length, removed: removed.length })),
      skipped: candidates - plan.reduce((n, group) => n + group.total, 0),
      fieldsSkipped, fieldUpdates: edits.length,
    };
    const revision = createHash("sha256").update(JSON.stringify({
      actor, plan, summary, edits, existing: existing.rows, profiles: directory.rows.map(row => [row.id, row.revision]),
    })).digest("hex");
    if (approved === undefined) return { ...summary, revision };
    if (approved !== revision) throw new StudioError(409, "changed");

    // Mutate only the reserved key. Consent, suppression, addresses and other
    // contact attributes are owned by Studio and never inferred from mentoring.
    if (edits.length) await client.query(
      `UPDATE newsletter.contacts c SET custom_fields=CASE WHEN e.stage IS NULL
           THEN c.custom_fields - $2::text ELSE jsonb_set(c.custom_fields,ARRAY[$2::text],to_jsonb(e.stage)) END
         FROM jsonb_to_recordset($3::jsonb) AS e(id uuid,stage text)
        WHERE c.organization_id=$1 AND c.id=e.id`, [org, stageKey, JSON.stringify(edits)]);
    for (const group of plan) {
      if (!group.added.length && !group.removed.length) continue;
      if (group.create) {
        const inserted = await client.query(
          "INSERT INTO newsletter.contact_lists(organization_id,id,name) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",
          [org, group.id, group.name]);
        if (!inserted.rowCount) throw new StudioError(409, "listChanged");
      } else {
        // Touch the list revision so concurrent edits and deletes are detected.
        await client.query("UPDATE newsletter.contact_lists SET name=name WHERE organization_id=$1 AND id=$2", [org, group.id]);
      }
      if (group.removed.length) await client.query(
        "DELETE FROM newsletter.contact_members WHERE organization_id=$1 AND list_id=$2 AND contact_id=ANY($3::uuid[])",
        [org, group.id, group.removed]);
      if (group.added.length) await client.query(
        "INSERT INTO newsletter.contact_members(organization_id,list_id,contact_id) SELECT $1,$2,unnest($3::uuid[])",
        [org, group.id, group.added]);
    }
    await client.query(
      `WITH recorded AS (
         INSERT INTO mentoring.operations(organization_id,actor_id,operation_id,payload_hash,response)
         SELECT $1,id,$3,$4,$5::jsonb FROM mentoring.memberships WHERE organization_id=$1 AND auth_user_id=$2
         RETURNING organization_id,actor_id,operation_id,response
       ) INSERT INTO mentoring.audit(id,organization_id,actor_id,operation_id,action,details)
         SELECT gen_random_uuid(),organization_id,actor_id,operation_id,'newsletter.mentoring.sync',response FROM recorded`,
      [org, actor.userId, randomUUID(), revision, JSON.stringify(summary)]);
    return { ...summary, revision };
  }, { repeatableRead: true });
}

export const mentoringAudiences = {
  preview(actor: NewsletterActor, input: unknown) {
    z.strictObject({}).parse(input);
    return synchronize(actor);
  },
  approve(actor: NewsletterActor, input: unknown) {
    const { revision } = z.strictObject({ revision: z.string().regex(/^[a-f0-9]{64}$/) }).parse(input);
    return synchronize(actor, revision);
  },
};
export type MentoringAudiencePreview = Awaited<ReturnType<typeof mentoringAudiences.preview>>;

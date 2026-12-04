import "server-only";
import { ORGANIZATION_ID, withTransaction } from "@/lib/mentoring/server/db";

// The account is shared. Lock only existing Studio contacts, in the same order
// as staff consent edits and the dispatch worker. A provider unblock is never consent.
export async function applyMicropayBlock(phone: string) {
  await withTransaction(async client => {
    await client.query(
      `WITH contact AS (
         SELECT organization_id,phone FROM newsletter.contacts
         WHERE organization_id=$1 AND phone=$2 FOR UPDATE
       ), changed AS (
         INSERT INTO newsletter.sms_permissions(organization_id,phone,status)
         SELECT organization_id,phone,'unsubscribed' FROM contact
         ON CONFLICT (organization_id,phone) DO UPDATE SET status=excluded.status
         WHERE sms_permissions.status<>excluded.status
         RETURNING organization_id,phone,status
       )
       INSERT INTO newsletter.sms_consent_events(organization_id,phone,status,evidence)
       SELECT organization_id,phone,status,'Micropay outbound SMS block' FROM changed`,
      [ORGANIZATION_ID, phone],
    );
  });
}

import "server-only";

import { getCache } from "@vercel/functions";
import { ORGANIZATION_ID, withTransaction } from "./mentoring/server/db";
import { privateHeaders } from "./mentoring/server/http";

// The crons run every minute. Any query wakes Neon and bills five more minutes,
// so an idle job stays off the database until its next work is due.
const TAG = "scheduled-jobs";
// Also the longest delay for work added without wakeScheduledJobs().
const CHECK_INTERVAL_MS = 30 * 60_000;
// Longer than the slowest cron interval, so briefly locked work gets another try.
const OVERDUE_MARGIN_MS = 6 * 60_000;

const DUE_TIMES = {
  newsletter: `
    SELECT scheduled_at AS due FROM newsletter.campaigns
      WHERE organization_id=$1 AND status IN ('scheduled','sending')
    UNION ALL SELECT experiment_due_at FROM newsletter.campaigns
      WHERE organization_id=$1 AND status IN ('scheduled','sending') AND experiment_winner IS NULL
    UNION ALL SELECT CASE r.status WHEN 'sending' THEN r.leased_until ELSE r.next_attempt_at END
      FROM newsletter.recipients r JOIN newsletter.campaigns c ON (c.organization_id,c.id)=(r.organization_id,r.campaign_id)
      WHERE r.organization_id=$1 AND r.status IN ('queued','sending') AND c.status IN ('scheduled','sending')
    UNION ALL SELECT scheduled_at FROM newsletter.sms_campaigns
      WHERE organization_id=$1 AND status IN ('scheduled','sending')
    UNION ALL SELECT updated_at + interval '5 minutes' FROM newsletter.sms_recipients
      WHERE organization_id=$1 AND status='sending'
    UNION ALL SELECT r.due_at
      FROM newsletter.flow_runs r JOIN newsletter.flows f ON (f.organization_id,f.id)=(r.organization_id,r.flow_id)
      WHERE r.organization_id=$1 AND r.status='waiting' AND f.enabled`,
  "staff-onboarding": `
    SELECT next_attempt_at AS due FROM mentoring.staff_onboarding_emails
      WHERE organization_id=$1 AND status='queued'`,
  // A weekly repeat gets its row only once due, at the same local time as the last one (see planReminderOccurrences).
  reminders: `
    SELECT CASE state WHEN 'dispatching' THEN lease_expires_at ELSE scheduled_at END AS due
      FROM mentoring.reminder_jobs WHERE organization_id=$1 AND state IN ('pending','blocked','dispatching')
    UNION ALL SELECT (scheduled_at AT TIME ZONE 'Asia/Jerusalem' + interval '7 days') AT TIME ZONE 'Asia/Jerusalem'
      FROM mentoring.reminder_jobs WHERE organization_id=$1 AND kind='seven_day_overdue' AND state<>'cancelled'`,
  "staff-messages": `
    SELECT CASE state WHEN 'dispatching' THEN lease_expires_at ELSE created_at END AS due
      FROM mentoring.staff_sms_deliveries WHERE organization_id=$1 AND state IN ('pending','dispatching')`,
} as const;

type ScheduledJob = keyof typeof DUE_TIMES;

/** Work overdue before `since` is excluded: a run that could not move it must not keep the database awake. */
export async function nextDueAt(job: ScheduledJob, since: Date): Promise<Date | null> {
  return withTransaction(async (client) => {
    // Recipients held for a subject test wait at infinity.
    const result = await client.query<{ due: Date | null }>(
      `SELECT min(due) AS due FROM (${DUE_TIMES[job]}) upcoming WHERE due>$2 AND isfinite(due)`, [ORGANIZATION_ID, since]);
    return result.rows[0]?.due ?? null;
  });
}

const cacheKey = (job: ScheduledJob) => `${TAG}:${job}`;

async function isIdle(job: ScheduledJob): Promise<boolean> {
  try {
    return Boolean(await getCache().get(cacheKey(job)));
  } catch {
    return false;
  }
}

async function stayAwake(job: ScheduledJob): Promise<void> {
  try {
    await getCache().delete(cacheKey(job));
  } catch {
    console.error("Scheduled job idle mark could not be cleared.");
  }
}

async function idleUntil(job: ScheduledJob, until: number): Promise<void> {
  const ttl = Math.floor((until - Date.now()) / 1000);
  if (ttl > 0) await getCache().set(cacheKey(job), true, { ttl, tags: [TAG] });
  else await stayAwake(job);
}

async function goIdle(job: ScheduledJob, startedAt: number): Promise<void> {
  try {
    const since = new Date(startedAt - OVERDUE_MARGIN_MS);
    let until = (Math.floor(Date.now() / CHECK_INTERVAL_MS) + 1) * CHECK_INTERVAL_MS;
    // Look again after every mark: work saved before the lookup is seen, and work saved after it clears the mark.
    for (;;) {
      await idleUntil(job, until);
      const due = await nextDueAt(job, since);
      if (!due || due.getTime() >= until) return;
      until = due.getTime();
    }
  } catch {
    console.error("Scheduled job could not go idle.");
    await stayAwake(job);
  }
}

/**
 * Call only after authenticating the request: a skipped run answers 204.
 * `busy` means the next pass must run: work was done, so more may be waiting, or a failure needs a retry.
 */
export async function runWhenDue(job: ScheduledJob, run: () => Promise<{ response: Response; busy: boolean }>): Promise<Response> {
  // Elsewhere the cache is per process, so another process could not clear it.
  if (process.env.VERCEL !== "1") return (await run()).response;
  if (await isIdle(job)) return new Response(null, { status: 204, headers: privateHeaders });
  const startedAt = Date.now();
  const { response, busy } = await run();
  // Clear the mark when busy: an overlapping run may have found every row locked and gone idle.
  if (busy) await stayAwake(job);
  else await goIdle(job, startedAt);
  return response;
}

/** Call after committing anything a scheduled job may have to act on. */
export async function wakeScheduledJobs(): Promise<void> {
  if (process.env.VERCEL !== "1") return;
  try {
    await getCache().expireTag(TAG);
  } catch {
    console.error("Scheduled jobs could not be woken.");
  }
}

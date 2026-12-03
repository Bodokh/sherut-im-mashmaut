import "server-only";

import type { PoolClient } from "pg";
import { createDraftStore, NewsletterAccessError, type NewsletterActor } from "@local/newsletter-studio/store";
import { withTransaction } from "../mentoring/server/db";

export { DraftConflictError, DraftNotFoundError, NewsletterAccessError, type NewsletterActor } from "@local/newsletter-studio/store";

// Hold the relevant grant through the read or write, including idempotent replays.
async function allowed(client: PoolClient, actor: NewsletterActor): Promise<boolean> {
  const params = [actor.organizationId, actor.userId];
  const membership = await client.query<{ active: boolean; role: string }>(
    "SELECT active, role FROM mentoring.memberships WHERE organization_id = $1 AND auth_user_id = $2 FOR SHARE",
    params,
  );
  const member = membership.rows[0];
  if (member && !member.active) return false;
  if (member?.role === "ceo") return true;
  const grant = await client.query(
    "SELECT 1 FROM mentoring.newsletter_managers WHERE organization_id = $1 AND auth_user_id = $2 FOR SHARE",
    params,
  );
  return grant.rowCount === 1;
}

export function resolveNewsletterActor(organizationId: string, userId: string): Promise<NewsletterActor | null> {
  const actor = { organizationId, userId };
  return withTransaction(async (client) => await allowed(client, actor) ? actor : null);
}

export function authorized<T>(actor: NewsletterActor, run: (client: PoolClient) => Promise<T>): Promise<T> {
  return withTransaction(async (client) => {
    if (!await allowed(client, actor)) throw new NewsletterAccessError();
    return run(client);
  });
}

export const { listDrafts, listDraftPage, listVersions, getDraft, createDraft, updateDraft } = createDraftStore(authorized);

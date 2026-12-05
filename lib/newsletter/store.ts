import "server-only";

import { studioAccess } from "./managers";
import type { PoolClient } from "pg";
import { createDraftStore, NewsletterAccessError, type NewsletterActor } from "@local/newsletter-studio/store";
import { withTransaction } from "../mentoring/server/db";

export { DraftConflictError, DraftNotFoundError, NewsletterAccessError, type NewsletterActor } from "@local/newsletter-studio/store";

export function resolveStudioAccess(organizationId: string, userId: string) {
  const actor = { organizationId, userId };
  return withTransaction(async (client) => {
    const access = await studioAccess(client, actor);
    return access ? { actor, communications: access === "communications" } : null;
  });
}

export function authorized<T>(actor: NewsletterActor, run: (client: PoolClient) => Promise<T>): Promise<T> {
  return withTransaction(async (client) => {
    if (!await studioAccess(client, actor)) throw new NewsletterAccessError();
    return run(client);
  });
}

export async function canUseWorkflows(client: PoolClient, actor: NewsletterActor) {
  return await studioAccess(client, actor) === "communications";
}

export const { listDrafts, listDraftPage, listVersions, getDraft, createDraft, updateDraft } =
  createDraftStore(authorized, canUseWorkflows);

// A narrower OAuth grant must stay narrow even when its owner is the CEO.
export const emailOnlyDrafts = createDraftStore(authorized, async () => false);

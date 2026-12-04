import "server-only";
import type { Authorized } from "@local/newsletter-studio/database";
import { createFlows } from "@local/newsletter-studio/flowService";
import { createInsights } from "@local/newsletter-studio/insightService";
import { createLibrary } from "@local/newsletter-studio/library";
import { createLimits } from "@local/newsletter-studio/limitService";
import { createProjects } from "@local/newsletter-studio/projectService";
import { createProposals } from "@local/newsletter-studio/proposals";
import { ORGANIZATION_ID, withTransaction } from "../mentoring/server/db";
import { activeCeo } from "./managers";
import { campaigns } from "./services";
import { sms, smsAuthorized } from "./sms-services";
import { authorized, NewsletterAccessError } from "./store";

const ceoAuthorized: Authorized = (actor, run) => withTransaction(async client => {
  if (actor.organizationId !== ORGANIZATION_ID || !await activeCeo(client, actor.userId)) {
    throw new NewsletterAccessError();
  }
  return run(client);
});

export const library = createLibrary(authorized);
export const limits = createLimits(smsAuthorized, ceoAuthorized);
export const insights = createInsights(smsAuthorized);
export const projects = createProjects(smsAuthorized, campaigns, sms);
export const proposals = createProposals(smsAuthorized, projects);
export const flows = createFlows(smsAuthorized, withTransaction);

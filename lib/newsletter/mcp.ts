import "server-only";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerNewsletterTools } from "@local/newsletter-studio/mcp";
import { contactListScope, draftScope, reportScope, segmentScope, smsDraftScope } from "../staff-mcp/config";
import { contacts, sms } from "./sms-services";
import { newsletterBrand } from "./brand";
import { audience, campaigns, emailOnlyAudience, emailOnlyCampaigns, emailOnlyEvents, events } from "./services";
import { createDraft, emailOnlyDrafts, getDraft, listDrafts, NewsletterAccessError, type NewsletterActor, updateDraft } from "./store";

export function createNewsletterMcpServer(actor: NewsletterActor, staffOrigin: string, scopes: readonly string[] = []) {
  const server = new McpServer({ name: "imashmaut-staff", version: "1.0.0" });
  attachNewsletterTools(server, actor, staffOrigin, scopes);
  return server;
}

export function attachNewsletterTools(server: McpServer, actor: NewsletterActor, staffOrigin: string, scopes: readonly string[]) {
  if (!scopes.includes(draftScope)) throw new NewsletterAccessError();
  const combined = scopes.includes(smsDraftScope) && scopes.includes(contactListScope);
  const segmentAudience = scopes.includes(contactListScope) ? audience : emailOnlyAudience;
  const visibleCampaigns = scopes.includes(contactListScope) ? campaigns : emailOnlyCampaigns;
  registerNewsletterTools(server, {
    projectDrafts: combined && scopes.includes(segmentScope) ? {
      preview: async (who, input) => (await import("./studio-services")).projects.preview(who, input),
      save: async (who, input) => (await import("./studio-services")).proposals.save(who, input),
    } : undefined,
    insights: combined && scopes.includes(reportScope) ? {
      read: async (who, input) => (await import("./studio-services")).insights.read(who, input),
    } : undefined,
    actor,
    brand: newsletterBrand,
    store: scopes.includes(contactListScope)
      ? { createDraft, getDraft, listDrafts, updateDraft } : emailOnlyDrafts,
    segments: scopes.includes(segmentScope) ? { listSegments: segmentAudience.listSegments, preview: visibleCampaigns.preview } : undefined,
    reports: scopes.includes(reportScope) ? {
      list: visibleCampaigns.list,
      report: scopes.includes(contactListScope) ? events.report : emailOnlyEvents.report,
    } : undefined,
    smsDrafts: scopes.includes(smsDraftScope) ? { saveTemplate: sms.saveTemplate } : undefined,
    contactLists: scopes.includes(contactListScope) ? { lists: contacts.lists, saveList: contacts.saveList } : undefined,
    reviewBaseUrl: staffOrigin + "/newsletter",
    guidance: ["Use warm, direct language. Address young women in the feminine in Hebrew."],
  });
}

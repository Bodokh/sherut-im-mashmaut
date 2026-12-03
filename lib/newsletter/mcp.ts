import "server-only";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerNewsletterTools } from "@local/newsletter-studio/mcp";
import { contactListScope, reportScope, segmentScope, smsDraftScope } from "../staff-mcp/config";
import { contacts, sms } from "./sms-services";
import { newsletterBrand } from "./brand";
import { audience, campaigns, events } from "./services";
import { createDraft, getDraft, listDrafts, type NewsletterActor, updateDraft } from "./store";

export function createNewsletterMcpServer(actor: NewsletterActor, staffOrigin: string, scopes: readonly string[] = []) {
  const server = new McpServer({ name: "imashmaut-staff", version: "1.0.0" });
  attachNewsletterTools(server, actor, staffOrigin, scopes);
  return server;
}

export function attachNewsletterTools(server: McpServer, actor: NewsletterActor, staffOrigin: string, scopes: readonly string[]) {
  registerNewsletterTools(server, {
    actor,
    brand: newsletterBrand,
    store: { createDraft, getDraft, listDrafts, updateDraft },
    segments: scopes.includes(segmentScope) ? { listSegments: audience.listSegments, preview: campaigns.preview } : undefined,
    reports: scopes.includes(reportScope) ? { list: campaigns.list, report: events.report } : undefined,
    smsDrafts: scopes.includes(smsDraftScope) ? { saveTemplate: sms.saveTemplate } : undefined,
    contactLists: scopes.includes(contactListScope) ? { lists: contacts.lists, saveList: contacts.saveList } : undefined,
    reviewBaseUrl: staffOrigin + "/newsletter",
    guidance: ["Use warm, direct language. Address young women in the feminine in Hebrew."],
  });
}

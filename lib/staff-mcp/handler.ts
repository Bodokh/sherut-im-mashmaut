import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { ORGANIZATION_ID } from "../mentoring/server/db";
import { privateHeaders, readJsonBody } from "../mentoring/server/http";
import { attachNewsletterTools } from "../newsletter/mcp";
import { resolveNewsletterActor } from "@/lib/newsletter/store";
import { isNewsletterCeo } from "../newsletter/managers";
import { contactListScope, draftScope, smsDraftScope, type staffConnection } from "./config";

type Config = ReturnType<typeof staffConnection>;

function deny(status: number, challenge?: string) {
  return new Response(null, { status, headers: challenge ? { ...privateHeaders, "WWW-Authenticate": challenge } : privateHeaders });
}

export function discovery(config: Config) {
  if (!config) return deny(404);
  return Response.json(config.metadata, { headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" } });
}

export async function staffMcp(request: Request, config: Config) {
  if (!config) return deny(503);
  const origin = request.headers.get("origin");
  if (origin && origin !== config.origin) return deny(403);
  const challenge = 'Bearer resource_metadata="' + config.metadataUrl + '", scope="' + draftScope + '"';
  if (!/^Bearer +[^\s,]+$/i.test(request.headers.get("authorization") ?? "")) return deny(401, challenge);
  try {
    const client = await clerkClient();
    const state = await client.authenticateRequest(request, {
      acceptsToken: "oauth_token", audience: config.metadata.resource,
    });
    const grant = state.toAuth();
    if (!grant?.isAuthenticated || !grant.userId) return deny(401, challenge + ', error="invalid_token"');
    if (!grant.scopes.includes(draftScope)) return deny(403, challenge + ', error="insufficient_scope"');
    const body = await readJsonBody(request, 512 * 1024);
    if (!body.ok) return deny(400);
    const actor = await resolveNewsletterActor(ORGANIZATION_ID, grant.userId);
    if (!actor) return deny(403);
    // The compatibility endpoint remains email-only. SMS services recheck the
    // CEO role inside each transaction, even after tool discovery succeeds.
    const requested = config.metadata.scopes_supported.filter(scope => grant.scopes.includes(scope));
    const requiresCeo = (scope: string) => scope === smsDraftScope || scope === contactListScope;
    const scopes = requested.some(requiresCeo) && !await isNewsletterCeo(actor.userId)
      ? requested.filter(scope => !requiresCeo(scope)) : requested;
    const server = new McpServer({ name: "imashmaut-staff", version: "1.0.0" });
    try {
      attachNewsletterTools(server, actor, config.reviewOrigin, scopes);
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined, enableJsonResponse: true,
      });
      await server.connect(transport);
      const response = await transport.handleRequest(request, { parsedBody: body.value });
      for (const [name, value] of Object.entries(privateHeaders)) response.headers.set(name, value);
      return response;
    } finally {
      await server.close();
    }
  } catch {
    return deny(503);
  }
}

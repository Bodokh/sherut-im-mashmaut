import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import "../mentoring/server/typescript-loader.mjs";
import { staffConnection } from "../../lib/staff-mcp/config.ts";

const mock = "data:text/javascript," + encodeURIComponent(`
  export function notFound() { throw new Error("not found"); }
  export const session = {};
  export const auth = async () => session.browser;
  export const clerkClient = async () => ({
    async authenticateRequest(request, options) {
      session.options = options;
      session.authorization = request.headers.get("authorization");
      return { toAuth: () => session.oauth };
    },
  });
  export const resolveStudioAccess = async (organizationId,userId) => ["editor","ceo","communications"].includes(userId) && !session.revoked
    ? {actor: {organizationId,userId}, communications: userId !== "editor"} : null;
  const unexpected = async () => { throw new Error("tools/list must not access contact or SMS records"); };
  export const contacts = { lists: unexpected, saveList: unexpected };
  export const sms = { saveTemplate: unexpected };
  export const isSenderActive = unexpected;
  export class NewsletterAccessError extends Error {}
  export class DraftConflictError extends Error { reason = session.approved ? "approved" : "conflict"; }
  export class DraftNotFoundError extends Error {}
  export const createDraft = async (actor,content) => ({revision:1,content});
  export const listDrafts = async () => [];
  export const authorized = async () => {throw new Error("tools/list must not query subscriber data")};
  export const getDraft = async () => null;
  export const updateDraft = async () => {throw new DraftConflictError()};
  export const emailOnlyDrafts = { createDraft, getDraft, listDrafts, updateDraft };
`);
const hook = registerHooks({
  resolve(name, ctx, next) {
    if (name === "next/navigation" || name === "@clerk/nextjs/server" || name === "@/lib/newsletter/store" ||
        (ctx.parentURL?.includes("/lib/newsletter/") && ["./store", "./sms-services"].includes(name))) {
      return {shortCircuit:true,url:mock};
    }
    return next(name,ctx);
  },
});
const {session} = await import(mock);
const staff = await import("../../app/api/staff/mcp/route.ts");
const staffMetadata = await import("../../app/.well-known/oauth-protected-resource/api/staff/mcp/route.ts");
const legacy = await import("../../app/api/staff/newsletter/mcp/route.ts");
const legacyMetadata = await import("../../app/.well-known/oauth-protected-resource/api/staff/newsletter/mcp/route.ts");
const {saveDraft} = await import("../../lib/newsletter/save.ts");
hook.deregister();
const origin = "https://staff.example.org";
function request(data, headers={}, path="/api/staff/newsletter/drafts") {
  return new Request(origin + path, {
    method:"POST", body:JSON.stringify(data),
    headers:{"content-type":"application/json",accept:"application/json, text/event-stream",...headers},
  });
}

test("local MCP discovery is limited to development keys and loopback review links", () => {
  const local = {
    NODE_ENV: "development",
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_fixture",
    STAFF_MCP_CLERK_ISSUER: "https://clerk.example.org",
    STAFF_MCP_LOCAL_ORIGIN: "http://localhost:43176",
  };
  const connection = staffConnection(local);
  assert.equal(connection.metadata.resource, "http://localhost:43176/api/staff/mcp");
  assert.equal(connection.reviewOrigin, "http://localhost:43176/staff");
  for (const override of [
    { NODE_ENV: "production" },
    { VERCEL: "1" },
    { NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_fixture" },
    { STAFF_MCP_LOCAL_ORIGIN: "http://staff.example.org:43176" },
    { STAFF_MCP_CLERK_ISSUER: "http://clerk.example.org" },
  ]) {
    assert.equal(staffConnection({ ...local, ...override }), null);
  }
});

for (const [path, { POST }, { GET }, issuerKey] of [
  ["/api/staff/mcp", staff, staffMetadata, "STAFF_MCP_CLERK_ISSUER"],
  ["/api/staff/newsletter/mcp", legacy, legacyMetadata, "NEWSLETTER_CLERK_ISSUER"],
]) {
  test(`${path} checks its own OAuth audience, scopes and current newsletter access`, async () => {
    const rpc = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };
    const authorization = "Bearer test-oauth-grant";
    const call = (headers = {}) => POST(request(rpc, { authorization, ...headers }, path));
    process.env.NEXT_PUBLIC_STAFF_HOST = "staff.example.org";
    delete process.env.STAFF_MCP_CLERK_ISSUER;
    delete process.env.NEWSLETTER_CLERK_ISSUER;
    assert.equal((await call()).status, 503);
    assert.equal(GET().status, 404);
    process.env[issuerKey] = "https://clerk.example.org/";
    const discovery = await GET().json();
    assert.equal(discovery.resource, origin + path);
    assert.deepEqual(discovery.authorization_servers, ["https://clerk.example.org/"]);
    const canonical = path === "/api/staff/mcp";
    const emailScopes = ["newsletter:drafts", "newsletter:segments", "newsletter:reports"];
    const restricted = [
      ["newsletter:sms:drafts", ["create_sms_draft"]],
      ["newsletter:contact-lists", ["list_contact_lists", "create_contact_list"]],
    ];
    const allScopes = [...emailScopes, ...restricted.map(([scope]) => scope)];
    assert.deepEqual([...discovery.scopes_supported].sort(), (canonical ? allScopes : emailScopes).slice().sort());
    const challenge = `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource${path}", scope="newsletter:drafts"`;
    session.browser = { isAuthenticated: true, sessionStatus: "active", userId: "editor" };
    session.oauth = { isAuthenticated: false };
    session.options = undefined;
    const browserOnly = await POST(request(rpc, {}, path));
    assert.equal(browserOnly.status, 401);
    assert.equal(browserOnly.headers.get("www-authenticate"), challenge);
    assert.equal((await call({ origin: "https://other.example.org" })).status, 403);
    assert.equal(session.options, undefined);
    const invalid = await call();
    assert.equal(invalid.status, 401);
    assert.equal(invalid.headers.get("www-authenticate"), challenge + ', error="invalid_token"');
    assert.deepEqual(session.options, { acceptsToken: "oauth_token", audience: origin + path });
    assert.equal(session.authorization, authorization);
    session.oauth = { isAuthenticated: true, userId: "editor", scopes: ["profile"] };
    const insufficient = await call();
    assert.equal(insufficient.status, 403);
    assert.equal(insufficient.headers.get("www-authenticate"), challenge + ', error="insufficient_scope"');
    session.oauth.scopes = ["newsletter:drafts"];
    session.oauth.userId = "denied";
    assert.equal((await call()).status, 403);
    session.oauth.userId = "editor";
    session.revoked = false;
    const response = await call({ origin });
    assert.equal(response.status, 200);
    const baseline = (await response.json()).result.tools.map((tool) => tool.name);
    assert.equal(baseline.length,8);
    assert.ok(baseline.includes("duplicate_newsletter_draft"));
    assert.match(response.headers.get("cache-control"),/no-store/);
    const optionalEmail = [
      ["newsletter:segments", ["search_newsletter_segments", "count_newsletter_recipients"]],
      ["newsletter:reports", ["list_newsletter_campaigns", "get_newsletter_campaign_report", "compare_newsletter_campaigns"]],
    ];
    for (const [scope, extra] of optionalEmail) {
      session.oauth.scopes = ["newsletter:drafts",scope];
      const listed = await (await call()).json();
      assert.deepEqual(listed.result.tools.map((tool) => tool.name).sort(), [...baseline, ...extra].sort());
    }
    const emailTools = [...baseline, ...optionalEmail.flatMap(([, tools]) => tools)];
    async function expectTools(userId, scopes, expected) {
      session.oauth = { isAuthenticated: true, userId, scopes };
      const response = await call();
      assert.equal(response.status, 200);
      const { result } = await response.json();
      assert.deepEqual(result.tools.map(tool => tool.name).sort(), [...expected].sort());
    }
    await expectTools("editor", allScopes, emailTools);
    session.oauth = { isAuthenticated: true, userId: "ceo", scopes: allScopes.slice(1) };
    assert.equal((await call()).status, 403, "optional grants cannot replace the required draft scope");
    await expectTools("ceo", emailScopes, emailTools);
    for (const [scope, extra] of restricted) {
      await expectTools("ceo", ["newsletter:drafts", scope], canonical ? [...baseline, ...extra] : baseline);
    }
    for (const user of ["ceo", "communications"]) {
      const paidTools = restricted.flatMap(([, tools]) => tools);
      const projects = ["estimate_campaign_project", "propose_campaign_project", "get_campaign_insights"];
      await expectTools(user, allScopes, canonical ? [...emailTools, ...paidTools, ...projects] : emailTools);
      await expectTools(user, allScopes.filter(scope => scope !== "newsletter:segments"),
        [...baseline, ...optionalEmail[1][1], ...(canonical ? [...paidTools, "get_campaign_insights"] : [])]);
    }
    await expectTools("editor", allScopes, emailTools);
    session.revoked = true;
    assert.equal((await call()).status, 403);
    session.revoked = false;
  });
}

test("browser saves check session, same-origin account and revision", async () => {
  const headers = {origin,"X-Mentoring-Account":"editor"};
  const content = {language:"he",subject:"חדשות",preheader:"",blocks:[{type:"text",title:"",body:"שלום"}]};
  const data = {content,key:crypto.randomUUID()};
  session.browser = {isAuthenticated:false};
  assert.equal((await saveDraft(request(data,headers))).status,401);
  session.browser = {isAuthenticated:true,sessionStatus:"active",userId:"editor"};
  assert.equal((await saveDraft(request(data,{origin}))).status,401);
  assert.equal((await saveDraft(request(data,{...headers,origin:"https://other.example.org"}))).status,403);
  assert.equal((await saveDraft(request(data,headers))).status,200);
  const id = crypto.randomUUID();
  assert.equal((await saveDraft(request(data,headers),id)).status,400);
  const update = () => saveDraft(request({...data,expectedRevision:1},headers),id);
  const conflict = await update();
  assert.equal(conflict.status,409);
  assert.equal((await conflict.json()).code,"conflict");
  session.approved = true;
  const approved = await update();
  assert.equal(approved.status,409);
  const response = await approved.json();
  assert.equal(response.code,"approved");
  assert.match(response.error,/טיוטה חדשה/);
  const english = await saveDraft(request({ ...data, expectedRevision: 1 }, {
    ...headers, "X-Newsletter-Locale": "en",
  }), id);
  assert.equal(english.status, 409);
  const translated = await english.json();
  assert.equal(translated.code, "approved");
  assert.match(translated.error, /save your changes as a new draft/);
  assert.equal((await saveDraft(request({...data,key:crypto.randomUUID()},headers))).status,200);
});

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { CampaignError } from "@local/newsletter-studio/campaign";
import { AudienceError } from "@local/newsletter-studio/audience";
import "../mentoring/server/typescript-loader.mjs";

// Use the real HTTP boundary and package errors. Replace all I/O and capture Next's deferred callback.
const fixture = "data:text/javascript," + encodeURIComponent(`
  export const state = {};
  export const newsletterSession = async () => state.session;
  export const getVerifiedIdentity = async () => state.identity;
  export class NewsletterAccessError extends Error {}
  export const after = callback => state.deferred.push(callback);
  export const runSmsQueue = async () => { state.smsRuns++; if (state.smsFailure) throw state.smsFailure; return state.processed; };
  export const wakeScheduledJobs = async () => { state.wakes.push(state.runs); };
  export const runWhenDue = async (job, run) => {
    const { response, busy } = await run();
    state.jobs.push([job, busy]);
    return response;
  };
  export const ORGANIZATION_ID = "fixture-org";
  export const flows = {
    run: async (org) => { state.flowRuns.push(org); if (state.flowFailure) throw state.flowFailure; },
    draft: record("flows.draft"), exit: record("flows.exit"),
  };
  export const projects = { preview: record("projects.preview"), approve: record("projects.approve") };
  export const library = {}, limits = {}, forms = {}, insights = {}, mentoringAudiences = {}, proposals = {};
  export const contacts = { lists: record("contacts.lists"), importRows: record("contacts.importRows") };
  export const sms = { flowSmsPreview: record("flowSmsPreview"), flowSmsApprove: record("flowSmsApprove"), preview: record("sms.preview"), approve: record("sms.approve") };
  export const runNewsletterQueue = async () => {
    state.runs++;
    if (state.failure) throw state.failure;
    return 0;
  };
  function record(operation) {
    return async (...args) => {
      state.calls.push([operation, ...args]);
      if (state.failure) throw state.failure;
      return { operation };
    };
  }
  export const audience = {
    directory: record("directory"), previewSegment: record("previewSegment"), importRows: record("importRows"),
  };
  export const listDraftPage = record("listDraftPage");
  export const campaigns = { page: record("page"), approve: record("approve"), control: record("control"), test: record("test") };
  export const events = { report: record("report") };
`);
const stubs = new Set([
  "@/lib/mentoring/server/db", "@/lib/newsletter/studio-services",
  "@/lib/newsletter/forms", "@/lib/newsletter/mentoring-audiences",
  "next/server", "@/lib/mentoring/server/auth", "@/lib/newsletter/services",
  "@/lib/newsletter/session", "@/lib/newsletter/store", "@/lib/newsletter/sms-services", "@/lib/scheduled-jobs",
]);
const hook = registerHooks({
  resolve(id, context, next) {
    return stubs.has(id) ? { shortCircuit: true, url: fixture } : next(id, context);
  },
});
const { state } = await import(fixture);
const { POST } = await import("../../app/api/staff/newsletter/operations/route.ts");
const { GET } = await import("../../app/api/internal/newsletter/route.ts");
hook.deregister();

const origin = "https://staff.example.test";
const actor = { organizationId: crypto.randomUUID(), userId: "editor" };
test.beforeEach(() => {
  Object.assign(state, {
    flowRuns: [], flowFailure: null, wakes: [], jobs: [], processed: 0,
    session: { status: 200, actor }, identity: null, calls: [], deferred: [], runs: 0, smsRuns: 0, smsFailure: null, failure: null,
  });
});

function post(operation, input = {}, headers = {}) {
  return POST(new Request(origin + "/api/staff/newsletter/operations", {
    method: "POST",
    headers: { origin, "content-type": "application/json", "X-Mentoring-Account": actor.userId, ...headers },
    body: JSON.stringify({ operation, input }),
  }));
}

test("staff commands require access, the same account, and same-origin JSON", async () => {
  for (const status of [401, 403]) {
    state.session = { status };
    assert.equal((await post("overview")).status, status);
  }
  state.session = { status: 200, actor };
  assert.equal((await post("overview", {}, { "X-Mentoring-Account": "other" })).status, 401);
  assert.equal((await post("overview", {}, { origin: "https://other.example.test" })).status, 403);
  assert.equal((await post("overview", {}, { "content-type": "text/plain" })).status, 400);
  assert.deepEqual(state.calls, []);
  const response = await post("overview");
  assert.match(response.headers.get("cache-control"), /private, no-store/);
  assert.deepEqual(await response.json(), { data: { operation: "directory" } });
  assert.deepEqual(state.calls, [["directory", actor, {}]]);
});

test("the directory and segment preview pass the verified staff actor and search or rules to storage", async () => {
  const query = { search: "שלום", status: "subscribed", page: 1 };
  const rules = { mode: "all", include: [{field:"language",value:"he"}], exclude: [] };
  assert.equal((await post("overview", query)).status, 200);
  assert.equal((await post("audience.previewSegment", rules)).status, 200);
  assert.deepEqual(state.calls, [["directory", actor, query], ["previewSegment", actor, rules]]);
});

test("campaign and draft pickers scope each page to the verified actor and only offer unsent drafts", async () => {
  const filters = { q: "hello", page: 2, pageSize: 10, sort: "oldest", status: "paused" };
  assert.equal((await post("campaign.page", filters)).status, 200);
  assert.equal((await post("draft.page", { q:"test", availableOnly:false })).status, 200);
  assert.deepEqual(state.calls, [["page", actor, filters], ["listDraftPage", actor, {q:"test",availableOnly:true}]]);
  assert.deepEqual(state.deferred, []);
});

test("unknown commands, malformed reports and invalid CSV batches fail before service calls", async () => {
  assert.equal((await post("campaign.delete")).status, 400);
  assert.equal((await post("campaign.report", { id: "bad" })).status, 400);
  const row = { email: "reader@example.test" };
  for (const rows of [[], [{}], Array(1001).fill(row)]) {
    assert.equal((await post("importRows", { rows, commit: true })).status, 400);
  }
  assert.deepEqual(state.calls, []);
  const id = crypto.randomUUID();
  assert.equal((await post("campaign.report", { id })).status, 200);
  assert.equal((await post("importRows", { rows: [row], commit: false })).status, 200);
  assert.deepEqual(state.calls, [["report", actor, id], ["importRows", actor, [row], false]]);
});

test("staff errors follow the interface locale and keep internal details private", async () => {
  const english = { "X-Newsletter-Locale": "en-US" };
  const he = await post("campaign.delete");
  assert.match((await he.json()).error, /פעולה לא מוכרת/);
  const unsupported = await post("campaign.delete", {}, { "X-Newsletter-Locale": "fr" });
  assert.match((await unsupported.json()).error, /פעולה לא מוכרת/);
  const mismatch = await post("overview", {}, { ...english, "X-Mentoring-Account": "other" });
  assert.match((await mismatch.json()).error, /account changed/);
  state.failure = new AudienceError(409, "duplicateEmail");
  const duplicate = await post("overview", {}, english);
  assert.equal(duplicate.status, 409);
  assert.match((await duplicate.json()).error, /already in the list/);
  state.failure = new CampaignError(409, "changed");
  const changed = await post("campaign.approve", {}, english);
  assert.match((await changed.json()).error, /draft or audience changed/);
  state.failure = new Error("private provider detail");
  const unavailable = await post("overview", {}, english);
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { error: "The operation couldn’t be completed. Try again." });
});

test("test delivery requires a verified address for the current staff identity", async () => {
  const input = { draftId: crypto.randomUUID(), revision: 1, key: crypto.randomUUID() };
  const verifiedEmail = "editor@example.test";
  for (const identity of [null, { userId: "other", verifiedEmail }, { userId: actor.userId, verifiedEmail: null }]) {
    state.identity = identity;
    assert.equal((await post("campaign.test", input)).status, 403);
  }
  state.identity = { userId: actor.userId, verifiedEmail };
  assert.equal((await post("campaign.test", input)).status, 200);
  assert.deepEqual(state.calls, [["test", actor, input, verifiedEmail]]);
  assert.deepEqual(state.deferred, []);
});

test("only successful approval and resume schedule queue work after the response", async () => {
  const id = crypto.randomUUID();
  const approval = { draftId: crypto.randomUUID(), revision: 1, segmentIds: [], fingerprint: "a".repeat(64) };
  state.failure = new CampaignError(409, "changed");
  assert.equal((await post("campaign.approve", approval)).status, 409);
  state.failure = null;
  assert.equal((await post("campaign.control", { id, action: "pause" })).status, 200);
  assert.deepEqual(state.deferred, []);
  assert.equal((await post("campaign.approve", approval)).status, 200);
  assert.equal((await post("campaign.control", { id, action: "resume" })).status, 200);
  assert.deepEqual(state.calls.slice(-2), [["approve", actor, approval], ["control", actor, { id, action: "resume" }]]);
  assert.equal(state.runs, 0);
  assert.equal(state.deferred.length, 2);
  assert.deepEqual(state.wakes, [0, 0, 0], "accepted operations wake the crons before responding; the rejected one does not");
  for (const callback of state.deferred) await callback();
  assert.equal(state.runs, 2);
  assert.deepEqual(state.wakes, [0, 0, 0, 1, 2], "the crons are woken again after each immediate run");
});

test("cron requires a configured bearer secret and reports queue failures without details", async (t) => {
  const previous = process.env.CRON_SECRET;
  t.after(() => {
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
  });
  const secret = crypto.randomUUID();
  const call = (authorization, method = "GET") => GET(new Request(origin + "/api/internal/newsletter", {
    method, headers: authorization ? { authorization } : {},
  }));
  delete process.env.CRON_SECRET;
  assert.equal((await call("Bearer " + secret)).status, 401);
  process.env.CRON_SECRET = secret;
  for (const value of [undefined, secret, "Bearer wrong"]) assert.equal((await call(value)).status, 401);
  assert.equal((await call("Bearer " + secret, "HEAD")).status, 401);
  assert.equal(state.runs, 0);
  const response = await call("Bearer " + secret);
  assert.equal(response.status, 204);
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.equal(state.runs, 1);
  state.processed = 8;
  assert.equal((await call("Bearer " + secret)).status, 204);
  assert.deepEqual(state.jobs, [["newsletter", false], ["newsletter", true]], "a queue with a backlog keeps the job awake");
  Object.assign(state, { processed: 0, runs: 1, smsRuns: 1, flowRuns: ["fixture-org"] });
  state.failure = new Error("private provider detail");
  const failed = await call("Bearer " + secret);
  assert.equal(failed.status, 503);
  assert.deepEqual(state.jobs.at(-1), ["newsletter", true], "a failed queue is retried on the next pass");
  assert.equal(await failed.text(), "");
  assert.equal(state.smsRuns, 2);
  state.failure = null;
  state.smsFailure = new Error("private SMS detail");
  const smsFailure = await call("Bearer " + secret);
  assert.equal(smsFailure.status, 503);
  assert.equal(await smsFailure.text(), "");
  assert.equal(state.runs, 3);
  assert.deepEqual(state.flowRuns, Array(3).fill("fixture-org"));
  state.smsFailure = null;
  state.flowFailure = new Error("private queue detail");
  const flowFailure = await call("Bearer " + secret);
  assert.equal(flowFailure.status, 503);
  assert.equal(await flowFailure.text(), "");
});

test("only SMS approval schedules SMS delivery and internal methods are never exposed", async () => {
  for (const operation of ["contacts.lists", "contacts.importRows", "sms.preview"]) {
    assert.equal((await post(operation, { filter: "test" })).status, 200);
    assert.deepEqual(state.calls.at(-1), [operation, actor, { filter: "test" }]);
  }
  for (const operation of ["sms.processQueue", "sms.receipt", "sms.unsubscribe", "contacts.constructor"]) {
    assert.equal((await post(operation)).status, 400);
  }
  assert.equal((await post("sms.approve", {}, { "X-Mentoring-Account": "other" })).status, 401);
  assert.equal(state.deferred.length, 0);
  assert.equal((await post("sms.approve", { confirmed: true })).status, 200);
  assert.equal(state.deferred.length, 1);
  await state.deferred[0]();
  assert.equal(state.smsRuns, 1);
  assert.equal(state.runs, 0);
});

test("workflow drafts and estimates never send, approvals defer only the reviewed channels", async () => {
  for (const operation of ["projects.preview", "flows.draft"]) {
    assert.equal((await post(operation)).status, 200);
    assert.deepEqual(state.calls.at(-1), [operation, actor, {}]);
  }
  for (const operation of ["flows.run", "whatsapp.page", "whatsapp.preview", "whatsapp.approve", "whatsapp.consent", "projects.constructor", "proposals.save"]) {
    assert.equal((await post(operation)).status, 400);
  }
  assert.equal(state.deferred.length, 0);
  assert.equal((await post("projects.approve", { confirmed: true })).status, 200);
  assert.equal(state.deferred.length, 1);
  assert.deepEqual([state.runs, state.smsRuns], [0, 0]);
  await state.deferred[0]();
  assert.deepEqual([state.runs, state.smsRuns], [1, 1]);
  assert.deepEqual(state.flowRuns, []);
});

test("workflow exit and preview cannot dispatch, and paid approval remains bound to the signed-in reviewer", async () => {
  const id = crypto.randomUUID();
  for (const operation of ["flows.exit", "flowSmsPreview"]) {
    assert.equal((await post(operation, { id })).status, 200);
    assert.deepEqual(state.calls.at(-1), [operation, actor, { id }]);
  }
  const approval = { id, confirmed: true, fingerprint: "preview", key: crypto.randomUUID() };
  assert.equal((await post("flowSmsApprove", approval, { "X-Mentoring-Account": "other" })).status, 401);
  assert.equal((await post("flowSmsApprove", approval, { origin: "https://other.example.test" })).status, 403);
  assert.equal(state.calls.length, 2);
  assert.equal(state.deferred.length, 0);
  assert.equal((await post("flowSmsApprove", approval)).status, 200);
  assert.deepEqual(state.calls.at(-1), ["flowSmsApprove", actor, approval]);
  assert.equal(state.deferred.length, 1);
  await state.deferred[0]();
  assert.deepEqual([state.runs, state.smsRuns], [0, 1]);
});

test("testing alternate content uses only the verified reviewer's email and never schedules a campaign", async () => {
  state.identity = { userId: actor.userId, verifiedEmail: "editor@example.test" };
  const input = { draftId: crypto.randomUUID(), revision: 1, variant: "B",
    alternateDraft: { draftId: crypto.randomUUID(), revision: 3 }, key: crypto.randomUUID() };
  assert.equal((await post("campaign.test", input)).status, 200);
  assert.deepEqual(state.calls, [["test", actor, input, "editor@example.test"]]);
  assert.equal(state.deferred.length, 0);
});

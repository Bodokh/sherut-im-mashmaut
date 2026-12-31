import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { verifyNewsletterLifecycle } from "./lifecycle.mjs";
import test from "node:test";
import "../mentoring/server/typescript-loader.mjs";

// NEWSLETTER_PG_BIN=/path/to/postgresql/bin node --conditions=react-server --experimental-strip-types --test tests/newsletter/store.integration.test.mjs
// Only this disposable cluster is used. Never load a workspace database URL.
const bin = process.env.NEWSLETTER_PG_BIN;
test("newsletter PostgreSQL integration", { skip: !bin, timeout: 90_000 }, async (t) => {
  const root = mkdtempSync("/tmp/newsletter-");
  const data = join(root, "data");
  const pg = (program, ...args) => execFileSync(join(bin, program), ["-D", data, ...args]);
  let running = false;
  let pool;
  t.after(async () => {
    await pool?.end();
    if (running) pg("pg_ctl", "-m", "fast", "stop");
    rmSync(root, { recursive: true, force: true });
  });
  pg("initdb", "--locale=C", "-E", "UTF8", "-A", "trust", "-U", "postgres");
  pg("pg_ctl", "-o", `-k ${root} -h ""`, "-l", join(root, "server.log"), "start");
  running = true;
  process.env.MENTORING_DATABASE_URL = `postgresql://postgres@localhost/postgres?host=${root}`;
  delete process.env.VERCEL;
  delete process.env.VERCEL_ENV;
  Object.assign(process.env, {
    NEWSLETTER_SMS_DELIVERY: "local", NEWSLETTER_SMS_PRICE_PER_SEGMENT: "0.02",
    NODE_ENV: "test", NEWSLETTER_DELIVERY: "local", NEWSLETTER_PUBLIC_ORIGIN: "http://localhost:3000",
    NEWSLETTER_OUTBOX_NAME: "studio-test-" + randomUUID(), CRON_SECRET: randomUUID(),
    NEWSLETTER_FROM: "editor@example.test", NEWSLETTER_REPLY_TO: "reply@example.test",
    NEWSLETTER_CONFIRMATION_FROM: "confirm@example.test",
    NEWSLETTER_TRACK_CLICKS: "true", NEWSLETTER_TRACK_OPENS: "true",
  });
  const outbox = join(tmpdir(), process.env.NEWSLETTER_OUTBOX_NAME);
  t.after(() => rmSync(outbox, { recursive: true, force: true }));
  const { getDatabasePool } = await import("../../lib/mentoring/server/db.ts");
  pool = getDatabasePool();
  const dir = new URL("../../db/mentoring/", import.meta.url);
  const migrations = readdirSync(dir).filter((name) => name.endsWith(".sql")).sort();
  const migrate = (files) => pool.query(["BEGIN;", ...files.map((name) => readFileSync(new URL(name, dir), "utf8")), "COMMIT"].join("\n"));
  const cutover = migrations.indexOf("020_newsletter_package.sql");
  assert.ok(cutover > 0);
  await migrate(migrations.slice(0, cutover));
  await t.test("package migration preserves existing drafts and accepts legacy saves after cutover", async () => {
    const { ORGANIZATION_ID } = await import("../../lib/mentoring/server/db.ts");
    const draftId = randomUUID();
    const content = { language: "he", subject: "הזמנה", preheader: "", blocks: [{ type: "text", title: "", body: "שלום" }] };
    const legacySave = (revision) => pool.query(
      `INSERT INTO mentoring.newsletter_revisions
         (organization_id, draft_id, revision, author_user_id, idempotency_key, content)
       VALUES ($1, $2, $3, 'legacy-editor', $4, $5) ON CONFLICT DO NOTHING RETURNING *`,
      [ORGANIZATION_ID, draftId, revision, "legacy-" + revision, content],
    );
    const first = await legacySave(1);
    await migrate(migrations.slice(cutover));
    const second = await legacySave(2);
    assert.equal((await legacySave(2)).rowCount, 0);
    const versions = await pool.query("SELECT * FROM newsletter.revisions WHERE draft_id = $1 ORDER BY revision", [draftId]);
    assert.deepEqual(versions.rows, [first.rows[0], second.rows[0]]);
    await assert.rejects(pool.query("UPDATE mentoring.newsletter_revisions SET revision=3 WHERE draft_id=$1", [draftId]), {code: "55000"});
  });

  await t.test("mentoring audience approval", async () => (await import("./mentoring-audiences.fixture.mjs")).verifyMentoringAudiences(pool));
  const { testGrants } = await import("./grants.fixture.mjs");
  await t.test("CEO grants and revocation", () => testGrants(pool));

  const {
    createDraft, getDraft, updateDraft, listDrafts, listVersions, resolveStudioAccess,
    DraftConflictError, DraftNotFoundError, NewsletterAccessError,
  } = await import("../../lib/newsletter/store.ts");

  async function staff(role) {
    const organizationId = randomUUID();
    const userId = "user_" + randomUUID();
    await pool.query("INSERT INTO mentoring.organizations (id,name) VALUES ($1,'Test')", [organizationId]);
    await pool.query(`INSERT INTO mentoring.memberships (id,organization_id,auth_user_id,display_name,role)
      VALUES ($1,$2,$3,'Test',$4)`, [randomUUID(), organizationId, userId, role]);
    return { organizationId, userId };
  }
  const ceo = await staff("ceo");
  await t.test("confirmed signup through delivery, signed feedback and MCP analytics", async t => {
    await verifyNewsletterLifecycle(t, pool, outbox);
  });
  const other = await staff("ceo");
  const manager = { organizationId: ceo.organizationId, userId: "user_" + randomUUID() };
  const content = { language: "he", subject: "עדכונים", preheader: "", blocks: [{ type: "text", title: "חדשות", body: "שלום" }] };
  const edit = { ...content, subject: "גיליון חדש" };
  await pool.query("INSERT INTO mentoring.newsletter_managers (organization_id,auth_user_id) VALUES ($1,$2)", [manager.organizationId, manager.userId]);
  await t.test("independent manager and CEO access, ordinary staff and deactivated accounts excluded", async () => {
    for (const actor of [ceo, manager]) assert.deepEqual(await resolveStudioAccess(actor.organizationId, actor.userId), { actor, communications: actor === ceo });
    const mentor = await staff("mentor");
    await assert.rejects(listDrafts(mentor), NewsletterAccessError);
    await pool.query("INSERT INTO mentoring.newsletter_managers (organization_id,auth_user_id) VALUES ($1,$2)", [mentor.organizationId, mentor.userId]);
    assert.deepEqual(await listDrafts(mentor), []);
    await pool.query("UPDATE mentoring.memberships SET active=false WHERE auth_user_id=$1", [mentor.userId]);
    assert.equal(await resolveStudioAccess(mentor.organizationId, mentor.userId), null);
    await assert.rejects(createDraft(mentor, content, "a"), NewsletterAccessError);
  });

  await t.test("active CEOs can access SMS and the phone directory while email-only and cross-organization grants cannot", async () => {
    const { ORGANIZATION_ID } = await import("../../lib/mentoring/server/db.ts");
    const { sms, contacts } = await import("../../lib/newsletter/sms-services.ts");
    const actor = { organizationId: ORGANIZATION_ID, userId: "sms-" + randomUUID() };
    await pool.query("INSERT INTO mentoring.newsletter_managers (organization_id,auth_user_id) VALUES ($1,$2)", [ORGANIZATION_ID,actor.userId]);
    assert.deepEqual(await resolveStudioAccess(ORGANIZATION_ID, actor.userId), { actor, communications: false });
    for (const denied of [actor, ceo]) {
      await assert.rejects(contacts.lists(denied, {}), NewsletterAccessError);
      await assert.rejects(sms.page(denied, {}), NewsletterAccessError);
    }
    await pool.query(`INSERT INTO mentoring.memberships (id, organization_id, auth_user_id, display_name, role)
      VALUES ($1,$2,$3,'SMS test','ceo')`, [randomUUID(), ORGANIZATION_ID, actor.userId]);
    const list = await contacts.saveList(actor, { name: "Contacts test" });
    const profile = await contacts.save(actor, {
      name: "Manual test", phone: "0501234567", email: "manual-save@example.org",
      language: "he", listIds: [list.id], manualApproval: true,
    });
    assert.equal(profile.smsStatus, "subscribed");
    assert.equal(profile.emailStatus, "subscribed");
    const { audience } = await import("../../lib/newsletter/services.ts");
    const subscriber = await audience.saveSubscriber(actor, {
      name: "Email test", email: "manual-subscriber@example.org", language: "en", manualApproval: true,
    });
    assert.equal(subscriber.status, "subscribed");
    assert.equal((await contacts.lists(actor, { search: "Contacts test" })).total, 1);
    assert.equal((await sms.page(actor, {})).total, 0);
    await pool.query("UPDATE mentoring.memberships SET active=false WHERE organization_id=$1 AND auth_user_id=$2", [ORGANIZATION_ID, actor.userId]);
    await assert.rejects(contacts.lists(actor, {}), NewsletterAccessError);
    await assert.rejects(sms.page(actor, {}), NewsletterAccessError);
  });

  await t.test("MCP writes reviewable PostgreSQL revisions with stable private URLs", async (t) => {
    const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
    const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
    const { createNewsletterMcpServer } = await import("../../lib/newsletter/mcp.ts");
    const actor = await staff("ceo");
    const origin = "https://staff.example.invalid";
    const server = createNewsletterMcpServer(actor, origin, ["newsletter:drafts"]);
    const client = new Client({ name: "newsletter-integration", version: "1" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    t.after(async () => { await client.close(); await server.close(); });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const call = async (name, args) => {
      const result = await client.callTool({ name, arguments: args });
      assert.ok(!result.isError, result.content[0].text);
      return result.structuredContent;
    };
    const created = await call("create_newsletter_draft", { content, key: "initial" });
    const { id } = created;
    assert.equal(created.reviewUrl, origin + "/newsletter/" + id + "?revision=1");
    const update = { id, expectedRevision: 1, content: edit, key: "revision" };
    const revised = await call("update_newsletter_draft", update);
    assert.equal(revised.reviewUrl, origin + "/newsletter/" + id + "?revision=2");
    assert.deepEqual(await call("update_newsletter_draft", update), revised);
    const latest = await call("get_newsletter_draft", { id });
    assert.equal(latest.revision, 2);
    assert.deepEqual(latest.content, edit);
    assert.deepEqual((await getDraft(actor, id, 1)).content, content);
    assert.deepEqual((await getDraft(actor, id, 2)).content, edit);
  });

  const [first, retry] = await Promise.all([createDraft(manager, content, "create"), createDraft(manager, content, "create")]);
  const { id } = first;
  await t.test("concurrent duplicate creates, conflicting reuse and tenant isolation", async () => {
    assert.deepEqual(first, retry);
    assert.throws(() => createDraft(manager, content, "bad\0key"), { name: "ZodError" });
    assert.equal(first.revision, 1);
    await assert.rejects(createDraft(manager, edit, "create"), DraftConflictError);
    assert.equal(await getDraft(other, id), null);
    assert.deepEqual(await listVersions(other, id), []);
    await assert.rejects(updateDraft(other, id, 1, edit, "update"), DraftNotFoundError);
  });
  await t.test("concurrent identical updates replay and preserve pinned history", async () => {
    const update = () => updateDraft(ceo, id, 1, edit, "update");
    const [saved, repeated] = await Promise.all([update(), update()]);
    assert.equal(saved.revision, 2);
    assert.deepEqual(repeated, saved);
    assert.deepEqual(await getDraft(ceo, id, 1), first);
    assert.deepEqual(await getDraft(manager, id), saved);
    assert.deepEqual(await createDraft(manager, content, "create"), first);
    await assert.rejects(updateDraft(ceo, id, 1, content, "update"), DraftConflictError);
    await assert.rejects(updateDraft(ceo, id, 2, edit, "update"), DraftConflictError);
    await assert.rejects(updateDraft(ceo, id, 100, edit, "skip"), DraftConflictError);
    assert.equal(await getDraft(ceo, id, 3), null);
    assert.deepEqual((await listVersions(ceo, id)).map((v) => v.revision), [2, 1]);
    const { content: savedContent, ...summary } = saved;
    assert.deepEqual(savedContent, edit);
    assert.deepEqual(await listDrafts(manager), [summary]);
    await assert.rejects(pool.query("DELETE FROM newsletter.revisions WHERE draft_id=$1", [id]), {code: "55000"});
  });
  await t.test("simultaneous edits cannot overwrite one another", async () => {
    const attempts = await Promise.allSettled([updateDraft(manager, id, 2, content, "one"), updateDraft(ceo, id, 2, edit, "two")]);
    assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 1);
    assert.ok(attempts.find((r) => r.status === "rejected")?.reason instanceof DraftConflictError);
    assert.equal((await getDraft(ceo, id)).revision, 3);
  });
  await t.test("approval freezes content without blocking identical retries", async () => {
    const actor = await staff("ceo");
    const draft = await createDraft(actor, content, "approved");
    const save = () => updateDraft(actor, draft.id, 1, edit, "last-edit");
    const saved = await save();
    await pool.query(
      `INSERT INTO newsletter.campaigns
         (organization_id, id, draft_id, revision, subject, language, approved_by, fingerprint,
          segment_ids, sender, reply_to, mode, template, token_marker, status, scheduled_at)
       VALUES ($1, $2, $3, 2, $4, 'he', $5, 'fixture', '{}', 'test@example.invalid',
               'test@example.invalid', 'local', '{}', 'fixture', 'scheduled', now())`,
      [actor.organizationId, randomUUID(), draft.id, edit.subject, actor.userId],
    );
    await assert.rejects(updateDraft(actor, draft.id, 2, content, "too-late"),
      error => error instanceof DraftConflictError && error.reason === "approved");
    assert.deepEqual(await save(), saved);
    assert.deepEqual(await getDraft(actor, draft.id), { ...saved, approved: true });
  });
  await t.test("revocation blocks reads and replay even with an already-resolved actor", async () => {
    await pool.query("DELETE FROM mentoring.newsletter_managers WHERE auth_user_id=$1", [manager.userId]);
    await assert.rejects(getDraft(manager, id), NewsletterAccessError);
    await assert.rejects(createDraft(manager, content, "create"), NewsletterAccessError);
  });
  await t.test("direct Micropay callbacks settle only known accepted tasks", async () => {
    const { ORGANIZATION_ID } = await import("../../lib/mentoring/server/db.ts");
    const { POST } = await import("../../app/api/newsletter/micropay/route.ts");
    const campaign = randomUUID();
    await pool.query(`INSERT INTO newsletter.sms_campaigns
      (organization_id,id,approved_by,approval_key,fingerprint,request_digest,name,message,language,sender,
       public_origin,mode,list_ids,segment_ids,segments,currency,status,scheduled_at)
      VALUES($1,$2,'test',gen_random_uuid(),'test','test','Test','Test','en','test',
        'https://example.test','micropay',ARRAY[gen_random_uuid()],'{}',1,'ILS','completed',now())`,[ORGANIZATION_ID,campaign]);
    await pool.query(`INSERT INTO newsletter.sms_recipients
      (organization_id,campaign_id,contact_id,name,phone,segments,status)
      VALUES($1,$2,gen_random_uuid(),'Test','+972501234567',1,'sending')`, [ORGANIZATION_ID,campaign]);
    const status = async () => (await pool.query("SELECT status FROM newsletter.sms_recipients WHERE campaign_id=$1",[campaign])).rows[0].status;
    const ip="192.0.2.42";
    const previous=process.env.NEWSLETTER_MICROPAY_CALLBACK_IPS;
    Object.assign(process.env,{VERCEL:"1",VERCEL_ENV:"production",NEWSLETTER_MICROPAY_CALLBACK_IPS:ip});
    const call = async (msgid, outcome="ok", phone="0501234567") => (await POST(new Request("https://example.test/api/newsletter/micropay", {
      method:"POST", headers:{"content-type":"application/json","x-vercel-forwarded-for":ip},
      body:JSON.stringify({type:"pushreg",msgid,phone,status:outcome}),
    }))).status;
    try {
      assert.equal(await call("54123"),503);
      assert.equal(await status(),"sending");
      await pool.query("UPDATE newsletter.sms_recipients SET status='accepted',provider_id='54123' WHERE campaign_id=$1",[campaign]);
      assert.equal(await call("99999"),200);
      assert.equal(await call("54123","nd","0501234568"),200);
      assert.equal(await status(),"accepted");
      assert.equal(await call("54123"),200);
      assert.equal(await call("54123"),200);
      assert.equal(await call("54123","nd"),200);
      assert.equal(await status(),"delivered");
      await pool.query(`INSERT INTO newsletter.sms_recipients
        (organization_id,campaign_id,contact_id,name,phone,segments,status,provider_id)
        VALUES($1,$2,gen_random_uuid(),'Test','+972501234568',1,'accepted','54124')`, [ORGANIZATION_ID,campaign]);
      assert.equal(await call("54124","nd","0501234568"),200);
      const outcomes = async () => (await pool.query(
        "SELECT status FROM newsletter.sms_recipients WHERE campaign_id=$1 ORDER BY provider_id", [campaign],
      )).rows.map(row => row.status);
      assert.deepEqual(await outcomes(), ["delivered","failed"]);
      assert.equal(await call("54124","nd","0501234568"),200);
      assert.equal(await call("54124","ok","0501234568"),200);
      assert.deepEqual(await outcomes(), ["delivered","failed"]);
    } finally {
      delete process.env.VERCEL;
      delete process.env.VERCEL_ENV;
      if (previous === undefined) delete process.env.NEWSLETTER_MICROPAY_CALLBACK_IPS;
      else process.env.NEWSLETTER_MICROPAY_CALLBACK_IPS=previous;
    }
  });
  await t.test("Micropay blocks suppress only existing Studio phones and audit a change once", async () => {
    const { ORGANIZATION_ID: org } = await import("../../lib/mentoring/server/db.ts");
    const { applyMicropayBlock } = await import("../../lib/newsletter/micropay-block.ts");
    const phone = "+972507771234";
    const pending = "+972507771235";
    const unknown = "+972507771236";
    const { rows: [subscriber] } = await pool.query(
      `INSERT INTO newsletter.subscribers(organization_id,email,language,source,status)
       VALUES ($1,'block-test@example.invalid','he','manual','subscribed') RETURNING id`, [org]);
    await pool.query("UPDATE newsletter.contacts SET phone=$1 WHERE organization_id=$2 AND id=$3", [phone, org, subscriber.id]);
    await pool.query("INSERT INTO newsletter.contacts(organization_id,phone) VALUES ($1,$2),($3,$4)",
      [org, pending, other.organizationId, phone]);
    await pool.query("INSERT INTO newsletter.sms_permissions(organization_id,phone,status) VALUES ($1,$2,'subscribed')", [org, phone]);

    await Promise.all([phone, phone, pending, unknown].map(applyMicropayBlock));
    const phones = [phone, pending, unknown];
    const directory = await pool.query(
      `SELECT organization_id,phone,sms_status,email_status FROM newsletter.contact_directory
       WHERE phone=ANY($1::text[]) ORDER BY phone,email_status`, [phones]);
    assert.deepEqual(directory.rows, [
      {organization_id: other.organizationId, phone, sms_status: "unknown", email_status: "none"},
      {organization_id: org, phone, sms_status: "unsubscribed", email_status: "subscribed"},
      {organization_id: org, phone: pending, sms_status: "unsubscribed", email_status: "none"},
    ]);
    const events = await pool.query(
      `SELECT organization_id,phone,status,actor_user_id,evidence FROM newsletter.sms_consent_events
       WHERE phone=ANY($1::text[]) ORDER BY phone`, [phones]);
    assert.deepEqual(events.rows, [phone, pending].map(number => ({
      organization_id: org, phone: number, status: "unsubscribed", actor_user_id: null, evidence: "Micropay outbound SMS block",
    })));
    assert.equal((await pool.query("SELECT 1 FROM newsletter.sms_permissions WHERE phone=$1", [unknown])).rowCount, 0);
  });
  await t.test("reviewed journeys across the installed Staff email and SMS services", async () => {
    const { verifyStaffJourneys } = await import("./journeys.fixture.mjs");
    await verifyStaffJourneys(pool);
  });
  await t.test("scheduled jobs find their next due work", async () => {
    const { verifyNextDue } = await import("./scheduled-jobs.fixture.mjs");
    await verifyNextDue(pool);
  });
});

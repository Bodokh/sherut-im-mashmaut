import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import "../server/typescript-loader.mjs";

const enabled = process.env.MENTORING_INTEGRATION_TESTS === "1";

test("public join retries are private and atomic, throttled across concurrent requests, and never enroll a participant", { skip: !enabled }, async (t) => {
  assert.notEqual(process.env.NODE_ENV, "production");
  const url = new URL(process.env.MENTORING_DATABASE_URL);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return t.skip("Needs a disposable local database.");
  const { getDatabasePool } = await import("../../../lib/mentoring/server/db.ts");
  const { POST } = await import("../../../app/api/mentoring/join/route.ts");
  const db = getDatabasePool();
  const ip = "192.0.2.42";
  const sourceHash = createHash("sha256").update(ip).digest("hex");
  const phones = ["+972501234567", "+972501234568"];
  const vercel = process.env.VERCEL;
  process.env.VERCEL = "1";
  let fixtureReady = false;
  t.after(async () => {
    if (vercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = vercel;
    try {
      if (!fixtureReady) return;
      await db.query("DELETE FROM mentoring.join_requests WHERE phone = ANY($1)", [phones]);
      await db.query("DELETE FROM mentoring.join_request_limits WHERE source_hash = $1", [sourceHash]);
    } finally {
      await db.end();
    }
  });

  const form = {
    displayName: "שם לבדיקה", phone: "050-123-4567", serviceType: "national",
    serviceStage: "during", servicePlace: "בדיקה", serviceRole: "התנדבות",
  };
  const original = await db.query(
    "SELECT 1 FROM mentoring.join_requests WHERE phone = ANY($1) UNION ALL SELECT 1 FROM mentoring.join_request_limits WHERE source_hash = $2",
    [phones, sourceHash],
  );
  assert.equal(original.rowCount, 0, "Needs unused local test fixtures");
  fixtureReady = true;

  const signup = (details) => POST(new Request("https://example.org/api/mentoring/join", {
    method: "POST", body: JSON.stringify(details),
    headers: { "x-real-ip": ip, origin: "https://example.org", "content-type": "application/json" },
  }));
  const first = await signup(form);
  assert.equal(first.status, 202);
  assert.deepEqual(await first.json(), { ok: true });
  const retries = await Promise.all(Array.from({ length: 11 }, () => signup({ displayName: "שינוי שם", phone: "+972501234567" })));
  assert.equal(retries.filter(({ status }) => status === 202).length, 9);
  assert.equal(retries.filter(({ status }) => status === 429).length, 2);
  for (const retry of retries) assert.deepEqual(await retry.json(), { ok: retry.status === 202 });
  assert.equal((await signup({ ...form, phone: "0501234568" })).status, 429);
  const pending = await db.query("SELECT display_name, phone, service_type, service_stage, service_place, service_role FROM mentoring.join_requests WHERE phone = ANY($1)", [phones]);
  assert.deepEqual(pending.rows, [{
    display_name: form.displayName, phone: "+972501234567", service_type: form.serviceType,
    service_stage: form.serviceStage, service_place: form.servicePlace, service_role: form.serviceRole,
  }]);
  assert.equal((await db.query("SELECT 1 FROM mentoring.participants WHERE phone = '+972501234567'")).rowCount, 0);
  await db.query("UPDATE mentoring.join_request_limits SET expires_at = now() - interval '1 minute' WHERE source_hash = $1", [sourceHash]);
  assert.equal((await signup({ ...form, phone: "0501234568" })).status, 202);
});

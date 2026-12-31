import assert from "node:assert/strict";
import { test } from "node:test";
import "./typescript-loader.mjs";

process.env.MENTORING_DATABASE_URL = "postgresql://unit:unit@127.0.0.1:1/unit";
const { getDatabasePool } = await import("../../../lib/mentoring/server/db.ts");
const { runWhenDue, wakeScheduledJobs } = await import("../../../lib/scheduled-jobs.ts");
const { createScheduledReminderHandler } = await import("../../../lib/mentoring/features/reminders/scheduled.ts");
const { createScheduledStaffSmsHandler } = await import("../../../lib/mentoring/features/staff-messages/scheduled.ts");

const contextKey = Symbol.for("@vercel/request-context");
const start = Date.parse("2026-12-31T10:05:16Z");
const minute = 60_000;

function setup(t, { vercel = "1", nextDue = null } = {}) {
  const previous = { vercel: process.env.VERCEL, context: globalThis[contextKey], connect: getDatabasePool().connect };
  t.after(() => {
    if (previous.vercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previous.vercel;
    globalThis[contextKey] = previous.context;
    getDatabasePool().connect = previous.connect;
  });
  if (vercel === null) delete process.env.VERCEL;
  else process.env.VERCEL = vercel;
  t.mock.timers.enable({ apis: ["Date"], now: start });

  const entries = new Map();
  const state = { nextDue, runs: 0, lookups: 0, outcome: { status: 204, busy: false }, cacheDown: false, onLookup: async () => {} };
  const guard = () => { if (state.cacheDown) throw new Error("cache unavailable"); };
  globalThis[contextKey] = { get: () => ({ cache: {
    get: async (key) => { guard(); const entry = entries.get(key); return entry && entry.expires > Date.now() ? entry.value : null; },
    set: async (key, value, { ttl, tags }) => { guard(); entries.set(key, { value, tags, expires: Date.now() + ttl * 1000 }); },
    delete: async (key) => { guard(); entries.delete(key); },
    expireTag: async (tag) => { guard(); for (const [key, entry] of entries) if (entry.tags.includes(tag)) entries.delete(key); },
  } }) };
  getDatabasePool().connect = async () => ({
    release() {},
    query: async (sql) => {
      if (!sql.includes("min(due)")) return { rows: [] };
      state.lookups += 1;
      const due = state.nextDue;
      await state.onLookup();
      return { rows: [{ due }] };
    },
  });
  const run = (job = "newsletter") => runWhenDue(job, async () => {
    state.runs += 1;
    return { response: new Response(null, { status: state.outcome.status }), busy: state.outcome.busy };
  });
  const at = (offset) => t.mock.timers.setTime(start + offset);
  return { state, entries, run, at };
}

test("an idle job leaves the database alone until the next half-hour check", async (t) => {
  const { state, run, at } = setup(t);
  await run();
  assert.deepEqual([state.runs, state.lookups], [1, 1]);
  at(24 * minute); // 10:29:16
  const skipped = await run();
  assert.equal(skipped.status, 204);
  assert.match(skipped.headers.get("cache-control"), /no-store/);
  assert.deepEqual([state.runs, state.lookups], [1, 1]);
  at(25 * minute); // 10:30:16
  await run();
  assert.equal(state.runs, 2);
});

test("a job wakes on time for work due before the half-hour check", async (t) => {
  const { state, run, at } = setup(t, { nextDue: new Date("2026-12-31T10:12:00Z") });
  await run();
  at(6 * minute); // 10:11:16
  await run();
  assert.equal(state.runs, 1);
  at(7 * minute); // 10:12:16
  await run();
  assert.equal(state.runs, 2);
});

test("each job is idle on its own, and new work wakes all of them", async (t) => {
  const { state, run, at } = setup(t);
  await run("newsletter");
  await run("reminders");
  assert.equal(state.runs, 2, "one idle job must not silence another");
  at(minute);
  await wakeScheduledJobs();
  await run("newsletter");
  await run("reminders");
  assert.equal(state.runs, 4);
});

test("work saved while the next due time is being looked up is not missed", async (t) => {
  const { state, run, at } = setup(t);
  state.onLookup = wakeScheduledJobs;
  await run();
  at(minute);
  await run();
  assert.equal(state.runs, 2);
});

test("earlier work saved while a later due time is being marked is not missed", async (t) => {
  const { state, run, at } = setup(t, { nextDue: new Date("2026-12-31T10:20:00Z") });
  state.onLookup = async () => {
    if (state.lookups > 1) return;
    state.nextDue = new Date("2026-12-31T10:10:00Z");
    await wakeScheduledJobs();
  };
  await run();
  at(6 * minute); // 10:11:16
  await run();
  assert.equal(state.runs, 2);
});

test("switched-off SMS delivery reports itself but does not hold the database awake", async (t) => {
  setup(t);
  const blocked = { blocked: true, considered: 0, claimed: 0, outcomes: {} };
  const reminders = { state: "delivery_blocked", scanned: 1, planned: 1, pages: 1, scanComplete: true, more: false, deliveryBlocked: true, considered: 0, claimed: 0, outcomes: {} };
  const options = { secret: () => "unit-secret", actorId: () => "22222222-2222-4222-8222-222222222222" };
  const statuses = async (handler) => {
    const call = async () => (await handler(new Request("https://example.test/cron", { headers: { authorization: "Bearer unit-secret" } }))).status;
    return [await call(), await call()];
  };
  assert.deepEqual(await statuses(createScheduledStaffSmsHandler({ ...options, run: async () => blocked })), [503, 204]);
  assert.deepEqual(await statuses(createScheduledReminderHandler({ ...options, run: async () => reminders })), [503, 204]);
  await wakeScheduledJobs();
  const incomplete = { ...reminders, state: "scan_incomplete", scanComplete: false, more: true };
  assert.deepEqual(await statuses(createScheduledReminderHandler({ ...options, run: async () => incomplete })), [503, 503]);
});

test("a job keeps running while it is busy or work is already due", async (t) => {
  const { state, entries, run, at } = setup(t);
  for (const [outcome, nextDue] of [
    [{ status: 503, busy: true }, null],
    [{ status: 204, busy: false }, new Date(start)],
  ]) {
    Object.assign(state, { runs: 0, outcome, nextDue });
    at(0);
    assert.equal((await run()).status, outcome.status);
    at(minute);
    await run();
    assert.equal(state.runs, 2);
    entries.clear();
  }
});

test("finishing a backlog clears an idle mark left by an overlapping run", async (t) => {
  const { state, entries, run, at } = setup(t);
  await runWhenDue("newsletter", async () => {
    await run(); // The next minute's cron finds every row locked and goes idle.
    assert.equal(entries.size, 1);
    return { response: new Response(null, { status: 204 }), busy: true };
  });
  at(minute);
  await run();
  assert.equal(state.runs, 2);
});

test("cache or lookup trouble falls back to running every time", async (t) => {
  const { state, run, at } = setup(t);
  t.mock.method(console, "error", () => {});
  state.cacheDown = true;
  assert.equal((await run()).status, 204);
  await run();
  await wakeScheduledJobs();
  assert.equal(state.runs, 2);
  state.cacheDown = false;
  state.onLookup = async () => { throw new Error("database unavailable"); };
  assert.equal((await run()).status, 204);
  at(minute);
  await run();
  assert.equal(state.runs, 4);
});

test("nothing is skipped or cached outside Vercel", async (t) => {
  const { state, entries, run } = setup(t, { vercel: null });
  await run();
  await run();
  await wakeScheduledJobs();
  assert.deepEqual([state.runs, state.lookups, entries.size], [2, 0, 0]);
});

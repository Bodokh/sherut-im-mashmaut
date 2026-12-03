import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import "../mentoring/server/typescript-loader.mjs";
import { newsletterResendKey } from "../../lib/newsletter/delivery-config.ts";

// Every case imports a fresh host module. Never load credentials from .env.
async function host(mode, env = {}) {
  for (const name of ["VERCEL", "VERCEL_ENV", "NEWSLETTER_DELIVERY", "NEWSLETTER_FROM", "NEWSLETTER_REPLY_TO",
    "NEWSLETTER_RESEND_API_KEY","NEWSLETTER_RESEND_WEBHOOK_SECRET","CRON_SECRET","NEWSLETTER_CONFIRMATION_FROM"]) {
    delete process.env[name];
  }
  Object.assign(process.env, { NODE_ENV: "test", RESEND_API_KEY: "unused", NEWSLETTER_DELIVERY: mode, ...env });
  return import("../../lib/newsletter/provider.ts?test=" + randomUUID());
}

test("live delivery requires explicit configuration and can reuse the project key", async () => {
  assert.equal((await host("")).provider.mode, "disabled");
  assert.equal((await host("local", { NODE_ENV: "production" })).provider.mode, "disabled");
  assert.equal((await host("local", { VERCEL: "1" })).provider.mode, "disabled");
  const sender = { NEWSLETTER_FROM: "news@example.test", NEWSLETTER_REPLY_TO: "desk@example.test" };
  assert.equal((await host("resend", sender)).provider.mode, "disabled");
  assert.equal((await host("resend", { NEWSLETTER_RESEND_API_KEY: "example" })).provider.mode, "disabled");
  const live = { ...sender, NEWSLETTER_RESEND_API_KEY: "example", CRON_SECRET: randomUUID(),
    NEWSLETTER_RESEND_WEBHOOK_SECRET: "whsec_" + Buffer.from(randomUUID()).toString("base64") };
  const shared = { ...live, NEWSLETTER_RESEND_API_KEY: " ", RESEND_API_KEY: " project " };
  assert.equal(newsletterResendKey(shared), "project");
  assert.equal(newsletterResendKey({ ...shared, NEWSLETTER_RESEND_API_KEY: " custom " }), "custom");
  assert.equal((await host("resend", shared)).provider.mode, "resend");
  assert.equal((await host("resend", { ...shared, RESEND_API_KEY: "" })).provider.mode, "disabled");
  assert.equal((await host("", shared)).provider.mode, "disabled");
  for (const invalid of [{CRON_SECRET:""},{NEWSLETTER_RESEND_WEBHOOK_SECRET:"bad"},{NEWSLETTER_FROM:"broken"},
    {NEWSLETTER_CONFIRMATION_FROM:"invalid"},{NEWSLETTER_REPLY_TO:"invalid"},{VERCEL:"1",VERCEL_ENV:"preview"}]) {
    assert.equal((await host("resend",{...live,...invalid})).provider.mode,"disabled");
  }
  assert.equal((await host("resend", { ...live, VERCEL:"1", VERCEL_ENV:"production" })).provider.mode, "resend");
});

test("local confirmation is bilingual and deduplicated by token", async (t) => {
  const name = "newsletter-confirm-" + randomUUID();
  const dir = join(tmpdir(), name);
  t.after(() => rm(dir, { recursive: true, force: true }));
  const sender = "Updates <news@updates.example.test>";
  const { provider, sendConfirmation } = await host("local", { NEWSLETTER_OUTBOX_NAME:name, NEWSLETTER_FROM:sender });
  const subscriberId = randomUUID();
  assert.equal(provider.mode, "local");
  for (const language of ["he", "en", "he"]) {
    await sendConfirmation({email:"person@example.test",language,token:language,subscriberId}, "https://example.test/confirm?token=" + language);
  }
  const files = await readdir(dir);
  assert.equal(files.length, 2);
  const messages = await Promise.all(files.map(async (file) => JSON.parse(await readFile(join(dir,file),"utf8"))));
  for (const language of ["he","en"]) {
    const mail = messages.find(m => m.html.includes('<html lang="' + language + '" dir="' + (language==="he" ? "rtl" : "ltr") + '"'));
    assert.equal(mail.to,"person@example.test");
    assert.equal(mail.from,sender);
    assert.deepEqual(mail.tags,[{name:"newsletter_confirmation",value:subscriberId}]);
    assert.ok(mail.text.includes("https://example.test/confirm?token=" + language));
  }
});

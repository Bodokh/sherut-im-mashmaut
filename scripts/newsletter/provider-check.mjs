// Only use read operations. Keep provider payloads and credentials out of diagnostics.
async function findItem(api, matches) {
  let after;
  for (;;) {
    const { data, error } = await api.list({ limit: 100, after });
    if (error || !data) throw new Error("Provider list unavailable");
    const item = data.data.find(matches);
    if (item || !data.has_more) return item;
    const next = data.data.at(-1)?.id;
    if (!next || next === after) throw new Error("Provider pagination unavailable");
    after = next;
  }
}

function senderDomain(sender) {
  return sender.trim().split("@").at(-1).replace(/>$/, "").toLowerCase();
}

export async function providerIssues(api, env, origin) {
  const issues = [];
  const opens = env.NEWSLETTER_TRACK_OPENS === "true";
  const clicks = env.NEWSLETTER_TRACK_CLICKS === "true";
  const sending = senderDomain(env.NEWSLETTER_FROM);
  const confirmation = senderDomain(env.NEWSLETTER_CONFIRMATION_FROM?.trim() || env.NEWSLETTER_FROM);
  for (const domain of new Set([sending, confirmation])) {
    const entry = await findItem(api.domains, row => row.name.toLowerCase() === domain);
    if (!entry) {
      issues.push("Sender domain is missing from Resend for " + domain);
      continue;
    }
    const { data, error } = await api.domains.get(entry.id);
    if (error || !data) throw new Error("Domain unavailable");
    const verified = ["SPF", "DKIM"].every(record => {
      const rows = data.records.filter(row => row.record === record);
      return rows.length && rows.every(row => row.status === "verified");
    });
    const active = ["verified", "partially_verified", "partially_failed"].includes(data.status);
    if (!active || data.capabilities.sending !== "enabled" || !verified) {
      issues.push("Check sender authentication for " + domain);
    }
    if (domain === sending && (opens || clicks) && data.records.some(row =>
      ["Tracking", "TrackingCAA"].includes(row.record) && row.status !== "verified")) {
      issues.push("Check tracking DNS for " + domain);
    }
    if (domain === sending && (data.open_tracking !== opens || data.click_tracking !== clicks)) {
      issues.push("Resend tracking differs from the newsletter reporting settings.");
    }
  }
  const endpoint = new URL("/api/newsletter/webhook", origin).href;
  const hook = await findItem(api.webhooks, row => row.endpoint === endpoint && row.status === "enabled");
  if (!hook) {
    issues.push("Enable the newsletter webhook at " + endpoint);
    return issues;
  }
  const { data, error } = await api.webhooks.get(hook.id);
  if (error || !data) throw new Error("Webhook unavailable");
  if (data.signing_secret !== env.NEWSLETTER_RESEND_WEBHOOK_SECRET) issues.push("Webhook signing secret mismatch.");
  const required = ["sent", "delivered", "delivery_delayed", "failed", "suppressed", "bounced", "complained"];
  if (opens) required.push("opened");
  if (clicks) required.push("clicked");
  for (const name of required) {
    if (!data.events?.includes("email." + name)) issues.push("Missing webhook event email." + name);
  }
  return issues;
}

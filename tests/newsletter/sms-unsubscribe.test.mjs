import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import "../mentoring/server/typescript-loader.mjs";

const fixture = "data:text/javascript," + encodeURIComponent(`
  export const calls = [];
  export const sms = {
    async unsubscribe(token) {
      calls.push(token);
      if (token.startsWith("err")) throw new Error("Unavailable " + token);
      return !token.startsWith("old");
    },
  };
`);
const hook = registerHooks({
  resolve(id, context, next) {
    if (id === "@/lib/newsletter/sms-services") return { shortCircuit: true, url: fixture };
    return next(id, context);
  },
});
const { calls } = await import(fixture);
const { GET, POST } = await import("../../app/(subscriptions)/sms/unsubscribe/[token]/route.ts");
const short = await import("../../app/(subscriptions)/s/[token]/route.ts");
hook.deregister();

const token = "a_B-".repeat(8);
const origin = "https://www.imashmaut.co.il";
const path = (key) => origin + "/sms/unsubscribe/" + key;
const route = (key) => ({ params: Promise.resolve({ token: key }) });
const submit = (key = token, body = "confirm=unsubscribe", headers = {}) => POST(new Request(path(key), {
  method: "POST", body, headers: { "Content-Type": "application/x-www-form-urlencoded", origin, ...headers },
}), route(key));

async function check(response, status, key = token, bilingual = true) {
  assert.equal(response.status, status);
  assert.match(response.headers.get("cache-control"), /private, no-store/);
  assert.match(response.headers.get("x-robots-tag"), /noindex/);
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.match(response.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  const html = await response.text();
  assert.ok(!html.includes(key));
  assert.doesNotMatch(html, /<script|https?:\/\//);
  assert.match(html, /lang="he" dir="rtl"/);
  if (bilingual) assert.match(html, /lang="en" dir="ltr"/);
  else assert.doesNotMatch(html, /lang="en"|Unsubscribe|Confirm SMS/);
  return html;
}

test("opening an SMS link, including a scanner GET, never changes preferences or embeds the token", async () => {
  const html = await check(await GET(new Request(path(token) + "?confirm=unsubscribe"), route(token)), 200);
  assert.match(html, /<form method="post">/);
  assert.match(html, /name="confirm" value="unsubscribe"/);
  const invalid = await check(await GET(new Request(path("short")), route("short")), 400, "short");
  assert.doesNotMatch(invalid, /<form/);
  assert.deepEqual(calls, []);
});

test("SMS suppression requires the exact same-origin confirmation and a valid token", async () => {
  for (const body of ["", "confirm=no", "confirm=unsubscribe&confirm=unsubscribe", "confirm=unsubscribe" + "a".repeat(30000)]) {
    await check(await submit(token, body), 400);
  }
  await check(await submit("x".repeat(33)), 400);
  await check(await submit(token, undefined, { origin: "https://other.test" }), 403);
  await check(await submit(token, undefined, { "Sec-Fetch-Site": "cross-site" }), 403);
  const webview = await check(await submit(token, undefined, { origin: "null" }), 403);
  assert.match(webview, /Open the link in your browser/);
  assert.match(webview, /יש לפתוח את הקישור בדפדפן/);
  assert.doesNotMatch(webview, /<form|Invalid link/);
  await check(await submit(token, undefined, { "Content-Type": "text/plain" }), 400);
  assert.deepEqual(calls, []);
});

test("confirming, including a repeated POST with no-referrer, yields a bilingual SMS-only confirmation", async () => {
  for (const response of [await submit(), await submit(token, undefined, { origin: "null", "sec-fetch-site": "same-origin" })]) {
    const html = await check(response, 200);
    assert.match(html, /ההסרה הושלמה/);
    assert.match(html, /Your email preferences are unchanged/);
    assert.doesNotMatch(html, /<form/);
  }
  assert.deepEqual(calls, [token, token]);
});

test("invalid links and temporary failures reveal no account details and do not report success", async () => {
  const expired = "old" + token.slice(3);
  const error = "err" + token.slice(3);
  assert.doesNotMatch(await check(await submit(expired), 410, expired), /<form|Unsubscribed/);
  const retry = await check(await submit(error), 503, error);
  assert.match(retry, /<form method="post">/);
  assert.doesNotMatch(retry, /Unsubscribed/);
});

test("short SMS links show Hebrew only and require an explicit same-origin confirmation", async () => {
  const key = "a_B-".repeat(5) + "AQ";
  const link = origin + "/s/" + key;
  const post = (source, body = "confirm=unsubscribe") => short.POST(new Request(link, {
    method: "POST", body, headers: { "Content-Type": "application/x-www-form-urlencoded", origin: source },
  }), route(key));
  const before = calls.length;
  const html = await check(await short.GET(new Request(link), route(key)), 200, key, false);
  assert.match(html, /<form method="post">/);
  assert.match(html, />אישור הסרה<\/button>/);
  for (const invalid of [token, key.slice(1), key + "x", key.slice(1) + "!"]) {
    await check(await short.GET(new Request(origin + "/s/" + invalid), route(invalid)), 400, invalid, false);
  }
  await check(await submit(key), 400, key);
  await check(await post("https://other.test"), 403, key, false);
  await check(await post(origin, "confirm=no"), 400, key, false);
  assert.equal(calls.length, before);
  const success = await check(await post(origin), 200, key, false);
  assert.match(success, /ההסרה הושלמה/);
  assert.doesNotMatch(success, /<form/);
  assert.deepEqual(calls.slice(before), [key]);
});

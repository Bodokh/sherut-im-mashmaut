import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import "../mentoring/server/typescript-loader.mjs";

const fixture = "data:text/javascript," + encodeURIComponent(`
  export const calls = [];
  export const sms = {
    async resolveLink(token, record) {
      calls.push({ token, record });
      if (token.startsWith("err")) throw new Error(token);
      return token.startsWith("old") ? null : "https://www.imashmaut.co.il/gallery";
    }
  };
`);
const hook = registerHooks({
  resolve(id, context, next) {
    if (id === "@/lib/newsletter/sms-services") return { shortCircuit: true, url: fixture };
    return next(id, context);
  },
});
const { calls } = await import(fixture);
const { GET, HEAD } = await import("../../app/(subscriptions)/l/[token]/route.ts");
hook.deregister();

const key = "a_".repeat(11);
function visit(token, method = "GET", headers) {
  const url = "https://www.imashmaut.co.il/l/" + token + "?url=https://elsewhere.example";
  return (method === "GET" ? GET : HEAD)(new Request(url, { method, headers }), { params: Promise.resolve({ token }) });
}

test("SMS links resolve only the approved URL and suppress HEAD and prefetch clicks", async () => {
  for (const response of [await visit(key), await visit(key,"HEAD"), await visit(key,"GET",{"sec-purpose":"prefetch"})]) {
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "https://www.imashmaut.co.il/gallery");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.match(response.headers.get("cache-control"), /private, no-store/);
    assert.match(response.headers.get("x-robots-tag"), /noindex/);
    assert.equal(await response.text(), "");
  }
  assert.deepEqual(calls.map(item => item.record), [true,false,false]);
  assert.equal((await visit("invalid")).status, 404);
  assert.equal(calls.length, 3);
  assert.equal((await visit("old" + key.slice(3))).status, 404);
  const error = await visit("err" + key.slice(3));
  assert.equal(error.status, 503);
  assert.equal(await error.text(), "");
  assert.equal(error.headers.get("location"), null);
});

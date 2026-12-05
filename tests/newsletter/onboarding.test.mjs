import assert from "node:assert/strict";
import test from "node:test";
import { onboarding } from "../../lib/staff-mcp/onboarding.ts";

const issuer = "https://clerk.example.org";
const metadata = { issuer, code_challenge_methods_supported: ["S256"] };
const check = data => onboarding(issuer, async (url, options) => {
  assert.equal(url, issuer + "/.well-known/oauth-authorization-server");
  assert.equal(options.redirect, "error");
  assert.equal(options.headers, undefined);
  return Response.json({ ...metadata, ...data });
});

test("Staff reports published registration methods without registering clients itself", async () => {
  assert.equal(await check({}), "disabled");
  const dcr = { registration_endpoint: issuer + "/oauth/register" };
  const cimd = { client_id_metadata_document_supported: true };
  assert.equal(await check(dcr), "dcr");
  assert.equal(await check(cimd), "cimd");
  assert.equal(await check({ ...dcr, ...cimd }), "both");
});

test("untrusted or unavailable discovery does not claim automatic onboarding", async () => {
  for (const fields of [{issuer:"https://elsewhere.test"}, {code_challenge_methods_supported:["plain"]},
    {registration_endpoint:"http://insecure.test"}, {registration_endpoint:"bad url"}]) {
    assert.equal(await check(fields), "unknown");
  }
  assert.equal(await onboarding(issuer, async () => new Response(null, {status:503})), "unknown");
  assert.equal(await onboarding(issuer, async () => {throw new Error("timeout")}), "unknown");
});

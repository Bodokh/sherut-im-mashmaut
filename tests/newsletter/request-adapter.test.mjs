import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hook = registerHooks({
  resolve(name, context, next) {
    if (name === "react") return { shortCircuit: true, url: "data:text/javascript,export const useCallback = fn => fn" };
    return next(name, context);
  },
});
const { useNewsletterRequest } = await import("../../components/newsletter/useNewsletterRequest.ts");
hook.deregister();

test("the Staff adapter preserves HTTP failure status and never repeats mutations", async t => {
  const request = useNewsletterRequest("test-account", "en");
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("Bad gateway", { status: 502 }));
  await assert.rejects(request("contacts.page", {}), { status: 502 });
  assert.equal(fetch.mock.callCount(), 1);
  fetch.mock.mockImplementation(async () => Response.json({ error: "Service unavailable" }, { status: 503 }));
  await assert.rejects(request("contacts.save", {}), { status: 503, message: "Service unavailable" });
  assert.equal(fetch.mock.callCount(), 2);
  fetch.mock.mockImplementation(async () => { throw new TypeError("Failed to fetch"); });
  await assert.rejects(request("campaign.approve", {}), TypeError);
  assert.equal(fetch.mock.callCount(), 3);
});

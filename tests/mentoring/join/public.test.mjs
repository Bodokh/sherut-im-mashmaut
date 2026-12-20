import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "../../../app/api/mentoring/join/route.ts";
import { joinSubmissionSchema } from "../../../lib/mentoring/features/join/validation.ts";

const form = { displayName: "  חנה כהן  ", phone: "050-123-4567" };

test("public mentoring signup accepts only basic fields and normalizes the same phone numbers as staff cards", () => {
  for (const phone of [form.phone, "+972 50 123 4567", "972501234567"]) {
    assert.deepEqual(joinSubmissionSchema.parse({ ...form, phone }), { displayName: "חנה כהן", phone: "+972501234567" });
  }
  const details = { serviceType: "military", serviceStage: "before", servicePlace: "ירושלים", serviceRole: "הדרכה" };
  assert.equal(joinSubmissionSchema.parse({ ...form, phone: "03-555-5555" }).phone, "+97235555555");
  assert.equal(joinSubmissionSchema.parse({ ...form, phone: "+1 415 555 2671" }).phone, "+14155552671");
  assert.deepEqual(joinSubmissionSchema.parse({ ...form, ...details, servicePlace: " ירושלים " }), {
    displayName: "חנה כהן", phone: "+972501234567", ...details,
  });
  for (const changes of [
    { displayName: "" }, { displayName: "א" }, { displayName: "a".repeat(161) }, { displayName: "\u200b\u200b" },
    { phone: "" }, { phone: null }, { phone: "123" }, { phone: "0501234567 ext. 1" },
    { serviceType: "other" }, { serviceStage: "unknown" }, { servicePlace: "a".repeat(241) }, { serviceRole: "א\0ב" },
    { displayName: "א\u2028ב" }, { serviceRole: "א\u2029ב" }, { displayName: "𐐀" },
    { role: "ceo" }, { organizationId: "other" }, { profileNotes: "not public" }, { status: "approved" },
  ]) assert.equal(joinSubmissionSchema.safeParse({ ...form, ...changes }).success, false);
});

test("join endpoint rejects unauthorized origins, invalid or oversized bodies before persistence, without echoing personal data", async () => {
  const origin = "https://example.org";
  for (const [headers, body, status] of [
    [{ origin: "" }, form, 403],
    [{ origin: "https://other.example" }, form, 403],
    [{ "sec-fetch-site": "cross-site" }, form, 403],
    [{ "content-type": "text/plain" }, form, 400],
    [{}, '"'.repeat(4097), 400],
    [{}, "{", 400],
    [{}, { ...form, approved: true }, 400],
  ]) {
    const response = await POST(new Request(origin + "/api/mentoring/join", {
      method: "POST", headers: { origin, "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }));
    assert.equal(response.status, status);
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.deepEqual(await response.json(), { ok: false });
  }
});

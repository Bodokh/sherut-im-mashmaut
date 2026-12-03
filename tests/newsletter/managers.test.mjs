import assert from "node:assert/strict";
import test from "node:test";
import "../mentoring/server/typescript-loader.mjs";
const { verifiedManagerId } = await import("../../lib/newsletter/managers.ts");

test("newsletter grants require a single exact, active, verified primary email match", () => {
  const primaryEmailAddress = { emailAddress: "Name@example.org", verification: { status: "verified" } };
  const user = { id: "user_abc", primaryEmailAddress };
  const email = "name@example.org";
  assert.equal(verifiedManagerId([user], email), user.id);
  assert.equal(verifiedManagerId([user], "ame@example.org"), null);
  assert.equal(verifiedManagerId([user, user], email), null);
  for (const override of [
    { banned: true }, { deprovisioned: true }, { locked: true }, { primaryEmailAddress: null },
    { primaryEmailAddress: { ...primaryEmailAddress, verification: { status: "unverified" } } },
  ]) {
    assert.equal(verifiedManagerId([{ ...user, ...override }], email), null);
  }
});

const { managerPage } = await import("../../lib/newsletter/manager-directory.ts");

test("the CEO can search all grants before paging, including unavailable profiles", () => {
  const rows = Array.from({ length: 26 }, (_, i) => ({
    id: "user_" + i, label: "Name " + i + " · test" + i + "@example.org",
    grantedAt: new Date(2026, 1, i + 1).toISOString(), status: i % 2 ? "staff" : "newsletter",
  }));
  rows.push({ id:"removed", label:"removed", grantedAt: rows[0].grantedAt, status:"unknown" });
  const page = (q, filter, order, position = 1, size = 10) => managerPage(rows, "en", q, filter, order, position, size);
  assert.equal(page(" Name   TEST23@ ", "all", "oldest").rows[0].id, "user_23");
  assert.equal(page("user_25", "newsletter", "oldest").count, 0);
  assert.equal(page("removed", "unknown", "name").count, 1);
  assert.equal(page("", "all", "newest").rows[0].id, "user_25");
  assert.equal(page("", "staff", "oldest").rows[0].id, "user_1");
  assert.equal(page("", "staff", "nameDescending").rows[0].id, "user_25");
  assert.equal(page("", "all", "name", 99, 25).current, 2);
  assert.equal(page("", "all", "name", 2, 25).rows.length, 2);
  assert.equal(new Set([1,2,3].flatMap(n => page("", "all", "name", n).rows.map(row => row.id))).size, rows.length);
  assert.equal(rows[0].id, "user_0");
});

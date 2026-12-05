import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("Staff mirrors the installed Studio migrations without altering the package SQL", () => {
  const migrations = [
    "011_contact_fields", "012_limits", "013_sms_links", "014_email_library", "015_projects",
    "016_flows", "017_forms", "019_campaign_proposals", "020_subject_tests",
    "021_workflow_reviews", "022_flow_sms", "023_experiments", "024_contact_engagement",
  ];
  for (const name of migrations) {
    const version = Number(name.slice(0, 3));
    // Staff skips package migration 018 and uses 038 for the communications grant.
    // Staff 041 indexes early Micropay receipts independently of Studio.
    const offset = version < 19 ? 19 : version <= 20 ? 20 : 21;
    const host = String(version + offset).padStart(3, "0") + "_newsletter_" + name.slice(4);
    const installed = new URL(import.meta.resolve("@local/newsletter-studio/migrations/" + name + ".sql"));
    const mirrored = new URL("../../db/mentoring/" + host + ".sql", import.meta.url);
    assert.deepEqual(readFileSync(mirrored), readFileSync(installed), host);
  }
});

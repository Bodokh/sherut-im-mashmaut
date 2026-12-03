import assert from "node:assert/strict";
import test from "node:test";
import { draftPageHref, readDraftQuery } from "../../lib/newsletter/draft-query.ts";

test("draft links preserve literal search, sort, eligibility and language on either mount", () => {
  const query = readDraftQuery({q:"  קיץ + 50% & fall  ",sort:"subject-desc",language:"en",availableOnly:"1",pageSize:"50"});
  for (const mount of ["/staff/newsletter","/newsletter"]) {
    const url = new URL(draftPageHref(mount,query,3),"https://example.org");
    assert.equal(url.pathname,mount);
    assert.equal(url.hash,"#drafts-heading");
    assert.deepEqual(readDraftQuery(Object.fromEntries(url.searchParams)), {...query,page:3,q:"קיץ + 50% & fall"});
  }
});

test("invalid and repeated draft parameters use safe defaults", () => {
  const defaults = readDraftQuery({});
  assert.deepEqual(readDraftQuery({q:["x"],sort:"date",language:"fr",page:"-3",pageSize:"500",availableOnly:"false"}),defaults);
  assert.deepEqual(readDraftQuery({q:"x\0",page:"9999999999",pageSize:["10","25"]}),defaults);
  assert.equal(draftPageHref("/newsletter",defaults,1),"/newsletter#drafts-heading");
});

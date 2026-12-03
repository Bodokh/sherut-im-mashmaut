import assert from "node:assert/strict";
import test from "node:test";
import { filterParticipants, stageCounts, stageLabels } from "./service-stage-state.ts";

function card(id, fields = {}) {
  return { participant: { id, displayName: id, lifecycle: "active", serviceType: "national", ...fields } };
}

const cards = [
  card("legacy"),
  card("unset", { serviceStage: null, lifecycle: "closed" }),
  card("before", { serviceStage: "before", serviceType: "military", servicePlace: "חיפה" }),
  card("during", { serviceStage: "during", phone: "0500000000" }),
  card("after", { serviceStage: "after", lifecycle: "paused" }),
  card("deleted", { serviceStage: "before", deletedAt: "2026-01-01" }),
  { ...card("removed", { serviceStage: "after" }), deletedAt: "2026-01-02" },
];
const search = (options) => filterParticipants(cards, {
  query: "", stage: "all", lifecycle: "all", service: "all", ...options,
}).map(({ participant }) => participant.id);

test("stage totals include older unclassified records and exclude deleted cards", () => {
  assert.deepEqual(stageCounts(cards), { before: 1, during: 1, after: 1, unknown: 2 });
  assert.deepEqual(stageCounts(cards.filter(({ participant }) => participant.lifecycle === "active")),
    { before: 1, during: 1, after: 0, unknown: 1 });
  assert.deepEqual(stageCounts([]), { before: 0, during: 0, after: 0, unknown: 0 });
});

test("stage filters combine with service type and mentoring lifecycle", () => {
  assert.deepEqual(search({ stage: "unknown" }), ["legacy", "unset"]);
  assert.deepEqual(search({ stage: "unknown", lifecycle: "active" }), ["legacy"]);
  assert.deepEqual(search({ stage: "before", service: "military" }), ["before"]);
  assert.deepEqual(search({ stage: "before", service: "national" }), []);
  assert.deepEqual(search({ stage: "after", lifecycle: "paused" }), ["after"]);
  assert.deepEqual(search({}), ["legacy", "unset", "before", "during", "after"]);
});

test("directory search finds Hebrew stage labels, place, phone and names", () => {
  assert.equal(stageLabels.during, "תוך כדי שירות");
  assert.deepEqual(search({ query: "  תוך כדי שירות  " }), ["during"]);
  assert.deepEqual(search({ query: "לפני שירות" }), ["before"]);
  assert.deepEqual(search({ query: "אחרי שירות" }), ["after"]);
  assert.deepEqual(search({ query: "חיפה" }), ["before"]);
  assert.deepEqual(search({ query: "050" }), ["during"]);
  assert.deepEqual(search({ query: "LEGACY" }), ["legacy"]);
});

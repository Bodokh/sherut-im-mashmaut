import assert from "node:assert/strict";
import test from "node:test";
import { assignmentScope, canCreateParticipant, canEditParticipant, changedParticipantFields, createdParticipantFields, fieldIsProtected, initialAssignmentCoordinator, initialAssignmentMentor, mentorsForCoordinator, participantFormFields, participantInputError } from "./participant-form-state.ts";
import { reconcileStoredDraft } from "./draft-state.ts";
import { parseCommand } from "../../lib/mentoring/validation.ts";

const actor = { id: "coordinator", role: "coordinator", organizationId: "org", active: true };
const participant = { id: "participant", organizationId: "org", version: 4, displayName: "רות", phone: "0501234567", serviceType: "national", servicePlace: "חיפה", serviceRole: null, profileNotes: "ליווי אישי", createdBy: actor.id };
const values = { displayName: "רות", phone: "0501234567", serviceType: "national", servicePlace: "ירושלים", serviceRole: "", profileNotes: "ליווי אישי", baseVersion: 4 };
const protection = { organizationId: "org", resourceId: "participant", active: true, fieldPaths: ["phone"], protectedByStaffId: "ceo", protectedRevision: 4 };
const view = { participant, assignment: null, protections: [] };
const staff = [
  actor,
  { id: "own-mentor", organizationId: "org", role: "mentor", active: true, coordinatorId: actor.id },
  { id: "other-mentor", organizationId: "org", role: "mentor", active: true, coordinatorId: "other-coordinator" },
  { id: "inactive-mentor", organizationId: "org", role: "mentor", active: false, coordinatorId: actor.id },
  { id: "foreign-mentor", organizationId: "other-org", role: "mentor", active: true, coordinatorId: actor.id },
];

const emptyCreateValues = { displayName: "", phone: "", serviceType: "unknown", servicePlace: "", serviceRole: "", profileNotes: "", baseVersion: null };

test("a CEO name-only create remains editable by an authorized mentor until explicitly protected", () => {
  const fields = createdParticipantFields({ ...emptyCreateValues, displayName: " רות " });
  assert.deepEqual(fields, { displayName: "רות" });
  const mentor = { ...actor, id: "mentor", role: "mentor" };
  const created = { ...participant, displayName: "רות", phone: null, serviceType: null, servicePlace: null, serviceRole: null, profileNotes: null, createdBy: "ceo" };
  assert.equal(canEditParticipant(mentor, { ...view, participant: created, allowedActions: ["view", "edit"] }), true);
  assert.equal(fieldIsProtected(mentor, participant.id, [], "displayName"), false);
  assert.deepEqual(changedParticipantFields({ ...emptyCreateValues, displayName: "שם חלופי", phone: "0501112222" }, created, mentor, []), { displayName: "שם חלופי", phone: "+972501112222" });
});

test("all active staff roles can create participants while pending or inactive actors cannot", () => {
  for (const role of ["mentor", "coordinator", "ceo"]) {
    assert.equal(canCreateParticipant({ ...actor, role }), true);
    assert.equal(canCreateParticipant({ ...actor, role, active: false }), false);
    assert.equal(canCreateParticipant({ ...actor, role, localPending: true }), false);
  }
});

test("create preserves every supplied input after normalization", () => {
  assert.deepEqual(createdParticipantFields({ displayName: " רות ", phone: " 0501112222 ", serviceType: "military", servicePlace: " חיפה ", serviceRole: " תפקיד בשירות ", profileNotes: " פרטים לליווי ", baseVersion: null }), {
    displayName: "רות", phone: "+972501112222", serviceType: "military", servicePlace: "חיפה", serviceRole: "תפקיד בשירות", profileNotes: "פרטים לליווי",
  });
});

test("an entirely blank create omits every field including an empty name", () => {
  assert.deepEqual(createdParticipantFields({ ...emptyCreateValues, displayName: "  ", phone: "  ", servicePlace: "  ", serviceRole: "  ", profileNotes: "  " }), {});
});

test("updating populated optional inputs to blank still sends explicit null clears", () => {
  assert.deepEqual(changedParticipantFields({ ...emptyCreateValues, displayName: participant.displayName, baseVersion: participant.version }, { ...participant, serviceRole: "תפקיד קיים" }, actor, []), {
    phone: null, serviceType: null, servicePlace: null, serviceRole: null, profileNotes: null,
  });
});

for (const acceptance of ["queued", "accepted"]) {
  test(`a legacy prepared create replays its full null payload and original identity when ${acceptance}`, async () => {
    const draftValues = { ...emptyCreateValues, displayName: "רות" };
    const payload = { type: "create_participant", fields: participantFormFields(draftValues) };
    const operationId = "0bb726ac-2921-4794-a8b1-9c52cb3f8437";
    const stored = { kind: "mentoring-form-draft-v1", value: draftValues, intent: { operationId, signature: JSON.stringify(payload) } };
    const restored = await reconcileStoredDraft(stored, emptyCreateValues, async (command) => {
      assert.deepEqual(command, { ...payload, operationId });
      assert.equal(command.fields.phone, null);
      assert.equal(Object.keys(command.fields).length, 6);
      return { ok: true, operationId, acceptance, replayed: true, participantId: operationId };
    });
    assert.equal(restored.recovered.acceptance, acceptance);
    assert.equal(restored.intent.operationId, operationId);
    assert.equal(restored.intent.signature, stored.intent.signature);
    assert.deepEqual(restored.value, draftValues);
  });
}

test("profile save includes only normalized changes, omitting unchanged protected keys", () => {
  assert.deepEqual(changedParticipantFields(values, participant, actor, [protection]), { servicePlace: "ירושלים" });
  assert.deepEqual(changedParticipantFields({ ...values, servicePlace: " חיפה ", phone: " 0501234567 " }, participant, actor, [protection]), {});
});

test("a newly protected field stays out of a saved draft's payload without blocking other changes", () => {
  assert.deepEqual(changedParticipantFields({ ...values, phone: "0522222222" }, participant, actor, [protection]), { servicePlace: "ירושלים" });
  assert.equal(fieldIsProtected(actor, participant.id, [protection], "phone"), true);
  assert.equal(fieldIsProtected(actor, participant.id, [protection], "profileNotes"), false);
});

test("assignment and lifecycle protection do not lock unrelated profile fields", () => {
  for (const fieldPaths of [["assignment"], ["lifecycle"]]) {
    const scoped = [{ ...protection, fieldPaths }];
    assert.equal(fieldIsProtected(actor, participant.id, scoped, "profileNotes"), false);
    assert.deepEqual(changedParticipantFields(values, participant, actor, scoped), { servicePlace: "ירושלים" });
  }
});

for (const fieldPaths of [null, []]) {
  test(`whole-record protection (${JSON.stringify(fieldPaths)}) blocks all non-CEO profile fields`, () => {
    const protections = [{ ...protection, fieldPaths }];
    assert.deepEqual(changedParticipantFields(values, participant, actor, protections), {});
    assert.deepEqual(changedParticipantFields(values, participant, { ...actor, role: "ceo" }, protections), { servicePlace: "ירושלים" });
  });
}

test("inactive, unrelated, and foreign protection rows never disable a field", () => {
  assert.equal(fieldIsProtected(actor, participant.id, [{ ...protection, active: false }, { ...protection, resourceId: "another" }, { ...protection, organizationId: "foreign" }], "phone"), false);
});

test("coordinator initial assignments offer only active mentors in their own team and organization", () => {
  const scope = assignmentScope(actor, view, staff);
  assert.equal(scope.canAssign, true);
  assert.deepEqual(scope.mentors.map((member) => member.id), ["own-mentor"]);
  assert.deepEqual(scope.coordinators.map((member) => member.id), [actor.id]);
});

test("replacement of an existing primary mentor is CEO-only", () => {
  const assigned = { ...view, assignment: { mentorId: "own-mentor", coordinatorId: actor.id } };
  assert.equal(assignmentScope(actor, assigned, staff).canAssign, false);
  assert.equal(assignmentScope({ ...actor, role: "ceo" }, assigned, staff).canAssign, true);
});

test("a view-only grant on an unassigned card does not offer coordinator assignment", () => {
  const grant = { staffId: actor.id, organizationId: "org", participantId: participant.id, actions: ["view"], active: true, expiresAt: "2026-11-01T00:00:00Z" };
  assert.equal(assignmentScope(actor, { ...view, allowedActions: ["view"], accessGrants: [grant] }, staff).canAssign, false);
  assert.equal(assignmentScope(actor, { ...view, allowedActions: ["view"], accessGrants: [{ ...grant, actions: ["view", "edit"] }] }, staff).canAssign, false, "a projected grant must not override server-computed actions");
});

test("server actions deny editing even when a projected assignment points to the actor", () => {
  const pending = { ...view, allowedActions: ["view"], acceptedAssignment: null, assignment: { organizationId: "org", participantId: participant.id, mentorId: "mentor", coordinatorId: actor.id } };
  assert.equal(canEditParticipant(actor, pending), false);
  assert.equal(canEditParticipant({ ...actor, id: "mentor", role: "mentor" }, pending), false);
  assert.equal(assignmentScope(actor, pending, staff).canAssign, false);
});

test("legacy fallback uses only accepted assignments and explicit unassigned ownership", () => {
  const mentor = { ...actor, id: "mentor", role: "mentor" };
  const assignment = { organizationId: "org", participantId: participant.id, mentorId: mentor.id, coordinatorId: actor.id };
  const unowned = { ...view, participant: { ...participant, createdBy: "someone-else" }, assignment };
  assert.equal(canEditParticipant(mentor, unowned), false, "a projected assignment alone cannot authorize editing");
  assert.equal(canEditParticipant(actor, { ...unowned, assignment: null }), false, "unassigned visibility is not ownership");
  assert.equal(canEditParticipant(mentor, { ...unowned, acceptedAssignment: assignment }), true);
  assert.equal(canEditParticipant(actor, view), true, "explicit coordinator ownership authorizes an unassigned card");
});

test("pending staff can be chosen as queued dependencies without granting actor authority", () => {
  const pendingMentor = { id: "pending-mentor", organizationId: "org", role: "mentor", active: false, localPending: true, coordinatorId: actor.id };
  const scope = assignmentScope(actor, { ...view, allowedActions: ["view", "edit"] }, [...staff, pendingMentor]);
  assert.equal(scope.canAssign, true);
  assert.equal(scope.mentors.some((member) => member.id === pendingMentor.id), true);
  assert.equal(assignmentScope({ ...actor, localPending: true }, { ...view, allowedActions: ["edit"] }, staff).canAssign, false);
});

test("assignment protection, deleted cards, inactive actors, and cross-organization cards deny assignment", () => {
  assert.equal(assignmentScope(actor, { ...view, protections: [{ ...protection, fieldPaths: ["assignment"] }] }, staff).canAssign, false);
  assert.equal(assignmentScope(actor, { ...view, participant: { ...participant, deletedAt: "2026-10-26T12:00:00Z" } }, staff).canAssign, false);
  assert.equal(assignmentScope({ ...actor, active: false }, view, staff).canAssign, false);
  assert.equal(assignmentScope(actor, { ...view, participant: { ...participant, organizationId: "foreign" } }, staff).canAssign, false);
  assert.equal(assignmentScope(actor, { ...view, protections: [protection] }, staff).canAssign, true, "a protected phone does not block assignment");
});

test("assignment recovery replays the prepared operation and original base version after a lost response", async () => {
  const payload = { type: "assign_participant", participantId: participant.id, expectedVersion: 4, mentorId: "own-mentor", coordinatorId: actor.id };
  const operationId = "405b1dce-8f7f-443c-b3fd-2fab67be2aa3";
  const stored = { kind: "mentoring-form-draft-v1", value: { mentorId: payload.mentorId, coordinatorId: payload.coordinatorId, baseVersion: 4 }, intent: { operationId, signature: JSON.stringify(payload) } };
  const restored = await reconcileStoredDraft(stored, { baseVersion: 5 }, async (command) => {
    assert.deepEqual(command, { ...payload, operationId });
    return { ok: true, operationId, acceptance: "queued", replayed: true, participantId: participant.id };
  });
  assert.equal(restored.value.baseVersion, 4);
  assert.equal(restored.recovered.acceptance, "queued");
  assert.equal(restored.intent.operationId, operationId);
});

test("closing and reopening an incomplete assignment restores choices without submitting them", async () => {
  const incomplete = { mentorId: "", coordinatorId: actor.id, baseVersion: 4 };
  const restored = await reconcileStoredDraft(incomplete, { baseVersion: 5 }, async () => assert.fail("autosaved choices are not a submitted assignment"));
  assert.deepEqual(restored.value, incomplete);
  assert.equal(restored.recovered, null);
});


test("equivalent local and international phone values do not create edits", () => {
  assert.deepEqual(changedParticipantFields({ ...values, servicePlace: "חיפה", phone: "+972501234567" }, participant, actor, []), {});
});
test("invalid phone stays in the payload and is rejected; a blank explicitly clears", () => {
  const invalid = { ...emptyCreateValues, phone: "123" };
  assert.equal(participantInputError(invalid)?.field, "phone");
  assert.equal(createdParticipantFields(invalid).phone, "123");
  assert.equal(participantInputError({ ...invalid, phone: " " }), null);
  assert.equal(participantInputError({ ...emptyCreateValues, serviceType: "outdated" })?.field, "serviceType");
  assert.equal(participantInputError(invalid, (field) => field === "phone"), null);
});

test("restored oversized draft values are checked even when inputs have maxLength", () => {
  assert.equal(participantInputError({ ...emptyCreateValues, profileNotes: "א".repeat(8001) })?.field, "profileNotes");
  assert.equal(participantInputError({ ...emptyCreateValues, displayName: "א".repeat(161) })?.field, "displayName");
});


test("an unchanged invalid legacy phone does not block an unrelated profile edit", () => {
  const legacy = { ...participant, phone: "legacy-invalid" };
  const edited = { ...values, phone: legacy.phone };
  const changes = changedParticipantFields(edited, legacy, actor, []);
  assert.deepEqual(changes, { servicePlace: "ירושלים" });
  assert.equal(participantInputError(edited, (field) => field === "phone" && !("phone" in changes)), null);
  const corrected = { ...edited, phone: "123" };
  const correctedChanges = changedParticipantFields(corrected, legacy, actor, []);
  assert.equal(participantInputError(corrected, (field) => field === "phone" && !("phone" in correctedChanges))?.field, "phone");
});

test("restored profile drafts enforce every text limit at the actual boundary", () => {
  for (const [field, maximum] of [["displayName", 160], ["servicePlace", 240], ["serviceRole", 240], ["profileNotes", 8000]]) {
    assert.equal(participantInputError({ ...emptyCreateValues, [field]: "א".repeat(maximum) }), null, field);
    assert.equal(participantInputError({ ...emptyCreateValues, [field]: "א".repeat(maximum + 1) })?.field, field);
    assert.equal(participantInputError({ ...emptyCreateValues, [field]: "א".repeat(maximum + 1) }, (locked) => locked === field), null);
  }
});

test("a restored unknown service value is rejected even when phone and other fields are valid", () => {
  for (const serviceType of ["", "legacy", "invalid"]) {
    assert.equal(participantInputError({ ...emptyCreateValues, serviceType })?.field, "serviceType");
  }
  for (const serviceType of ["unknown", "national", "military"]) {
    assert.equal(participantInputError({ ...emptyCreateValues, serviceType }), null);
  }
});


test("the all-blank participant create payload satisfies the shared command policy", () => {
  const result = parseCommand({ type: "create_participant", operationId: "0bb726ac-2921-4794-a8b1-9c52cb3f8437", fields: createdParticipantFields(emptyCreateValues) });
  assert.equal(result.ok, true);
});

test("Task 2: the mentor list follows the selected coordinator for a CEO reassignment", () => {
  const ceo = { id: "ceo", role: "ceo", organizationId: "org", active: true };
  const teams = [
    ceo,
    { id: "coordinator-a", organizationId: "org", role: "coordinator", active: true, coordinatorId: null },
    { id: "coordinator-b", organizationId: "org", role: "coordinator", active: true, coordinatorId: null },
    { id: "mentor-a1", organizationId: "org", role: "mentor", active: true, coordinatorId: "coordinator-a" },
    { id: "mentor-a2", organizationId: "org", role: "mentor", active: true, coordinatorId: "coordinator-a" },
    { id: "mentor-b1", organizationId: "org", role: "mentor", active: true, coordinatorId: "coordinator-b" },
    { id: "mentor-free", organizationId: "org", role: "mentor", active: true, coordinatorId: null },
    { id: "mentor-inactive", organizationId: "org", role: "mentor", active: false, coordinatorId: "coordinator-a" },
  ];
  const scope = assignmentScope(ceo, { ...view, allowedActions: ["view", "edit"] }, teams);
  const ids = (list) => list.map((member) => member.id);
  assert.deepEqual(ids(mentorsForCoordinator(scope.mentors, "coordinator-a")), ["mentor-a1", "mentor-a2"]);
  assert.deepEqual(ids(mentorsForCoordinator(scope.mentors, "coordinator-b")), ["mentor-b1"]);
  assert.deepEqual(ids(mentorsForCoordinator(scope.mentors, "none")), ["mentor-free"]);
  assert.deepEqual(ids(mentorsForCoordinator(scope.mentors, "unknown-coordinator")), []);
});

test("Task 2: the initial team of an assignment edit falls back to the mentor's own team", () => {
  const roster = [{ id: "mentor-a1", coordinatorId: "coordinator-a" }, { id: "mentor-free", coordinatorId: null }];
  const ceo = { id: "ceo", role: "ceo" };
  assert.equal(initialAssignmentCoordinator(ceo, { assignment: null }, roster), "none");
  assert.equal(initialAssignmentCoordinator(ceo, { assignment: { mentorId: "mentor-a1", coordinatorId: "coordinator-b" } }, roster), "coordinator-b");
  assert.equal(initialAssignmentCoordinator(ceo, { assignment: { mentorId: "mentor-a1", coordinatorId: null } }, roster), "coordinator-a");
  assert.equal(initialAssignmentCoordinator(ceo, { assignment: { mentorId: "mentor-free", coordinatorId: null } }, roster), "none");
  assert.equal(initialAssignmentCoordinator({ id: "coordinator-a", role: "coordinator" }, { assignment: null }, roster), "coordinator-a");
});

test("service stage is a single optional choice independent of service type", () => {
  for (const serviceStage of ["before", "during", "after"]) {
    const input = { ...emptyCreateValues, serviceStage };
    assert.equal(participantInputError(input), null);
    assert.deepEqual(createdParticipantFields(input), { serviceStage });
    assert.deepEqual(createdParticipantFields({ ...input, serviceType: "military" }), { serviceType: "military", serviceStage });
  }
  assert.deepEqual(createdParticipantFields({ ...emptyCreateValues, serviceStage: "unknown" }), {});
  for (const serviceStage of ["invalid", "", "constructor", "before,during"]) {
    assert.equal(participantInputError({ ...values, serviceStage })?.field, "serviceStage");
  }
});

test("stage edits support clearing, stage-specific CEO protection and legacy participants", () => {
  const current = { ...participant, serviceStage: "during" };
  const input = { ...values, servicePlace: participant.servicePlace, serviceStage: "after" };
  const locks = [{ ...protection, fieldPaths: ["serviceStage"] }];
  assert.deepEqual(changedParticipantFields(input, current, actor, locks), {});
  assert.deepEqual(changedParticipantFields(input, current, { ...actor, role: "ceo" }, locks), { serviceStage: "after" });
  assert.deepEqual(changedParticipantFields({ ...input, serviceStage: "unknown" }, current, actor, []), { serviceStage: null });
  assert.deepEqual(changedParticipantFields({ ...input, serviceStage: "unknown" }, participant, actor, []), {});
  assert.deepEqual(changedParticipantFields(values, current, actor, []), { servicePlace: "ירושלים" });
});

test("a pre-stage draft inherits the current service stage and preserves the original intent", async () => {
  const initial = { ...values, serviceStage: "during" };
  const restored = await reconcileStoredDraft(values, initial, () => assert.fail("draft should not submit"));
  assert.equal(restored.value.serviceStage, "during");
  const saved = await reconcileStoredDraft({ ...values, serviceStage: "after" }, initial, () => assert.fail("draft should not submit"));
  assert.equal(saved.value.serviceStage, "after");
});

test("mentors can self-assign active unassigned mentees paired with their active coordinator, but never reassign", () => {
  const mentorWithTeam = { id: "own-mentor", organizationId: "org", role: "mentor", active: true, coordinatorId: actor.id };
  const unassignedView = { ...view, participant: { ...participant, createdBy: "ceo", lifecycle: "active" }, allowedActions: ["view"], canAssignInitial: true };
  const scope = assignmentScope(mentorWithTeam, unassignedView, staff);
  assert.equal(scope.canAssign, true);
  assert.deepEqual(scope.mentors.map((member) => member.id), ["own-mentor"]);
  assert.deepEqual(scope.coordinators.map((member) => member.id), [actor.id]);
  assert.equal(initialAssignmentMentor(mentorWithTeam, unassignedView), "own-mentor");
  assert.equal(initialAssignmentCoordinator(mentorWithTeam, unassignedView, staff), actor.id);

  const soloMentor = { id: "solo-mentor", organizationId: "org", role: "mentor", active: true, coordinatorId: null };
  const soloScope = assignmentScope(soloMentor, unassignedView, [...staff, soloMentor]);
  assert.equal(soloScope.canAssign, true);
  assert.deepEqual(soloScope.coordinators, []);
  assert.equal(initialAssignmentMentor(soloMentor, unassignedView), "solo-mentor");
  assert.equal(initialAssignmentCoordinator(soloMentor, unassignedView, [...staff, soloMentor]), "none");

  const alreadyAssigned = { ...unassignedView, assignment: { mentorId: "other-mentor", coordinatorId: "other-coordinator" }, canAssignInitial: false };
  assert.equal(assignmentScope(mentorWithTeam, alreadyAssigned, staff).canAssign, false);
});

test("coordinators can assign unassigned active mentees created by other staff, while non-active mentees deny assignment", () => {
  const foreignCreatedUnassigned = {
    ...view,
    participant: { ...participant, createdBy: "ceo", lifecycle: "active" },
    allowedActions: ["view"],
    canAssignInitial: true,
  };
  const scope = assignmentScope(actor, foreignCreatedUnassigned, staff);
  assert.equal(scope.canAssign, true);
  assert.deepEqual(scope.mentors.map((member) => member.id), ["own-mentor"]);

  const pausedUnassigned = {
    ...foreignCreatedUnassigned,
    participant: { ...foreignCreatedUnassigned.participant, lifecycle: "paused" },
  };
  assert.equal(assignmentScope(actor, pausedUnassigned, staff).canAssign, false);
  assert.equal(assignmentScope({ ...actor, role: "ceo" }, { ...pausedUnassigned, allowedActions: ["view", "edit"] }, staff).canAssign, false);
  assert.equal(assignmentScope({ ...actor, role: "ceo" }, { ...foreignCreatedUnassigned, allowedActions: ["view", "edit"] }, staff).canAssign, true);
});

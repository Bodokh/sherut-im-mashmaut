import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { createHookRuntime } from "../../components/mentoring/test-hook-runtime.mjs";
import { hasExecutiveAccess, isOrganizationCeo } from "../../lib/mentoring/domain/index.ts";

function elements(tree) {
  if (!tree || typeof tree !== "object") return [];
  if (tree.type?.name === "RecipientGroup") return elements(tree.type(tree.props));
  return [tree, ...[tree.props?.children].flat(Infinity).flatMap(elements)];
}
function text(tree) {
  if (typeof tree === "string" || typeof tree === "number") return String(tree);
  if (tree?.type?.name === "RecipientGroup") return text(tree.type(tree.props));
  return tree && typeof tree === "object" ? [tree.props?.children].flat(Infinity).map(text).join("") : "";
}
function mentee(id, fields = {}) {
  return { participant: { id, displayName: id, organizationId: "org", lifecycle: "active", version: 2, phone: "0521234567", ...fields } };
}
function snapshot() {
  const actor = { id: "ceo", organizationId: "org", authUserId: "account", displayName: "Daniel", role: "ceo", active: true, version: 1, phone: "0501234567", smsMuted: false };
  const member = (id, fields = {}) => ({ ...actor, id, authUserId: id, displayName: id, role: "mentor", phone: "0521234567", ...fields });
  return { actor, staff: [actor, member("z-mentor"), member("a-shared"), member("missing", { phone: null }), member("invalid", { phone: "123" }), member("muted", { role: "ceo", smsMuted: true }), member("pending", { localPending: true }), member("inactive", { active: false })], participants: [], conflicts: [], staffSmsBatches: [] };
}
const staffGroup = "בחירת כל אנשי הצוות הזמינים";
const menteeGroup = "בחירת כל החניכות הפעילות הזמינות";
function normalize(value) {
  const compact = (value ?? "").replace(/[\s().-]/g, "");
  if (/^05\d{8}$/.test(compact)) return `+972${compact.slice(1)}`;
  if (/^\+?9725\d{8}$/.test(compact)) return `+${compact.replace(/^\+/, "")}`;
  return null;
}

function harness(t, initial = {}) {
  let runtime;
  let scopeKey;
  let shell;
  const posts = [];
  const props = { snapshot: snapshot(), isOnline: true, refresh: async () => {}, submitOnline: async (command) => { posts.push(command); return { ok: true, operationId: command.operationId, replayed: false, acceptance: "accepted", staffSmsBatchId: command.operationId }; }, ...initial };
  const react = Object.fromEntries(["useState", "useRef", "useEffect"].map((name) => [name, (...args) => runtime.react[name](...args)]));
  const jsx = (type, props, key) => ({ type, props, key });
  const compiled = ts.transpileModule(readFileSync(new URL("../../components/mentoring/staff-sms-composer.tsx", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", compiled)((id) => {
    if (id === "next/link") return { default: "Link" };
    if (id === "@/lib/staff-host") return { staffPublicPath: path => path };
    if (id === "@/lib/mentoring/domain") return { hasExecutiveAccess, isOrganizationCeo };
    if (id === "react") return react;
    if (id === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
    if (id.endsWith("/policy")) return { normalizeStaffMobile: normalize };
    if (id.endsWith("/staff-messages/contracts")) return {
      MAX_STAFF_SMS_RECIPIENTS: 500,
      staffSmsRecipientKey: (recipient) => "staffId" in recipient ? `staff:${recipient.staffId}` : "participantId" in recipient ? `participant:${recipient.participantId}` : `phone:${recipient.phone}`,
    };
    if (id === "./format") return { formatDateTime: (value) => value };
    if (id === "./common") return {
      staffRoleLabel: member => member.departmentHead ?? member.role, InlineError: "InlineError", readableError: (error) => error.message,
      useCommandIntent() {
        const current = react.useRef(null);
        return { operationId(payload) { const signature = JSON.stringify(payload); if (current.current?.signature !== signature) current.current = { signature, operationId: crypto.randomUUID() }; return current.current.operationId; }, clear() { current.current = null; } };
      },
    };
    if (id === "lucide-react" || id.startsWith("@/components/staff/ui/")) return new Proxy({}, { get: (_target, name) => name });
    throw new Error(`Unexpected dependency ${id}`);
  }, loaded, loaded.exports);
  function render(next = {}) {
    Object.assign(props, next);
    shell = loaded.exports.StaffSmsComposer(props);
    if (!shell) { runtime?.unmount(); runtime = null; scopeKey = undefined; return; }
    if (!runtime || shell.key !== scopeKey) {
      runtime?.unmount(); runtime = createHookRuntime(); scopeKey = shell.key;
      runtime.mount(() => shell.type(shell.props));
    } else runtime.rerender();
  }
  render();
  t.after(() => runtime?.unmount());
  const find = (predicate) => elements(runtime?.result).find(predicate);
  const button = (name) => find((item) => ["Button", "AlertDialogAction", "AlertDialogCancel"].includes(item.type) && text(item).includes(name));
  async function selectGroup(label, checked = true) {
    const checkbox = find((item) => item.props["aria-label"] === label);
    assert.ok(checkbox, `Missing group checkbox: ${label}`);
    checkbox.props.onChange({ target: { checked } });
    await runtime.flush();
  }
  return {
    props, posts, render, button, find, selectGroup,
    get tree() { return runtime?.result ?? null; },
    get checkboxes() { return elements(runtime?.result).filter((item) => item.type === "input" && item.props.type === "checkbox"); },
    async flush() { await runtime?.flush(); },
    async fill() {
      find((item) => item.type === "Textarea").props.onChange({ target: { value: "Staff check" } });
      await selectGroup(staffGroup);
    },
    async typePhone(value) {
      const input = find((item) => item.props.id === "staff-sms-phone" && ["input", "Input"].includes(item.type));
      assert.ok(input, "Missing manual phone input");
      input.props.onChange({ target: { value } });
      await runtime.flush();
    },
    async addPhone() { button("הוספת מספר").props.onClick(); await runtime.flush(); },
    async review() { button("בדיקת ההודעה והנמענים").props.onClick(); await runtime.flush(); },
    async confirm() { button("שליחת SMS").props.onClick({ preventDefault() {} }); await runtime.flush(); },
  };
}

test("composer is available only with an active executive role", (t) => {
  for (const fields of [{ role: "mentor" }, { role: "coordinator" }, { active: false }]) {
    const current = snapshot(); current.actor = { ...current.actor, ...fields };
    assert.equal(harness(t, { snapshot: current }).tree, null);
  }
});

test("muted department heads are unavailable for manual staff SMS despite a regular base role", async (t) => {
  const current = snapshot();
  current.actor.departmentHead = "military";
  current.staff[1] = { ...current.staff[1], departmentHead: "national", smsMuted: true };
  const view = harness(t, { snapshot: current });
  assert.equal(view.find(item => item.props.href === "/staff/newsletter/sms"), undefined);
  await view.fill();
  await view.review();
  await view.confirm();
  assert.deepEqual(view.posts[0].recipients.map(recipient => recipient.staffId).sort(), ["a-shared", "ceo"]);
});

test("select all includes only available staff and review deduplicates shared phones before any send", async (t) => {
  const view = harness(t);
  assert.equal(view.checkboxes.length, 9, "two group controls and seven active staff");
  assert.equal(view.checkboxes.filter((item) => item.props.disabled).length, 5, "four unavailable staff and an empty mentee group");
  await view.fill(); await view.review();
  assert.equal(view.posts.length, 0);
  const dialog = view.find((item) => item.type === "AlertDialogContent");
  assert.match(text(dialog), /3 נמענים נבחרו · 2 מספרי טלפון ייחודיים\./);
  assert.match(text(dialog), /Staff check/);
  await view.confirm();
  assert.equal(view.posts.length, 1);
  assert.deepEqual(view.posts[0].recipients, [{ staffId: "a-shared", expectedVersion: 1 }, { staffId: "ceo", expectedVersion: 1 }, { staffId: "z-mentor", expectedVersion: 1 }]);
  assert.equal(view.posts[0].message, "Staff check");
  assert.equal(Object.hasOwn(view.posts[0], "phone"), false, "destinations are resolved on the server");
});

test("group shortcuts keep selections independent and skip ineligible mentees", async (t) => {
  const current = snapshot();
  current.participants = [
    mentee("active-shared"),
    mentee("active-other", { phone: "+972531234567" }),
    mentee("invalid-phone", { phone: "123" }),
    mentee("missing-phone", { phone: null }),
    mentee("unsaved", { localPending: true }),
    mentee("paused", { lifecycle: "paused" }),
    mentee("closed", { lifecycle: "closed" }),
    mentee("deleted", { deletedAt: "2026-11-01T12:00:00Z" }),
    mentee("different-organization", { organizationId: "other-org" }),
  ];
  const view = harness(t, { snapshot: current });
  await view.fill();
  await view.selectGroup(menteeGroup);
  await view.selectGroup(staffGroup, false);
  assert.equal(view.find((item) => item.props["aria-label"] === menteeGroup).props.checked, true);
  await view.review();
  assert.match(text(view.find((item) => item.type === "AlertDialogContent")), /2 נמענים נבחרו · 2 מספרי טלפון ייחודיים\./);
  assert.equal(view.posts.length, 0);
  await view.confirm();
  assert.deepEqual(view.posts[0].recipients, [
    { participantId: "active-other", expectedVersion: 2 },
    { participantId: "active-shared", expectedVersion: 2 },
  ]);
});

test("manual input requires a saved mobile and reviews canonical destinations across all recipient types", async (t) => {
  const current = snapshot();
  current.participants = [mentee("active-shared")];
  const view = harness(t, { snapshot: current });
  await view.fill();
  await view.selectGroup(menteeGroup);
  await view.typePhone("03-1234567");
  await view.addPhone();
  assert.equal(view.button("בדיקת ההודעה והנמענים").props.disabled, true);
  assert.equal(view.posts.length, 0);
  await view.typePhone("052-123 4567");
  assert.equal(view.button("בדיקת ההודעה והנמענים").props.disabled, true, "the draft must be added before opening review");
  await view.addPhone();
  await view.typePhone("+972 52 1234567");
  await view.addPhone();
  // Clearing the duplicate draft is harmless whether the form clears it itself or keeps it for correction.
  await view.typePhone("");
  await view.typePhone("054-1234567");
  await view.addPhone();
  await view.review();
  const dialog = view.find((item) => item.type === "AlertDialogContent");
  assert.match(text(dialog), /6 נמענים נבחרו · 3 מספרי טלפון ייחודיים\./);
  assert.match(text(dialog), /\+972541234567/);
  assert.equal(view.posts.length, 0);
  await view.confirm();
  assert.equal(view.posts[0].recipients.length, 6);
  assert.deepEqual(view.posts[0].recipients.filter((recipient) => "phone" in recipient).sort((a, b) => a.phone.localeCompare(b.phone)), [
    { phone: "+972521234567" }, { phone: "+972541234567" },
  ]);
  assert.ok(view.posts[0].recipients.some((recipient) => recipient.participantId === "active-shared" && recipient.expectedVersion === 2));
  assert.ok(view.posts[0].recipients.some((recipient) => recipient.staffId === "a-shared" && recipient.expectedVersion === 1));
});

test("a valid mobile outside the directory can be the sole recipient", async (t) => {
  const view = harness(t);
  view.find((item) => item.type === "Textarea").props.onChange({ target: { value: "Direct check" } });
  await view.typePhone("054-1234567");
  await view.addPhone();
  await view.review();
  assert.equal(view.posts.length, 0);
  await view.confirm();
  assert.deepEqual(view.posts[0].recipients, [{ phone: "+972541234567" }]);
});

test("cancel returns to editing without sending", async (t) => {
  const view = harness(t); await view.fill(); await view.review();
  view.find((item) => item.type === "AlertDialog").props.onOpenChange(false);
  await view.flush();
  assert.equal(view.posts.length, 0);
  assert.equal(view.find((item) => item.type === "Textarea").props.value, "Staff check");
  assert.equal(view.find((item) => item.type === "Textarea").props.disabled, false);
});

test("changed recipient versions invalidate the frozen review", async (t) => {
  const view = harness(t); await view.fill(); await view.review();
  const changed = structuredClone(view.props.snapshot); changed.staff[1].version += 1;
  view.render({ snapshot: changed }); await view.flush();
  assert.equal(view.button("שליחת SMS").props.disabled, true);
  await view.confirm();
  assert.equal(view.posts.length, 0);
});

test("a mentee leaving the eligible cohort invalidates the frozen review", async (t) => {
  const current = snapshot();
  current.participants = [mentee("active-mentee")];
  const view = harness(t, { snapshot: current });
  await view.fill();
  await view.selectGroup(menteeGroup);
  await view.review();
  const changed = structuredClone(current);
  changed.participants[0].participant.lifecycle = "closed";
  view.render({ snapshot: changed });
  assert.equal(view.button("שליחת SMS").props.disabled, true);
  await view.confirm();
  assert.equal(view.posts.length, 0);
});

test("offline state prevents opening or confirming a send and never queues", async (t) => {
  const view = harness(t); await view.fill(); view.render({ isOnline: false });
  await view.review();
  assert.equal(view.find((item) => item.type === "AlertDialog").props.open, false);
  view.render({ isOnline: true }); await view.review(); view.render({ isOnline: false });
  assert.equal(view.button("שליחת SMS").props.disabled, true);
  await view.confirm(); assert.equal(view.posts.length, 0);
});

test("unknown outcome locks the frozen intent and an explicit check reuses its operation ID", async (t) => {
  const commands = [];
  const view = harness(t, { submitOnline: async (command) => {
    commands.push(command);
    return commands.length === 1 ? { ok: false, error: { code: "unavailable", message: "Unknown outcome" } } : { ok: true, operationId: command.operationId, acceptance: "accepted", staffSmsBatchId: command.operationId };
  } });
  await view.fill(); await view.review(); await view.confirm();
  assert.equal(view.find((item) => item.type === "Textarea").props.disabled, true);
  view.button("בדיקה ושליחה באותו מזהה").props.onClick({ preventDefault() {} }); await view.flush();
  assert.equal(commands.length, 2); assert.deepEqual(commands[1], commands[0]);
  assert.equal(view.find((item) => item.type === "Textarea").props.value, "");
});

test("double clicks send once and identity changes discard prior drafts and late responses", async (t) => {
  let resolve;
  const commands = [];
  const view = harness(t, { submitOnline: (command) => { commands.push(command); return new Promise((done) => { resolve = done; }); } });
  await view.fill(); await view.review();
  const action = view.button("שליחת SMS"); action.props.onClick({ preventDefault() {} }); action.props.onClick({ preventDefault() {} });
  assert.equal(commands.length, 1);
  const next = snapshot(); next.actor = { ...next.actor, id: "other-ceo", authUserId: "other-account" };
  view.render({ snapshot: next });
  resolve({ ok: true, operationId: commands[0].operationId, acceptance: "accepted", staffSmsBatchId: commands[0].operationId }); await view.flush();
  assert.equal(view.find((item) => item.type === "Textarea").props.value, "");
  assert.equal(view.find((item) => item.type === "AlertDialog").props.open, false);
  assert.equal(text(view.tree).includes("בקשת השליחה התקבלה"), false);
});

test("a history refresh cannot unlock a composer while its prior request is pending", async (t) => {
  let resolve;
  let command;
  const view = harness(t, { submitOnline: (intent) => { command = intent; return new Promise((done) => { resolve = done; }); } });
  await view.fill(); await view.review(); await view.confirm();
  const current = structuredClone(view.props.snapshot);
  current.staffSmsBatches = [{ id: command.operationId }];
  view.render({ snapshot: current });
  assert.equal(view.button("המשך להודעה חדשה").props.disabled, true);
  view.button("המשך להודעה חדשה").props.onClick(); await view.flush();
  assert.equal(view.find((item) => item.type === "Textarea").props.disabled, true);
  resolve({ ok: true, operationId: command.operationId, acceptance: "accepted", staffSmsBatchId: command.operationId }); await view.flush();
  assert.equal(view.find((item) => item.type === "Textarea").props.disabled, false);
});

test("the CEO can open external SMS tools from the internal composer while online", (t) => {
  const ui = harness(t);
  for (const path of ["/staff/newsletter/contacts", "/staff/newsletter/sms"]) {
    assert.ok(ui.find(item => item.props.href === path));
  }
  ui.render({ isOnline: false });
  assert.equal(ui.find(item => item.props.href?.startsWith("/staff/newsletter/")), undefined);
  assert.deepEqual(ui.posts, []);
});

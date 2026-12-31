import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as domain from "../../lib/mentoring/domain/index.ts";
import * as invites from "../../lib/mentoring/staff-invites.ts";
import * as area from "./personal-area-state.ts";
import * as forms from "./staff-form-state.ts";
import { createHookRuntime } from "./test-hook-runtime.mjs";

const actor = { id: "lead", role: "coordinator", active: true, organizationId: "org" };
const mentor = { id: "mentor", role: "mentor", organizationId: "org", coordinatorId: actor.id, active: true, displayName: "חונכת", email: "mentor@example.test", authUserId: "" };
const compiled = ts.transpileModule(readFileSync(new URL("./staff-management.tsx", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

function elements(node) {
  if (!node || typeof node !== "object") return [];
  if (node.type?.name === "StaffOnboardingStatus") return elements(node.type(node.props));
  return [node, ...[node.props.children].flat(Infinity).flatMap(elements)];
}

function render(t, member, { manager = actor, isOnline = true, clipboard } = {}) {
  const runtime = createHookRuntime();
  const jsx = (type, props) => ({ type, props });
  const snapshot = { actor: manager, staff: [member] };
  const stubs = new Proxy({}, { get: (_target, key) => key });
  const loaded = {};
  new Function("require", "exports", "navigator", compiled)((id) => {
    if (id === "react") return { ...runtime.react, useEffect() {} };
    if (id === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
    if (id === "@/lib/mentoring/workspace-client") return { useWorkspace: () => ({ snapshot, isOnline }) };
    if (id === "@/lib/mentoring/staff-invites") return invites;
    if (id === "@/lib/mentoring/domain") return domain;
    if (id === "./personal-area-state") return area;
    if (id === "./staff-form-state") return forms;
    if (id === "./common") return { roleNames: {} };
    if (id === "@/lib/mentoring/ui-utils") return { cn: () => "" };
    if (id === "sonner") return { toast: { success() {} } };
    return stubs;
  }, loaded, { clipboard });
  runtime.mount(loaded.StaffManagement);
  t.after(runtime.unmount);
  return {
    buttons: (label) => elements(runtime.result).filter(({ type, props }) => type === "Button" && props["aria-label"]?.startsWith(label)),
    content: () => elements(runtime.result).map(({ props }) => props.children).filter((child) => typeof child === "string"),
    flush: () => runtime.flush(),
  };
}

test("queued, failed and accepted invitations offer the public setup URL on desktop and mobile", async (t) => {
  for (const status of ["queued", "failed", "accepted"]) {
    const copied = [];
    const view = render(t, { ...mentor, onboardingEmailStatus: status }, { clipboard: { writeText: (value) => copied.push(value) } });
    const links = view.buttons("העתקת קישור להרשמה");
    assert.equal(links.length, 2);
    for (const button of links) await button.props.onClick();
    assert.deepEqual(copied, Array(2).fill("https://staff.imashmaut.co.il/signup"));
    assert.deepEqual(view.buttons("שליחת הזמנה").map((button) => button.props.disabled), Array(2).fill(status === "queued"));
    if (status === "accepted") assert.match(view.content().join(" "), /אין אישור מסירה/);
  }
});

test("an existing account gets a selectable login URL when clipboard access is unavailable", async (t) => {
  const view = render(t, { ...mentor, authUserId: "account" }, { isOnline: false });
  await view.buttons("העתקת קישור כניסה")[0].props.onClick();
  await view.flush();
  assert.ok(view.content().includes("https://staff.imashmaut.co.il/login"));
  assert.equal(view.buttons("העתקת קישור להרשמה").length, 0);
});

test("only active approved staff in the manager's scope get a copy action", (t) => {
  for (const override of [{ active: false }, { coordinatorId: "other" }, { email: null }]) {
    assert.equal(render(t, { ...mentor, ...override }).buttons("העתקת קישור").length, 0);
  }
  assert.equal(render(t, mentor, { manager: { ...actor, role: "mentor" } }).buttons("העתקת קישור").length, 0);
  assert.equal(render(t, mentor, { manager: { ...actor, role: "ceo" } }).buttons("העתקת קישור").length, 2);
});

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import test from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");

function load(file, dependencies) {
  const source = readFileSync(new URL("../../components/" + file + ".tsx", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } });
  const loaded = { exports: {} };
  const jsx = (type, props) => ({ type, props });
  new Function("require", "module", "exports", outputText)((id) => {
    if (id === "react/jsx-runtime") return { jsx, jsxs: jsx };
    if (id === "next/link") return { default: "link" };
    if (id === "next/image") return { default: "image" };
    if (id === "@/lib/staff-host") return { staffPublicPath: path => path, toStaffInternalPath: path => path };
    if (id === "lucide-react" || id.startsWith("@/components/staff/ui/")) {
      return new Proxy({ useSidebar: () => ({ setOpenMobile() {} }) }, { get: (target, key) => target[key] ?? key });
    }
    if (id in dependencies) return dependencies[id];
    throw new Error("Unexpected navigation dependency " + id);
  }, loaded, loaded.exports);
  return loaded.exports;
}

function* elements(node) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) { for (const item of node) yield* elements(item); return; }
  if (typeof node.type === "function") { yield* elements(node.type(node.props)); return; }
  yield node;
  yield* elements(node.props.render);
  yield* elements(node.props.children);
}

async function render(role, activeUser = "current", communications = role === "ceo") {
  const frame = load("mentoring/staff-frame", {
    "@clerk/nextjs": { useAuth: () => ({ userId: activeUser, isLoaded: true }) },
    "next/navigation": { usePathname: () => "/staff/newsletter/sms" },
    "./common": { roleNames: {} }, "./format": { initials: name => name },
  });
  const navigation = load("newsletter/Navigation", {
    "@/components/mentoring/staff-frame": frame,
    "@/lib/mentoring/server/repository": { resolveStaffIdentity: async (...args) => {
      assert.deepEqual(args, ["current"]);
      return role ? { displayName: "User", role, phone: "private" } : null;
    } },
    "@local/newsletter-studio/locale": { localeInfo: () => ({ languageTag: "en", dir: "ltr" }) },
    "@/lib/newsletter/managers": { canManageCommunications: async id => id === "current" && communications },
    "@/lib/newsletter/locale": { studioText: { en: {} } },
    "./StudioSelect": { StudioSelect: "studio-select" },
    "./LocaleSwitch": { LocaleSwitch: "switch" }, "./Studio.module.css": { default: {} },
  });
  const tree = await navigation.NewsletterNavigation({ userId: "current", current: "/sms", locale: "en", children: { type: "body", props: {} } });
  assert.equal(tree.props.member?.phone, undefined);
  const nodes = [...elements(tree)];
  const links = nodes.filter(node => node.type === "link").map(node => node.props.href);
  return { links, nodes };
}

test("newsletter-only users have one independent page with no mentoring or SMS controls", async () => {
  const { links, nodes } = await render(null);
  assert.equal(nodes.filter(node => node.type === "main").length, 1);
  assert.ok(links.includes("/staff/newsletter/campaigns"));
  assert.ok(!links.includes("/staff/participants") && !links.includes("/staff/newsletter/sms"));
});

test("embedded staff pages share one main element, with contact tools restricted to CEO by default", async () => {
  for (const role of ["mentor", "coordinator", "ceo"]) {
    const { links, nodes } = await render(role);
    assert.equal(nodes.filter(node => node.type === "SidebarInset" || node.type === "main").length, 1);
    assert.ok(links.includes("/staff/participants"));
    assert.equal(links.includes("/staff/team"), role !== "mentor");
    for (const page of ["contacts", "sms"]) {
      const count = links.filter(path => path === "/staff/newsletter/" + page).length;
      assert.equal(count, role === "ceo" ? 2 : 0);
    }
    if (role === "ceo") assert.equal(nodes.filter(node => node.props.isActive).length, 1);
  }
});

test("communications grants add paid tools without granting CEO or mentoring access", async () => {
  for (const role of [null, "mentor"]) {
    const { links } = await render(role, "current", true);
    assert.ok(links.includes("/staff/newsletter/contacts"));
    assert.ok(links.includes("/staff/newsletter/sms"));
    assert.ok(!links.includes("/staff/newsletter/managers"));
    assert.equal(links.includes("/staff/participants"), role !== null);
  }
});

test("switching accounts hides the previously rendered studio and sidebar", async () => {
  for (const role of ["ceo", null]) {
    const { links, nodes } = await render(role, "other");
    assert.deepEqual(links, ["/staff"]);
    assert.ok(!nodes.some(node => node.type === "body"));
  }
});

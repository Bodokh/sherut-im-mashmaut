import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import test from "node:test";
import { hasExecutiveAccess } from "../../lib/mentoring/domain/index.ts";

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
    if (id === "@/lib/mentoring/domain") return { hasExecutiveAccess };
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

async function render(role, activeUser = "current", communications = role === "ceo", page = {}, departmentHead = null) {
  const frame = load("mentoring/staff-frame", {
    "@local/newsletter-studio/StudioAppearance": { StudioSurface: "studio-surface" },
    "@/components/newsletter/ImashmautTheme.module.css": { default: { header: "studio-header" } },
    "@clerk/nextjs": { useAuth: () => ({ userId: activeUser, isLoaded: true }) },
    "next/navigation": { usePathname: () => "/staff/newsletter/sms" },
    "./common": { staffRoleLabel: member => member.departmentHead ?? member.role }, "./format": { initials: name => name },
  });
  const navigation = load("newsletter/Navigation", {
    "@local/newsletter-studio/StudioAppearance": { StudioSurface: "studio-surface" },
    "./ImashmautTheme.module.css": { default: {} },
    "@/components/mentoring/staff-frame": frame,
    "@/lib/mentoring/server/repository": { resolveStaffIdentity: async (...args) => {
      assert.deepEqual(args, ["current"]);
      return role ? { displayName: "User", role, departmentHead, phone: "private" } : null;
    } },
    "@local/newsletter-studio/locale": { localeInfo: () => ({ languageTag: "en", dir: "ltr" }) },
    "@/lib/newsletter/managers": { canManageCommunications: async id => id === "current" && communications },
    "@/lib/newsletter/locale": { studioText: { en: { studio: "Studio" }, he: { studio: "סטודיו" } } },
    "./StudioSelect": load("newsletter/StudioSelect", { "./StudioSelect.module.css": { default: {} } }),
    "./StudioSelect.module.css": { default: {} },
    "./LocaleSwitch": { LocaleSwitch: "switch" }, "./Studio.module.css": { default: {} },
  });
  const tree = await navigation.NewsletterNavigation({ userId: "current", current: "/sms", locale: "en", ...page, children: { type: "body", props: {} } });
  assert.equal(tree.props.member?.phone, undefined);
  const nodes = [...elements(tree)];
  const disclosure = nodes.find(node => node.type === "details");
  const compact = [...elements(disclosure)];
  const links = nodes.filter(node => node.type === "link").map(node => node.props.href);
  return { links, nodes, compact, frame };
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
    const surfaces = nodes.filter(node => node.type === "studio-surface");
    assert.equal(surfaces.length, 2);
    const [bar, studio] = surfaces;
    assert.equal(bar.props.className, "studio-header");
    assert.ok([...elements(bar)].some(node => node.type === "SidebarTrigger"));
    assert.ok(![...elements(bar)].some(node => node.type === "Sidebar"));
    assert.equal(studio.props["data-studio-theme"], "imashmaut");
    const contents = [...elements(studio)];
    assert.ok(contents.some(node => node.type === "body"));
    assert.ok(!contents.some(node => node.type === "Sidebar" || node.type === "header"));
    assert.ok(nodes.find(node => node.type === "Sidebar").props["aria-label"]);
    assert.equal(nodes.find(node => node.props.isActive)?.props["aria-current"], role === "ceo" ? "page" : "location");
    assert.ok(links.includes("/staff/participants"));
    assert.equal(links.includes("/staff/team"), role !== "mentor");
    for (const page of ["contacts", "sms"]) {
      const count = links.filter(path => path === "/staff/newsletter/" + page).length;
      assert.equal(count, role === "ceo" ? 3 : 0); // Staff sidebar and both responsive layouts.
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

test("department heads retain mentoring navigation in Studio without gaining communications access", async () => {
  const { links } = await render("mentor", "current", false, {}, "national");
  assert.ok(links.includes("/staff/team"));
  assert.ok(!links.includes("/staff/newsletter/sms"));
  assert.ok(!links.includes("/staff/newsletter/contacts"));
});

test("switching accounts hides the previously rendered studio and sidebar", async () => {
  for (const role of ["ceo", null]) {
    const { links, nodes } = await render(role, "other");
    assert.deepEqual(links, ["/staff"]);
    assert.ok(!nodes.some(node => node.type === "body"));
  }
});

test("compact Studio exposes the same authorized links without requiring client JavaScript", async () => {
  for (const role of [null, "mentor", "ceo"]) {
    const { nodes, compact } = await render(role, "current", role === "ceo", { current: "/campaigns" });
    const menus = nodes.filter(node => node.type === "nav" && node.props["aria-label"] === "Studio");
    assert.equal(menus.length, 2);
    const destinations = menu => [...elements(menu)].filter(node => node.type === "link").map(node => node.props.href);
    assert.deepEqual(destinations(menus[0]), destinations(menus[1]));
    assert.equal(destinations(menus[0]).includes("/staff/newsletter/studio/projects"), role === "ceo");
    assert.equal(compact.filter(node => node.type === "summary").length, 1);
    assert.deepEqual(compact.filter(node => node.props["aria-current"] === "page").map(node => node.props.href),
      ["/staff/newsletter/campaigns"]);
  }
});

test("compact Hebrew tool navigation names the current tool and keeps both levels distinct", async () => {
  const { compact } = await render("ceo", "current", true, {
    current: "/studio/projects", locale: "he",
    tools: { current: "אוטומציות", links: { type: "link", props: { href: "/staff/newsletter/studio/flows", "aria-current": "page" } } },
  });
  assert.ok(JSON.stringify(compact.find(node => node.type === "summary")).includes("אוטומציות"));
  assert.deepEqual(compact.filter(node => node.type === "nav").map(node => node.props["aria-label"]), ["כלי הסטודיו", "סטודיו"]);
  assert.equal(compact.find(node => node.props["aria-current"] === "location").props.href, "/staff/newsletter/studio/projects");
  assert.equal(compact.find(node => node.props["aria-current"] === "page").props.href, "/staff/newsletter/studio/flows");
});

test("ordinary Staff navigation does not adopt Studio appearance, even for a CEO", async () => {
  const { frame } = await render("ceo");
  const nodes = [...elements(frame.StaffFrame({
    actor: { displayName: "Staff", role: "ceo" }, newsletterAllowed: true, communicationsAllowed: true,
  }))];
  assert.equal(nodes.filter(node => node.type === "studio-surface").length, 0);
  assert.match(nodes.find(node => node.type === "header").props.className, /bg-card/);
});

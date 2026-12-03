// Pack the adjacent repository as a normal dependency. A content-specific
// filename keeps npm from reusing an earlier build of the same local version.
import { execFileSync } from "node:child_process";
import { mkdirSync, renameSync, rmSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const source = resolve(root, process.argv[2] || "../newsletter-studio");
const vendor = resolve(root, "vendor");
const name = "@local/newsletter-studio";
const old = JSON.parse(readFileSync(resolve(root, "package.json"))).dependencies[name];
mkdirSync(vendor, {recursive: true});
const [pkg] = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", vendor], {
  cwd: source, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"],
}));
if (pkg.name !== name) throw new Error("Expected " + name);
const file = "vendor/local-newsletter-studio-" + pkg.shasum.slice(0, 16) + ".tgz";
renameSync(resolve(vendor, pkg.filename), resolve(root, file));
execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "./" + file], {
  cwd: root, stdio: "inherit",
});
if (old !== "file:" + file && /^file:vendor\/local-newsletter-studio-[a-f0-9]{16}\.tgz$/.test(old)) {
  rmSync(resolve(root, old.slice(5)), { force: true });
}

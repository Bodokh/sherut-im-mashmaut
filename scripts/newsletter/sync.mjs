// Pin a release or a local development build. Deployment only needs the
// committed archive and lockfile, never GitHub credentials or a sibling repo.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, renameSync, rmSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const vendor = resolve(root, "vendor");
const name = "@local/newsletter-studio";
const old = JSON.parse(readFileSync(resolve(root, "package.json"))).dependencies[name];
const [source, version, ...extra] = process.argv.slice(2);
const release = source === "--release";
if (extra.length || (release ? !/^\d+\.\d+\.\d+$/.test(version) : version !== undefined || source?.startsWith("-"))) {
  throw new Error("Usage: npm run newsletter:sync -- [<source-directory> | --release X.Y.Z]");
}

function getArchive(dir) {
  if (release) {
    const file = "local-newsletter-studio-" + version + ".tgz";
    execFileSync("gh", ["release", "download", "v" + version, "--repo", "Bodokh/newsletter-studio",
      "--pattern", file, "--pattern", "SHA256SUMS", "--dir", dir], { stdio: "inherit" });
    return file;
  }
  const [pkg] = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", dir], {
    cwd: resolve(root, source || "../newsletter-studio"), encoding: "utf8", stdio: ["ignore", "pipe", "inherit"],
  }));
  return pkg.filename;
}

mkdirSync(vendor, { recursive: true });
const dir = mkdtempSync(resolve(vendor, ".studio-"));
try {
  const filename = getArchive(dir);
  const archive = resolve(dir, filename);
  const digest = createHash("sha256").update(readFileSync(archive)).digest("hex");
  if (release) {
    const sums = readFileSync(resolve(dir, "SHA256SUMS"), "utf8").split(/\r?\n/);
    if (!sums.includes(digest + "  " + filename)) throw new Error("SHA256SUMS mismatch for " + filename);
  }
  const pkg = JSON.parse(execFileSync("tar", ["-xOzf", archive, "package/package.json"], { encoding: "utf8" }));
  if (pkg.name !== name || (release && pkg.version !== version)) {
    throw new Error("Expected " + name + (release ? "@" + version : ""));
  }
  // Keep local builds distinct even when the package version hasn't changed.
  const prefix = release ? version + "-" : "";
  const file = "vendor/local-newsletter-studio-" + prefix + digest.slice(0, 16) + ".tgz";
  renameSync(archive, resolve(root, file));
  execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "./" + file], {
    cwd: root, stdio: "inherit",
  });
  if (old !== "file:" + file && /^file:vendor\/local-newsletter-studio-(?:\d+\.\d+\.\d+-)?[a-f0-9]{16}\.tgz$/.test(old)) {
    rmSync(resolve(root, old.slice(5)), { force: true });
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

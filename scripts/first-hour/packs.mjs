// Packs of the 0.2 packages, shared by the first-hour run and the release checks (scripts/release-checks/run.mjs).
// `pnpm pack` of each built package into a folder; the JSON adapter's `@refractkit/dtcg` dependency (not on the registry yet) is
// re-pointed at the dtcg pack. Not part of the published packages.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

/** Repacks the JSON adapter's pack with its `@refractkit/dtcg` dependency set to `depSpec` (the tarball it names is the one on disk), written to `dest`. */
export function repackJson(work, jsonTgz, depSpec, dest) {
  const unp = mkdtempSync(join(work, "unpack-"));
  // relative paths from `unp`: GNU tar (Git for Windows) reads "C:\\…" as a remote host, bsdtar doesn't; neither sees a drive letter here
  const rel = (p) => relative(unp, p).split(sep).join("/");
  let r = spawnSync("tar", ["xzf", rel(jsonTgz)], { cwd: unp });
  if (r.status !== 0) throw new Error(`could not unpack the json pack: ${String(r.stderr || r.error || "").trim().slice(0, 300)}`);
  const pj = join(unp, "package", "package.json");
  const j = JSON.parse(readFileSync(pj, "utf8"));
  if (j.dependencies?.["@refractkit/dtcg"] !== undefined) {
    j.dependencies["@refractkit/dtcg"] = depSpec;
    writeFileSync(pj, JSON.stringify(j, null, 2));
  }
  r = spawnSync("tar", ["czf", rel(dest), "package"], { cwd: unp });
  if (r.status !== 0) throw new Error(`could not repack the json pack: ${String(r.stderr || r.error || "").trim().slice(0, 300)}`);
}

/**
 * Packs `packages` (folder names under packages/) into `<work>/packs`; returns { package name: tarball path }.
 * `releaseItems` (optional array) collects what the run found about the release set.
 */
export function makePacks({ root, work, packages, releaseItems = [] }) {
  const packDir = join(work, "packs");
  mkdirSync(packDir, { recursive: true });
  const tgz = {};
  for (const p of packages) {
    const dir = join(root, "packages", p);
    if (!existsSync(join(dir, "dist")) && !existsSync(join(dir, "index.js"))) throw new Error(`packages/${p} is not built: run pnpm -r build first`);
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const r = spawnSync("pnpm", ["pack", "--pack-destination", packDir], { cwd: dir, encoding: "utf8", shell: process.platform === "win32" });
    if (r.status !== 0) throw new Error(`pnpm pack ${p}: ${r.stderr || r.stdout}`);
    if (pkg.private === true) releaseItems.push(`${pkg.name} is private: must be public before 0.2.0 (the pack works only because pnpm packs private packages; init --starter installs it)`);
    tgz[pkg.name] = join(packDir, `${pkg.name.replace(/^@/, "").replace("/", "-")}-${pkg.version}.tgz`);
    if (!existsSync(tgz[pkg.name])) throw new Error(`pack of ${pkg.name} not at ${tgz[pkg.name]}`);
  }
  // A pack of the JSON adapter depends on @refractkit/dtcg at its own version, which is not on the registry: point that dependency at the dtcg pack.
  if (tgz["@refractkit/json"] && tgz["@refractkit/dtcg"]) {
    repackJson(work, tgz["@refractkit/json"], `file:${tgz["@refractkit/dtcg"]}`, tgz["@refractkit/json"]);
    releaseItems.push("@refractkit/dtcg is a sixth pack: the JSON adapter depends on it, so the release set (M1.T9.S18) must include it; its pack here is repacked to point at that tarball");
  }
  const bad = [];
  for (const [name, f] of Object.entries(tgz)) {
    const t = spawnSync("tar", ["xzf", relative(packDir, f).split(sep).join("/"), "-O", "package/package.json"], { cwd: packDir, encoding: "utf8" }).stdout;
    if (/workspace:/.test(t)) bad.push(name);
  }
  if (bad.length > 0) throw new Error(`a workspace: range is left in the pack of ${bad.join(", ")}`);
  return tgz;
}

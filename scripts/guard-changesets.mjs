// Release guard for the 0.x peer range. Every public adapter and tool package lists `@refractkit/core` in its
// `peerDependencies` (`workspace:^`, published as `^0.N.0`). While core is 0.x, a `minor`/`major` bump of core takes
// core out of that range: Changesets then bumps every package that peers on it to a major (1.0.0), and each of them needs
// a release of its own on top of core's. Through 0.x core releases patch-only; features go in the CHANGELOG, and the first
// minor/major of core is a planned, joint release.
//
// The guard reads the real release plan (`@changesets/get-release-plan`: every YAML spelling of a changeset counts, and
// so do the bumps the plan adds for dependents). While core is 0.x it fails when the plan moves core to a new minor or
// major, or takes any public package to a new major. An adapter's own `minor` is free: no package peers on an adapter.
//
// Runs before `changeset version` (the `version-packages` script) and in CI. Once core reaches 1.0 the peer-range check is a no-op.
//
// The guard also covers the private printing package the CSS-family adapters bundle (`packages/css-print`): its changes reach users only in a release of those adapters.
// A changeset naming a private package fails (Changesets plans nothing for it). And `pnpm release` (release-gate.mjs; it needs the release tags, which CI's checkout
// does not have) fails when the shared sources differ from the release of a bundling package that is not being released again (`unreleasedShared`).
import getReleasePlan from "@changesets/get-release-plan";
import { readFileSync, readdirSync, existsSync, realpathSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const CORE = "@refractkit/core";

/** The public packages under `packages/` that list core as a peer, `{ name, version }`. */
export function corePeers(root) {
  const out = [];
  for (const d of readdirSync(`${root}/packages`)) {
    const f = `${root}/packages/${d}/package.json`;
    if (!existsSync(f)) continue;
    const p = JSON.parse(readFileSync(f, "utf8"));
    if (p.private !== true && p.peerDependencies?.[CORE] !== undefined) out.push({ name: p.name, version: p.version });
  }
  return out;
}

const manifests = (root) =>
  readdirSync(join(root, "packages"))
    .map((d) => join(root, "packages", d, "package.json"))
    .filter((f) => existsSync(f))
    .map((f) => JSON.parse(readFileSync(f, "utf8")));

/** The public packages that list `name` in `devDependencies`: the ones that bundle it. */
const bundlersOf = (all, name) => all.filter((p) => p.private !== true && p.devDependencies?.[name] !== undefined);

const SHARED = "packages/css-print";

/**
 * The public packages that bundle the shared sources, are at a released version (so `changeset publish` would skip them), and whose release does not hold these sources.
 */
export function unreleasedShared(root) {
  if (!existsSync(join(root, SHARED, "src"))) return [];
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const all = manifests(root);
  const shared = JSON.parse(readFileSync(join(root, SHARED, "package.json"), "utf8")).name;
  const bundlers = bundlersOf(all, shared);
  if (bundlers.length === 0) return [];
  if (git("rev-parse", "--is-shallow-repository") === "true" || git("tag", "--list", "*@*") === "") throw new Error("guard-changesets: the release tags are not in this clone, so it can't tell what was released: `git fetch --unshallow --tags`");
  return bundlers.flatMap((p) => {
    const tag = `${p.name}@${p.version}`;
    if (git("tag", "--list", tag) === "") return [];
    const changed = [git("diff", "--name-only", tag, "--", `${SHARED}/src`), git("ls-files", "--others", "--exclude-standard", "--", `${SHARED}/src`)].join("\n").trim();
    return changed === "" ? [] : [{ pkg: p.name, tag, files: changed.split("\n") }];
  });
}

/**
 * Check the pending changesets of the repo at `root` against its release plan.
 * Returns `{ coreVersion, skipped, peers, count, offenders, privates }`; `offenders` and `privates` (changesets naming a private package) are empty when the plan is fine.
 */
export async function guard(root) {
  const coreVersion = JSON.parse(readFileSync(`${root}/packages/refract/package.json`, "utf8")).version;
  const peers = corePeers(root);
  const plan = await getReleasePlan(root);
  const count = plan.changesets.length;
  const all = manifests(root);
  const hidden = new Set(all.filter((p) => p.private === true).map((p) => p.name));
  const privates = plan.changesets.flatMap((c) => c.releases.filter((r) => hidden.has(r.name)).map((r) => ({ changeset: c.id, pkg: r.name, bundlers: bundlersOf(all, r.name).map((p) => p.name) })));
  if (Number(coreVersion.split(".")[0]) !== 0) return { coreVersion, skipped: true, peers, count, offenders: [], privates };
  const publicNames = new Set(peers.map((p) => p.name).concat(CORE));
  const offenders = [];
  for (const r of plan.releases) {
    if (r.type === "none") continue;
    const isCore = r.name === CORE;
    // A new minor or major of core, or a new major of any public package (the cascade a core minor sets off).
    if ((isCore && r.type !== "patch") || (r.type === "major" && (publicNames.has(r.name) || isCore))) {
      offenders.push({ pkg: r.name, level: r.type, from: r.oldVersion, to: r.newVersion });
    }
  }
  return { coreVersion, skipped: false, peers, count, offenders, privates };
}

async function main() {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const r = await guard(root);
  if (r.privates.length > 0) {
    console.error("\n✗ guard-changesets: a changeset names a private package, which is never released.\n");
    for (const p of r.privates) console.error(`    .changeset/${p.changeset}.md: "${p.pkg}": ${p.bundlers.length > 0 ? `name the public packages that bundle it instead: ${p.bundlers.join(", ")}` : "no public package bundles it, so leave it out"}`);
    return 1;
  }
  if (r.skipped) {
    console.log(`guard-changesets: core is ${r.coreVersion} (>= 1.0) — minor/major changesets allowed, nothing to guard.`);
    return 0;
  }
  if (r.offenders.length > 0) {
    const [minor] = r.coreVersion.split(".").slice(1);
    console.error(`\n✗ guard-changesets: core is ${r.coreVersion} (0.x) — the pending changesets plan a new minor of ${CORE} or a new major of a public package.\n`);
    for (const o of r.offenders) console.error(`    "${o.pkg}": ${o.level} (${o.from} -> ${o.to})`);
    console.error(
      `\n  ${r.peers.length} public package(s) peer on ${CORE} with the range \`^0.${minor}.0\`: ${r.peers.map((p) => p.name).join(", ") || "none"}.\n` +
        `  A minor/major on core takes core out of that range, so each of them goes to 1.0.0 and needs a release of its own too.\n` +
        `  Through 0.x, release core patch-only (feature notes go in the CHANGELOG); an adapter's own minor is free.\n` +
        `  The first minor/major of core is a planned, joint release — see RELEASING.md.\n`,
    );
    return 1;
  }
  console.log(`guard-changesets: ${r.count} pending changeset(s); no new minor of ${CORE} and no new major (0.x, ${r.peers.length} package(s) peer on it) — OK.`);
  return 0;
}

if (process.argv[1] !== undefined && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) process.exit(await main());

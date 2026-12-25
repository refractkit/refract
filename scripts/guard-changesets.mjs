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
// Runs before `changeset version` (the `version-packages` script) and in CI. Once core reaches 1.0 it is a no-op.
import getReleasePlan from "@changesets/get-release-plan";
import { readFileSync, readdirSync, existsSync, realpathSync } from "node:fs";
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

/**
 * Check the pending changesets of the repo at `root` against its release plan.
 * Returns `{ coreVersion, skipped, peers, count, offenders }`; `offenders` is empty when the plan is fine.
 */
export async function guard(root) {
  const coreVersion = JSON.parse(readFileSync(`${root}/packages/refract/package.json`, "utf8")).version;
  const peers = corePeers(root);
  const plan = await getReleasePlan(root);
  const count = plan.changesets.length;
  if (Number(coreVersion.split(".")[0]) !== 0) return { coreVersion, skipped: true, peers, count, offenders: [] };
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
  return { coreVersion, skipped: false, peers, count, offenders };
}

async function main() {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const r = await guard(root);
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

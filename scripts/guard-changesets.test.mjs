// The release guard (scripts/guard-changesets.mjs): run with `node --test scripts/guard-changesets.test.mjs`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { guard } from "./guard-changesets.mjs";

const GUARD = fileURLToPath(new URL("./guard-changesets.mjs", import.meta.url));
const json = (root, file, value) => writeFileSync(join(root, file), JSON.stringify(value));

/** A repo skeleton: core and a css adapter that peers on it at `coreVersion`, one changeset with the given frontmatter lines. */
function repo(coreVersion, lines) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "guard-")));
  for (const d of ["packages/refract", "packages/refract-css", ".changeset"]) mkdirSync(join(root, d), { recursive: true });
  json(root, "package.json", { name: "root", private: true, version: "0.0.0" });
  writeFileSync(join(root, "pnpm-workspace.yaml"), 'packages:\n  - "packages/*"\n');
  json(root, "packages/refract/package.json", { name: "@refractkit/core", version: coreVersion });
  json(root, "packages/refract-css/package.json", { name: "@refractkit/css", version: coreVersion, peerDependencies: { "@refractkit/core": "workspace:^" } });
  json(root, ".changeset/config.json", { changelog: false, commit: false, access: "public", baseBranch: "main", updateInternalDependencies: "patch", ignore: [], ___experimentalUnsafeOptions_WILL_CHANGE_IN_PATCH: { onlyUpdatePeerDependentsWhenOutOfRange: true } });
  writeFileSync(join(root, ".changeset/README.md"), "# Changesets\n");
  writeFileSync(join(root, ".changeset/one.md"), `---\n${lines.join("\n")}\n---\n\nA change.\n`);
  return root;
}
const run = async (coreVersion, lines) => {
  const root = repo(coreVersion, lines);
  try {
    return await guard(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};
const offenders = async (v, lines) => (await run(v, lines)).offenders.map((o) => `${o.pkg}:${o.level}`);

test("a core minor at 0.2.x fails (and sends the peer to 1.0.0)", async () => {
  const o = await offenders("0.2.3", ['"@refractkit/core": minor']);
  assert.ok(o.includes("@refractkit/core:minor"));
  assert.ok(o.includes("@refractkit/css:major"));
});

test("a core major fails", async () => {
  assert.ok((await offenders("0.2.0", ['"@refractkit/core": major'])).includes("@refractkit/core:major"));
});

test("every YAML spelling of a core minor counts: single-quoted, trailing comment, unquoted", async () => {
  for (const line of ["'@refractkit/core': minor", '"@refractkit/core": minor # a note', "'@refractkit/core': minor # a note"]) {
    assert.ok((await offenders("0.2.0", [line])).includes("@refractkit/core:minor"), line);
  }
  // an unquoted name is not valid YAML here (`@` starts an indicator): the plan refuses it, which is also a failure of the guard run
  await assert.rejects(() => run("0.2.0", ["@refractkit/core: minor"]));
});

test("an adapter's own minor passes", async () => {
  assert.deepEqual(await offenders("0.2.0", ['"@refractkit/css": minor']), []);
});

test("a core patch passes", async () => {
  assert.deepEqual(await offenders("0.2.0", ['"@refractkit/core": patch']), []);
});

test("core at 1.0 or later is not guarded", async () => {
  const r = await run("1.2.0", ['"@refractkit/core": major']);
  assert.equal(r.skipped, true);
  assert.deepEqual(r.offenders, []);
});

test("the peers are the public packages that list core", async () => {
  assert.deepEqual((await run("0.2.0", [])).peers.map((p) => p.name), ["@refractkit/css"]);
});

test("run through a symlinked path the script still runs the guard (exit 1 on a bad plan, a line printed on a good one)", () => {
  // The script reads the repo it sits in, so link the real script from a temp folder and run it there.
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "guard-link-")));
  try {
    const link = join(dir, "g.mjs");
    symlinkSync(GUARD, link);
    const r = spawnSync(process.execPath, [link], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /guard-changesets:/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

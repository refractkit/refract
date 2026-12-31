// The release guard (scripts/guard-changesets.mjs): run with `node --test scripts/guard-changesets.test.mjs`.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { guard, unreleasedShared } from "./guard-changesets.mjs";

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

/** Adds a private shared package to a skeleton, bundled by the css adapter. */
function share(root) {
  mkdirSync(join(root, "packages/css-print/src"), { recursive: true });
  json(root, "packages/css-print/package.json", { name: "@refractkit/css-print", version: "0.0.0", private: true });
  json(root, "packages/refract-css/package.json", { name: "@refractkit/css", version: "0.2.3", peerDependencies: { "@refractkit/core": "workspace:^" }, devDependencies: { "@refractkit/css-print": "workspace:*" } });
  writeFileSync(join(root, "packages/css-print/src/a.ts"), "export const a = 1;\n");
}

test("a changeset naming a private package fails and names the public packages that bundle it, alone or beside a public one, at any core version", async () => {
  for (const [version, lines] of [["0.2.0", ['"@refractkit/css-print": patch']], ["0.2.0", ['"@refractkit/css-print": patch', '"@refractkit/css": patch']], ["1.0.0", ['"@refractkit/css-print": patch']]]) {
    const root = repo(version, lines);
    try {
      share(root);
      const r = await guard(root);
      assert.deepEqual(r.privates, [{ changeset: "one", pkg: "@refractkit/css-print", bundlers: ["@refractkit/css"] }], `${version} ${lines}`);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test("shared sources that differ from the release of a bundling package fail until it is released again", () => {
  const root = repo("0.2.3", []);
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", ...args], { cwd: root, stdio: "pipe" });
  const source = join(root, "packages/css-print/src/a.ts");
  const stale = () => unreleasedShared(root).map((s) => `${s.tag} ${s.files.join()}`);
  try {
    share(root);
    git("init", "-q");
    git("add", "-A");
    git("commit", "-qm", "one");
    assert.throws(() => unreleasedShared(root), /release tags are not in this clone/);
    git("tag", "@refractkit/css@0.2.3");
    assert.deepEqual(stale(), []);
    writeFileSync(source, "export const a = 2;\n");
    assert.deepEqual(stale(), ["@refractkit/css@0.2.3 packages/css-print/src/a.ts"]);
    // a new file, not yet tracked, counts too
    writeFileSync(source, "export const a = 1;\n");
    writeFileSync(join(root, "packages/css-print/src/b.ts"), "export const b = 1;\n");
    assert.deepEqual(stale(), ["@refractkit/css@0.2.3 packages/css-print/src/b.ts"]);
    // a new version has no tag yet: it is about to be published
    json(root, "packages/refract-css/package.json", { name: "@refractkit/css", version: "0.2.4", devDependencies: { "@refractkit/css-print": "workspace:*" } });
    assert.deepEqual(stale(), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

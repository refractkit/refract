// Tests of `scripts/docs-check.mjs` (step 226a): fixtures are temp page sets run through the script with `--root`. Run: `pnpm docs:check:test`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const made = [];
after(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** Runs the check over `pages` (path under docs/ to text); returns the exit code and the output lines. */
const check = (pages, env = {}) => {
  const root = mkdtempSync(join(tmpdir(), "docs-check-test-"));
  made.push(root);
  for (const [path, text] of Object.entries(pages)) {
    mkdirSync(dirname(join(root, "docs", path)), { recursive: true });
    writeFileSync(join(root, "docs", path), text);
  }
  const r = spawnSync(process.execPath, [process.env.DOCS_CHECK_SCRIPT ?? join(REPO, "scripts", "docs-check.mjs"), "--root", root], { encoding: "utf8", env: { ...process.env, ...env } });
  return { code: r.status, lines: r.stdout.split("\n").filter(Boolean), out: r.stdout + r.stderr };
};
const fence = (info, body) => "```" + info + "\n" + body + "\n```\n";
const THEME = `import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#6d28d9" } },
  layout: { spacing: { base: 4, scale: { xs: 1, sm: 2 } } },
  borders: { radius: { sm: 4, full: 9999 } },
  components: {
    badge: {
      css: { display: "inline-block", paddingBlock: ref("layout.spacing.xs"), paddingInline: ref("layout.spacing.sm"), borderRadius: ref("borders.radius.full"), background: ref("colors.brand.100"), color: ref("colors.brand.800") },
    },
  },
} satisfies RawThemeInput;`;
const failureAt = (r, file, line, kind) => r.lines.some((l) => l.startsWith(`${file}:${line}  ${kind}  `));

describe("docs:check", () => {
  it("passes on a fixed set of pages: an index, the three folders, links, anchors, a rule", () => {
    const r = check({
      "README.md": "# Index\n\n- [A](start/a.md)\n- [B](reference/b.md#b-heading)\n- [C](guides/c.md)\n",
      "start/a.md": '# A\n\n## Part\n\n<a id="rule-one-rule"></a>\nA rule. [part](#part) [b](../reference/b.md#rule-one-rule)\n',
      "reference/b.md": '# B heading\n\n<a id="rule-one-rule-b"></a>\nText.\n',
      "guides/c.md": "# C\n\n[home](../README.md)\n",
    });
    assert.equal(r.code, 1, "rule-one-rule is in a.md, not b.md: the link must fail");
    assert.ok(failureAt(r, "docs/start/a.md", 6, "rule"), r.out);
    const ok = check({ "README.md": "# Index\n\n[A](start/a.md#part)\n", "start/a.md": "# A\n\n## Part\n\n[home](../README.md#index)\n", "reference/b.md": "# B\n", "guides/c.md": "# C\n" });
    assert.equal(ok.code, 0, ok.out);
    assert.match(ok.out, /4 pages, 0 blocks compiled, 0 skipped, 0 failures/);
  });

  it("a broken relative link fails at its line", () => {
    const r = check({ "start/a.md": "# A\n\ntext [x](missing.md)\n" });
    assert.equal(r.code, 1);
    assert.ok(failureAt(r, "docs/start/a.md", 3, "link"), r.out);
  });

  it("a missing #anchor fails, an existing one (own page and another) passes", () => {
    const bad = check({ "start/a.md": "# A\n\n## Two words\n\n[ok](#two-words) [bad](#nope) [other](b.md#b-title) [other bad](b.md#zzz)\n", "start/b.md": "# B title\n" });
    assert.equal(bad.code, 1);
    assert.equal(bad.lines.filter((l) => l.includes("  anchor  ")).length, 2, bad.out);
    assert.ok(failureAt(bad, "docs/start/a.md", 5, "anchor"), bad.out);
  });

  it("a duplicate rule id fails, naming the first; a link to a missing rule fails", () => {
    const r = check({ "start/a.md": '# A\n\n<a id="rule-modes-toggle"></a>\nOne.\n', "start/b.md": '# B\n\n<a id="rule-modes-toggle"></a>\nTwo. [gone](a.md#rule-gone) [here](a.md#rule-modes-toggle)\n' });
    assert.equal(r.code, 1);
    assert.ok(r.lines.some((l) => l.startsWith("docs/start/b.md:3  rule  ") && l.includes("docs/start/a.md:3")), r.out);
    assert.ok(failureAt(r, "docs/start/b.md", 4, "rule"), r.out);
    assert.equal(r.lines.filter((l) => l.includes("  rule  ")).length, 2, r.out);
  });

  it("a ts theme block with a type error fails at the offending line", () => {
    const r = check({ "start/a.md": "# A\n\n" + fence("ts theme", THEME.replace('base: 4,', 'base: "wide" as unknown as never, bogus: ')) });
    assert.equal(r.code, 1);
    assert.ok(r.lines.some((l) => l.includes("  type  ")), r.out);
    // the exact line: a plain block's error sits on its own line, counted from the fence
    const exact = check({ "start/a.md": "# A\n\n" + fence("ts", "const a: number = 1;\nconst b: string = 2;\nexport { a, b };") });
    assert.deepEqual(exact.lines.filter((l) => l.includes("  type  ")).map((l) => l.split("  ")[0]), ["docs/start/a.md:5"], exact.out);
  });

  it("a ts theme block whose build errors fails at the fence line", () => {
    const r = check({ "start/a.md": "# A\n\n" + fence("ts theme", 'export default { colors: { a: { ladder: "not-a-colour" } } };') });
    assert.equal(r.code, 1);
    assert.ok(failureAt(r, "docs/start/a.md", 3, "build"), r.out);
  });

  it("a skip marker with no reason fails; with a reason it is listed", () => {
    const none = check({ "start/a.md": "# A\n\n<!-- docs-check: skip -->\n" + fence("ts theme", "export default {") });
    assert.equal(none.code, 1);
    assert.ok(failureAt(none, "docs/start/a.md", 3, "skip"), none.out);
    const ok = check({ "start/a.md": "# A\n\n<!-- docs-check: skip shows a broken theme on purpose -->\n" + fence("ts theme", "export default {") });
    assert.equal(ok.code, 0, ok.out);
    assert.ok(ok.lines.some((l) => l.includes("skipped  shows a broken theme on purpose")), ok.out);
    assert.match(ok.out, /1 skipped \(listed\)/);
  });

  it("a ts theme block from the corpus (one-part shorthand) builds", () => {
    const r = check({ "start/a.md": "# A\n\n" + fence("ts theme", THEME) });
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /1 blocks compiled/);
  });

  it("a warning fails unless expect= lists its code", () => {
    const warn = fence("ts theme", 'export default { colors: { blue: { ladder: "oklch(62% 0.18 245)" } } };');
    const r = check({ "start/a.md": "# A\n\n" + warn });
    assert.equal(r.code, 1);
    assert.ok(failureAt(r, "docs/start/a.md", 3, "build"), r.out);
    const ok = check({ "start/a.md": "# A\n\n" + warn.replace("ts theme", "ts theme expect=value.colour-mapped") });
    assert.equal(ok.code, 0, ok.out);
  });

  it("a ts block importing the worked example's component passes; a wrong prop fails", () => {
    const good = fence("ts", 'import button from "@refract-theme/components/button";\nconst a = button({ kind: "solid" });\nexport { a };');
    assert.equal(check({ "start/a.md": "# A\n\n" + good }).code, 0);
    const bad = check({ "start/a.md": "# A\n\n" + good.replace('"solid"', '"huge"') });
    assert.equal(bad.code, 1);
    assert.ok(failureAt(bad, "docs/start/a.md", 5, "type"), bad.out);
  });

  it("a tsx block with JSX passes on the shim; a wrong helper prop inside JSX still fails", () => {
    const good = fence("tsx", 'import button from "@refract-theme/components/button";\nexport const Save = () => <button {...button({ kind: "solid" })}>Save</button>;');
    const ok = check({ "start/a.md": "# A\n\n" + good });
    assert.equal(ok.code, 0, ok.out);
    const bad = check({ "start/a.md": "# A\n\n" + good.replace('"solid"', '"huge"') });
    assert.equal(bad.code, 1);
    assert.ok(failureAt(bad, "docs/start/a.md", 5, "type"), bad.out);
  });

  it("ts continues sees the block before it; alone the same code fails", () => {
    const first = fence("ts", "const size = 3;");
    const second = (info) => fence(info, "const twice: number = size * 2;");
    const joined = check({ "start/a.md": "# A\n\n" + first + "\n" + second("ts continues") });
    assert.equal(joined.code, 0, joined.out);
    const alone = check({ "start/a.md": "# A\n\n" + first + "\n" + second("ts") });
    assert.equal(alone.code, 1);
    assert.ok(failureAt(alone, "docs/start/a.md", 8, "type"), alone.out);
  });

  it("a ts config block goes through checkConfig", () => {
    assert.equal(check({ "start/a.md": "# A\n\n" + fence("ts config", 'export default { prefix: "df" };') }).code, 0);
    const bad = check({ "start/a.md": "# A\n\n" + fence("ts config", 'export default { prefx: "df" };') });
    assert.equal(bad.code, 1);
    assert.ok(failureAt(bad, "docs/start/a.md", 3, "config"), bad.out);
  });

  it("an unknown fence word fails; other languages are not compiled", () => {
    assert.equal(check({ "start/a.md": "# A\n\n" + fence("ts them", "x") }).code, 1);
    assert.equal(check({ "start/a.md": "# A\n\n" + fence("sh", "npm i") + fence("css", "a{") + fence("", "plain") }).code, 0);
  });

  it("fence problems: an unclosed fence, a stray skip marker, a typescript or js fence", () => {
    const open = check({ "start/a.md": "# A\n\ntext\n```ts\nconst a = 1;\n" });
    assert.equal(open.code, 1);
    assert.ok(failureAt(open, "docs/start/a.md", 4, "fence"), open.out);
    const stray = check({ "start/a.md": "# A\n\n<!-- docs-check: skip nothing follows -->\n\ntext\n" });
    assert.equal(stray.code, 1);
    assert.ok(failureAt(stray, "docs/start/a.md", 3, "skip"), stray.out);
    for (const lang of ["typescript", "js", "jsx", "javascript", "mjs"]) {
      const r = check({ "start/a.md": "# A\n\n" + fence(lang, "const a = 1;") });
      assert.ok(failureAt(r, "docs/start/a.md", 3, "fence"), `${lang}: ${r.out}`);
      assert.match(r.out, /write ts or tsx/);
    }
    assert.equal(check({ "start/a.md": "# A\n\n<!-- docs-check: skip legacy snippet -->\n" + fence("js", "x") }).code, 0);
  });

  it("rule ids: a bad format fails, an anchor not followed by a paragraph fails", () => {
    const bad = check({ "start/a.md": '# A\n\n<a id="rule-Bad_Id"></a>\nText.\n' });
    assert.ok(failureAt(bad, "docs/start/a.md", 3, "rule"), bad.out);
    const lone = check({ "start/a.md": '# A\n\n<a id="rule-lonely"></a>\n\nNext paragraph.\n' });
    assert.ok(failureAt(lone, "docs/start/a.md", 3, "rule"), lone.out);
  });

  it("a duplicate heading gets the slug with -1", () => {
    const page = "# A\n\n## Same\n\n## Same\n\n[one](#same) [two](#same-1) ";
    assert.equal(check({ "start/a.md": page }).code, 0);
    const r = check({ "start/a.md": page + "[three](#same-2)\n" });
    assert.ok(failureAt(r, "docs/start/a.md", 7, "anchor"), r.out);
  });

  it("a json theme block builds; a broken one fails", () => {
    assert.equal(check({ "start/a.md": "# A\n\n" + fence("json theme", '{ "format": 2, "colors": { "brand": { "ladder": "#6d28d9" } } }') }).code, 0);
    const bad = check({ "start/a.md": "# A\n\n" + fence("json theme", '{ "format": 2, "colors": { "a": { "ladder": "not-a-colour" } } }') });
    assert.ok(failureAt(bad, "docs/start/a.md", 3, "build"), bad.out);
    assert.ok(failureAt(check({ "start/a.md": "# A\n\n" + fence("json theme", "{ nope") }), "docs/start/a.md", 3, "build"));
  });

  it("the build is the app acme-web: the prefix is acme", () => {
    const r = check({ "start/a.md": "# A\n\n" + fence("ts theme", THEME) + "\n" + fence("html", '<span class="acme-badge">x</span>') });
    assert.equal(r.code, 0, r.out);
  });

  it("a ts block is checked against the nearest theme block before it, else the worked example", () => {
    const use = (name) => fence("ts", `import ${name} from "@refract-theme/components/${name}";\nexport { ${name} };`);
    const own = check({ "start/a.md": "# A\n\n" + fence("ts theme", THEME) + "\n" + use("badge") });
    assert.equal(own.code, 0, own.out);
    // button exists only in the worked example: after a theme block it fails and names that theme
    const wrong = check({ "start/a.md": "# A\n\n" + fence("ts theme", THEME) + "\n" + use("button") });
    assert.equal(wrong.code, 1);
    assert.ok(wrong.lines.some((l) => l.includes("  type  ") && l.includes("checked against the theme at line 3")), wrong.out);
    // with no theme block before it, the worked example answers (and a theme's own component does not exist there)
    const golden = check({ "start/a.md": "# A\n\n" + use("button") + "\n" + use("badge") });
    assert.ok(golden.lines.some((l) => l.includes("  type  ") && l.includes("checked against the worked example")), golden.out);
    assert.equal(golden.lines.filter((l) => l.includes("  type  ")).length, 1, golden.out);
  });

  it("an html block is checked against the manifest of that build (classes, attributes, values)", () => {
    const theme = THEME.replace("components: {", 'modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } } },\n  components: {');
    const page = (html) => "# A\n\n" + fence("ts theme", theme) + "\n" + fence("html", html);
    const ok = check({ "start/a.md": page('<body data-acme-theme="dark"><span class="acme-badge other">x</span></body>') });
    assert.equal(ok.code, 0, ok.out);
    const cls = check({ "start/a.md": page('<span class="acme-badgee">x</span>') });
    assert.ok(cls.lines.some((l) => l.includes("  markup  ") && l.includes("acme-badgee")), cls.out);
    const attr = check({ "start/a.md": page("<p data-acme-bogus>x</p>") });
    assert.ok(attr.lines.some((l) => l.includes("  markup  ") && l.includes("data-acme-bogus")), attr.out);
    const value = check({ "start/a.md": page('<p data-acme-theme="purple">x</p>') });
    assert.ok(value.lines.some((l) => l.includes("  markup  ") && l.includes("purple")), value.out);
    // no theme block before it: the worked example's prefix is df, so acme names are not its business
    assert.equal(check({ "start/a.md": "# A\n\n" + fence("html", '<span class="acme-nope">x</span>') }).code, 0);
    assert.equal(check({ "start/a.md": "# A\n\n" + fence("html", '<span class="df-nope">x</span>') }).code, 1);
  });

  it("a css output block must equal rules of the built theme.css, in order", () => {
    const page = (css) => "# A\n\n" + fence("ts theme", THEME) + "\n" + fence("css output", css);
    const rule = ".acme-badge {\n  display: inline-block;\n  padding-block: var(--acme-spacing-xs);\n  padding-inline: var(--acme-spacing-sm);\n  border-radius: var(--acme-radius-full);\n  background: var(--acme-color-brand-100);\n  color: var(--acme-color-brand-800);\n}";
    const ok = check({ "start/a.md": page(rule.replace(/\n\s*/g, " ")) });
    assert.equal(ok.code, 0, ok.out);
    const diff = check({ "start/a.md": page(rule.replace("inline-block", "block")) });
    assert.ok(diff.lines.some((l) => l.includes("  output  ") && l.includes('rule 1 ".acme-badge" differs')), diff.out);
    const missing = check({ "start/a.md": page(".acme-nope { color: red; }") });
    assert.ok(missing.lines.some((l) => l.includes("  output  ") && l.includes("not a rule of the built theme.css")), missing.out);
    const noTheme = check({ "start/a.md": "# A\n\n" + fence("css output", "a { color: red; }") });
    assert.ok(failureAt(noTheme, "docs/start/a.md", 3, "output"), noTheme.out);
    // a plain css block stays uncompiled
    assert.equal(check({ "start/a.md": "# A\n\n" + fence("ts theme", THEME) + "\n" + fence("css", ".acme-nope { color: red; }") }).code, 0);
  });

  it("a stale or missing dist stops the run with exit 2 before any build", () => {
    const fake = mkdtempSync(join(tmpdir(), "docs-check-pkgs-"));
    made.push(fake);
    const put = (path, text = "x") => {
      mkdirSync(dirname(join(fake, path)), { recursive: true });
      writeFileSync(join(fake, path), text);
    };
    const page = { "start/a.md": "# A\n\n" + fence("ts config", 'export default { prefix: "df" };') };
    const missing = check(page, { DOCS_CHECK_PACKAGES: fake });
    assert.equal(missing.code, 2, missing.out);
    assert.match(missing.out, /run `pnpm -r build` first/);
    for (const f of ["refract/dist/cli/bin.js", "refract/dist/config.cjs.js", "refract-css/dist/index.cjs.js"]) put(f);
    for (const f of ["refract/src/a.ts", "refract-css/src/a.ts"]) {
      put(f);
      utimesSync(join(fake, f), new Date(Date.now() - 60000), new Date(Date.now() - 60000));
    }
    const fresh = check(page, { DOCS_CHECK_PACKAGES: fake });
    assert.notEqual(fresh.code, 2, fresh.out);
    put("refract/src/new.ts");
    const stale = check(page, { DOCS_CHECK_PACKAGES: fake });
    assert.equal(stale.code, 2, stale.out);
    assert.match(stale.out, /newer than packages\/refract\/dist; run `pnpm -r build` first/);
  });

  it("the Dockerfile on the monorepo guide equals scripts/first-hour/Dockerfile.next (step 228)", () => {
    const page = readFileSync(join(REPO, "docs", "guides", "monorepo-deploy-docker.md"), "utf8");
    const blocks = [...page.matchAll(/^```dockerfile\n([\s\S]*?)\n```$/gm)];
    assert.equal(blocks.length, 1, "the page has exactly one dockerfile block");
    const file = readFileSync(join(REPO, "scripts", "first-hour", "Dockerfile.next"), "utf8");
    assert.ok(!/^COPY vendor\b/m.test(file), "the file itself has no vendor line");
    assert.equal(blocks[0][1], file.replace(/\n$/, ""));
  });
});

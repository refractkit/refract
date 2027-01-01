// Tests of `scripts/docs-check.mjs` (step 226a): fixtures are temp page sets run through the script with `--root`. Run: `pnpm docs:check:test`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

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
      "guides/c.md": "# C\n<!-- template: guide -->\n\nWhat.\n\nWhy.\n\n```sh\nx\n```\n\n[home](../README.md)\n\n## Next steps\n\n- [A](../start/a.md): why.\n- [B](../start/a.md): why.\n",
    });
    assert.equal(r.code, 1, "rule-one-rule is in a.md, not b.md: the link must fail");
    assert.ok(failureAt(r, "docs/start/a.md", 6, "rule"), r.out);
    const ok = check({ "README.md": "# Index\n\n[A](start/a.md#part)\n", "start/a.md": "# A\n\n## Part\n\n[home](../README.md#index)\n", "reference/b.md": "# B\n", "guides/c.md": "# C\n<!-- template: guide -->\n\nWhat.\n\nWhy.\n\n```sh\nx\n```\n\n## Next steps\n\n- [A](../start/a.md): why.\n- [B](../start/a.md): why.\n" });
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

  it("an orphan \"What `key` takes\" lead-in fails at its line; the same words inside a sentence or a code block pass", () => {
    const bad = check({ "start/a.md": "# A\n\nText.\n\nWhat `use` takes: [Values](../reference/values.md#values-adapters-use).\n", "reference/values.md": "# Values\n\n<a id=\"values-adapters-use\"></a>\n" });
    assert.ok(failureAt(bad, "docs/start/a.md", 5, "lead-in"), bad.out);
    const ok = check({ "start/a.md": "# A\n\nWhat `use` takes is in [Values](../reference/values.md#values-adapters-use).\n\n" + fence("txt", "What `use` takes: [Values](x).") });
    assert.ok(!ok.lines.some((l) => l.includes("  lead-in  ")), ok.out);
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

  it("a ts theme block's JS and JSON forms are built too (a pass lists no failure); an object preset has no JSON form and is listed", () => {
    const preset = THEME.replace("colors:", 'presets: { radix: { name: "radix", version: "1.0.0", library: { "radix-ui": "^1.4.0" }, states: { open: [{ data: { state: "open" } }] } } },\n  colors:');
    const r = check({ "start/a.md": "# A\n\n" + fence("ts theme expect=build.not-yet", preset) });
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /docs\/start\/a\.md:3 {2}skipped {2}no JSON form: a preset written as an object/);
  });

  it("the JS form drops only type syntax; the JSON form is the evaluated theme, format first", async () => {
    const { toJs, themeForms } = await import(pathToFileURL(join(REPO, "scripts", "theme-forms.mjs")).href);
    const js = toJs(THEME + "\n");
    assert.ok(!/import type|satisfies/.test(js), js);
    assert.ok(js.startsWith('import { ref } from "@refractkit/core";\n\nexport default {'), js);
    assert.ok(js.trimEnd().endsWith("};"), js);
    assert.equal(toJs('import type { A } from "x";\nconst a: A = { b: 1 } as const;\nexport default a satisfies A;'), "const a = { b: 1 };\nexport default a;");
    const { json } = themeForms(THEME, join(REPO, "packages"));
    assert.ok(json.startsWith('{\n  "format": 2,\n  "colors"'), json);
    assert.ok(json.includes('"paddingBlock": "{layout.spacing.xs}"'), json); // a bare ref is the string form
    assert.ok(!json.includes('"ref": "layout.spacing.xs"'), json);
    const mod = themeForms('import { ref, alpha } from "@refractkit/core";\nexport default { colors: { brand: "#6d28d9", a: alpha("colors.brand", 0.5), b: ref("colors.brand") } };', join(REPO, "packages")).json;
    assert.match(mod, /"b": "\{colors\.brand\}"/);
    assert.match(mod, /"ref": "colors\.brand",\n\s+"modifiers": \[\{ "alpha": 0.5 \}\]/); // a derivation keeps the object form
    // an object with two or more nested values breaks; one with leaves only stays on a line
    assert.match(themeForms('export default { colors: { brand: { ladder: "#6d28d9" }, surface: ["#ffffff", "#111827"] } };', join(REPO, "packages")).json, /"colors": \{\n {4}"brand": \{ "ladder": "#6d28d9" \},\n {4}"surface": \["#ffffff", "#111827"\]\n {2}\}/);
  });

  it("a form that builds differently from the TS form fails with kind forms", () => {
    // the stack names the file the theme runs from: theme.ts for the TS form, theme.js for the JS form
    const src = THEME.replace('ladder: "#6d28d9"', 'ladder: new Error().stack.includes("theme.ts") ? "#6d28d9" : "#166534"');
    const r = check({ "start/a.md": "# A\n\n" + fence("ts theme", src) });
    assert.ok(r.lines.some((l) => l.startsWith("docs/start/a.md:3  forms  ")), r.out);
    assert.equal(r.code, 1);
  });

  it("a theme that cannot be written as JSON fails with kind forms, naming the reason", () => {
    const src = THEME.replace("colors:", "tag: () => 1,\n  colors:");
    const r = check({ "start/a.md": "# A\n\n" + fence("ts theme", src) });
    assert.ok(r.lines.some((l) => /^docs\/start\/a\.md:3 {2}forms {2}the JSON form cannot be made: .*function/.test(l)), r.out);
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

  // a theme page with its levels table
  const TABLE = (...ids) => "| Level | For | You get |\n| --- | --- | --- |\n" + ids.map((x) => `| [${x}](#${x.toLowerCase()}) | someone | something |`).join("\n") + "\n\n";
  const themePage = (body, table = TABLE("Start", "Team")) => ({ "theme/a.md": `# A\n\n${table}${body}` });

  it("a level marker: a known level, personas 1 to 6, a ## heading right after it", () => {
    const ok = check(themePage("<!-- level: start personas=1 -->\n## Start\n\ntext\n\n<!-- level: team personas=3,4 -->\n## Team\n"));
    assert.equal(ok.code, 0, ok.out);
    const bad = (marker, rest = "## Start\n") => check({ "start/a.md": `# A\n\n${marker}\n${rest}` });
    const level = bad("<!-- level: begin personas=1 -->");
    assert.ok(failureAt(level, "docs/start/a.md", 3, "level") && level.out.includes('"begin" is not a level'), level.out);
    const persona = bad("<!-- level: start personas=1,7 -->");
    assert.ok(failureAt(persona, "docs/start/a.md", 3, "level") && persona.out.includes("from 1 to 6"), persona.out);
    assert.ok(failureAt(bad("<!-- level: start personas=0 -->"), "docs/start/a.md", 3, "level"));
    assert.ok(failureAt(bad("<!-- level: start -->"), "docs/start/a.md", 3, "level"), "no personas");
    const noHeading = bad("<!-- level: start personas=1 -->", "\n## Start\n");
    assert.ok(failureAt(noHeading, "docs/start/a.md", 3, "level") && noHeading.out.includes("right before a ## heading"), noHeading.out);
    assert.ok(failureAt(bad("<!-- level: start personas=1 -->", "text, not a heading\n"), "docs/start/a.md", 3, "level"));
    const twice = check({ "start/a.md": "# A\n\n<!-- level: start personas=1 -->\n## Start\n\n<!-- level: start personas=2 -->\n## Again\n" });
    assert.ok(failureAt(twice, "docs/start/a.md", 6, "level") && twice.out.includes("already marked"), twice.out);
    const caps = bad("<!-- Level: start personas=1 -->");
    assert.ok(failureAt(caps, "docs/start/a.md", 3, "level") && caps.out.includes("write the marker exactly"), caps.out);
    // a marker inside a code block is text
    assert.equal(check({ "start/a.md": "# A\n\n" + fence("md", "<!-- level: nope personas=9 -->") }).code, 0);
  });

  it("a theme page: a look-alike comment, an unmarked level heading, no start, a wrong order, a table that differs", () => {
    const lookalike = check(themePage("<!-- level: start personas=1 -->\n## Start\n\ntext <!-- Level : team --> text\n\n<!-- level: team personas=3 -->\n## Team\n"));
    assert.ok(lookalike.out.includes("looks like a level marker"), lookalike.out);
    const unmarked = check(themePage("<!-- level: start personas=1 -->\n## Start\n\n## Team\n"));
    assert.ok(unmarked.out.includes('the "Team" heading has no level marker'), unmarked.out);
    const noStart = check(themePage("<!-- level: team personas=3 -->\n## Team\n", TABLE("Team")));
    assert.ok(noStart.out.includes("needs a start level"), noStart.out);
    const order = check(themePage("<!-- level: team personas=3 -->\n## Team\n\n<!-- level: start personas=1 -->\n## Start\n", TABLE("Team", "Start")));
    assert.ok(order.out.includes("write them as start, team"), order.out);
    const table = check(themePage("<!-- level: start personas=1 -->\n## Start\n\n<!-- level: team personas=3 -->\n## Team\n", TABLE("Start", "Advanced")));
    assert.ok(table.out.includes("the levels table lists [start, advanced] but the page marks [start, team]"), table.out);
    const none = check(themePage("<!-- level: start personas=1 -->\n## Start\n", ""));
    assert.ok(none.out.includes("levels table lists []"), none.out);
    // the theme index is exempt, and so are pages of other folders
    assert.equal(check({ "theme/README.md": "# Theme\n\n## Start\n" }).code, 0);
    assert.equal(check({ "start/a.md": "# A\n\n## Team\n" }).code, 0);
    // anatomy.md has no levels of its own: no start level or table is asked of it, a bad marker still fails
    assert.equal(check({ "theme/anatomy.md": "# Anatomy\n\n## Keys\n\n## Team\n" }).code, 0);
    assert.ok(check({ "theme/anatomy.md": "# Anatomy\n\n<!-- level: begin personas=1 -->\n## Start\n" }).out.includes('"begin" is not a level'));
  });

  it("a comment in a theme block that names a printed variable fails (kind comment-var)", () => {
    const bad = check({ "start/a.md": "# A\n\n" + fence("ts theme", THEME.replace("export default {", "export default {\n  // the size: --acme-text")) });
    assert.ok(failureAt(bad, "docs/start/a.md", 8, "comment-var"), bad.out);
    assert.equal(check({ "start/a.md": "# A\n\n" + fence("ts theme", THEME.replace("export default {", "export default {\n  // a plain comment, a dash -")) + "\nSay --acme-text in prose.\n" }).code, 0);
  });

  it("an internal reference on a page under docs/theme fails (kind public); plain words and other folders pass", () => {
    const leaks = ["Set by ADR 0002.", "See Q330 for why.", "R-CORE-2 says so.", "As question 149 says.", "After the review.", "In the record.", "A Fable pass.", "From decision 5.", "In step 52a.", "In step 130.", "In M1.T9.S28.", "This set is closed.", "An open point.", "ADR 0002 d9 says.", "Ask about Diffract."];
    for (const text of leaks) {
      const r = check({ "theme/README.md": `# A\n\n${text}\n` });
      assert.ok(failureAt(r, "docs/theme/README.md", 3, "public"), `${text}: ${r.out}`);
    }
    assert.ok(failureAt(check({ "theme/README.md": "# A\n\n" + fence("css", "a { color: red; } /* ADR 0002 d9 */") }), "docs/theme/README.md", 4, "public"), "inside a code block too");
    const fine = "Use this setting. A preview of shades 50 to 950, hex #d1bb99, spacing step 24, step 3 of 5. `Record<string, string>`. A table of records. A product review card. An open pointer. The d2 key. Dark in one place.";
    const ok = check({ "theme/README.md": `# A\n\n${fine}\n` });
    assert.equal(ok.code, 0, ok.out);
    assert.equal(check({ "start/a.md": "# A\n\nSet by ADR 0002, after the review.\n" }).code, 0, "only docs/theme is held to it");
  });

  it("a scss block compiles against the page's theme; a wrong name, a wrong message and a wrong compiled rule fail at their lines", () => {
    const theme = fence("ts theme", THEME);
    const use = '@use "refract/scss/api" as acme;\n';
    const good = check({
      "start/a.md": "# A\n\n" + theme +
        fence("scss", use + ".a { color: acme.$color-brand-600; @include acme.badge; }") +
        fence("scss", use + ".b { margin: acme.$spacing-xs; }") +
        fence("css compiled", ".b { margin: var(--acme-spacing-xs); }") +
        fence("scss fails", use + '.c { color: acme.token("colors.brnd"); }') +
        fence("txt", 'token(): unknown token "colors.brnd": "colors" has "brand".'),
    });
    assert.equal(good.code, 0, good.out);
    const page = "# A\n\n" + theme + fence("scss", use + ".a { @include acme.bagde; }");
    const at = page.split("\n").findIndex((l) => l.includes("bagde")) + 1;
    const wrong = check({ "start/a.md": page });
    assert.equal(wrong.code, 1, wrong.out);
    assert.ok(failureAt(wrong, "docs/start/a.md", at, "scss"), wrong.out);
    assert.match(wrong.out, /Undefined mixin/);
    const bad = check({
      "start/a.md": "# A\n\n" + theme +
        fence("scss", use + ".b { margin: acme.$spacing-xs; }") +
        fence("css compiled", "@media (width >= 768px) { .b { margin: var(--acme-spacing-xs); } }") +
        fence("scss fails", use + '.c { color: acme.token("colors.brnd"); }') +
        fence("txt", "token(): something else.") +
        fence("scss fails", use + ".d { color: red; }") +
        fence("txt", "nothing"),
    });
    assert.equal(bad.code, 1);
    for (const kind of ["output", "message", "fails"]) assert.ok(bad.lines.some((l) => l.includes(`  ${kind}  `)), `${kind}: ${bad.out}`);
    const alone = check({ "start/a.md": "# A\n\n" + fence("scss", ".a { color: red; }") });
    assert.ok(failureAt(alone, "docs/start/a.md", 3, "scss"), alone.out);
  });

  it("a tsx block on the styled modules is checked with React's and styled-components' own types: a wrong prop or value fails at its line", () => {
    const theme = fence("ts theme", THEME);
    const use = 'import { styled } from "styled-components";\nimport { Badge, GlobalStyle, vars } from "@refract-theme/styled";\n';
    const good = check({ "start/a.md": "# A\n\n" + theme + fence("tsx", use + "const Card = styled.div`padding: ${vars.layout.spacing.sm};`;\nexport const App = () => (\n  <Card>\n    <GlobalStyle />\n    <Badge title=\"new\">New</Badge>\n  </Card>\n);") });
    assert.equal(good.code, 0, good.out);
    for (const [line, code] of [['<Badge kind="soft">New</Badge>', "TS2769"], ['<Badge titel="new">New</Badge>', "TS2769"], ['<div titel="new">New</div>', "TS2322"]]) {
      const page = "# A\n\n" + theme + fence("tsx", use + "export const App = () => (\n  " + line + "\n);");
      const at = page.split("\n").findIndex((l) => l.includes(line)) + 1;
      const wrong = check({ "start/a.md": page });
      assert.equal(wrong.code, 1, wrong.out);
      assert.ok(failureAt(wrong, "docs/start/a.md", at, "type") && wrong.out.includes(code), `${line}: ${wrong.out}`);
    }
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
    for (const f of ["refract/dist/cli/bin.cjs", "refract/dist/config.cjs", "refract-css/dist/index.cjs"]) put(f);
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

  describe("config tables (step 267)", () => {
    const gen = (root, ...flags) => spawnSync(process.execPath, [join(REPO, "scripts", "config-docs.mjs"), "--root", root, ...flags], { encoding: "utf8" });
    const markers = (names) => names.map((n) => `<!-- config-docs: ${n} -->\n<!-- /config-docs -->\n`).join("\n");
    const CONFIG = ["top", "entry", "budget", "shared", "adapters", "adapter:css", "adapter:scss", "adapter:styled-components", "adapter:json", "adapter:dtcg"];
    /** A temp docs folder holding reference/config.md with the given markers, empty. */
    const fixture = (names = CONFIG) => {
      const root = mkdtempSync(join(tmpdir(), "config-docs-test-"));
      made.push(root);
      mkdirSync(join(root, "docs", "reference"), { recursive: true });
      writeFileSync(join(root, "docs", "reference", "config.md"), `# Config\n\n${markers(names)}`);
      return root;
    };

    it("empty tables fail docs:check as drift; the generator writes them and the check then passes", () => {
      const root = fixture();
      const before = spawnSync(process.execPath, [join(REPO, "scripts", "docs-check.mjs"), "--root", root], { encoding: "utf8" });
      assert.equal(before.status, 1, before.stdout);
      assert.match(before.stdout, /docs\/reference\/config\.md:\d+  config  the "top" table is not what the config's source says: run pnpm docs:config/);
      const wrote = gen(root);
      assert.equal(wrote.status, 0, wrote.stdout + wrote.stderr);
      const after = spawnSync(process.execPath, [join(REPO, "scripts", "docs-check.mjs"), "--root", root], { encoding: "utf8" });
      assert.equal(after.status, 0, after.stdout);
      assert.equal(gen(root, "--check").status, 0);
    });

    it("a table edited by hand fails the check, naming it; writing again restores it", () => {
      const root = fixture();
      gen(root);
      const file = join(root, "docs", "reference", "config.md");
      const text = readFileSync(file, "utf8");
      writeFileSync(file, text.replace("| `strictTokens` | `boolean` | `true` |", "| `strictTokens` | `boolean` | `false` |"));
      const r = gen(root, "--check");
      assert.equal(r.status, 1);
      assert.match(r.stdout, /config\.md:\d+  config  the "top" table is not what the config's source says/);
      assert.equal(r.stdout.split("\n").filter(Boolean).length, 1, "only the edited table is named");
      gen(root);
      assert.equal(readFileSync(file, "utf8"), text);
    });

    it("the generated tables say what the source says: every key, the not-built marks, the defaults", async () => {
      const { buildTables } = await import(pathToFileURL(join(REPO, "scripts", "config-docs.mjs")).href);
      const t = await buildTables();
      const lists = readFileSync(join(REPO, "packages", "refract", "src", "core", "config", "adapters.ts"), "utf8");
      assert.ok(lists.includes("json: [...EVERY"), "the source still lists the json adapter");
      for (const key of ["files", "values", "sourceMap", "forcedColors", "readable", "shadow", "prefix", "derivations", "tokens"]) assert.ok(t["adapter:css"].includes(`| \`${key}\` |`), `css option ${key}`);
      for (const key of ["meta", "modes"]) assert.ok(t["adapter:json"].includes(`| \`${key}\` |`), `json option ${key}`);
      for (const key of ["partial", "profile"]) assert.ok(t["adapter:dtcg"].includes(`| \`${key}\` |`), `dtcg option ${key}`);
      for (const key of ["use", "name", "theme", "out", "skip", "minify", "banner"]) assert.ok(t.shared.includes(`| \`${key}\` |`), `shared key ${key}`);
      assert.match(t.top, /\| `out` \| `string` \| `"refract"` \|/);
      assert.match(t.top, /\| `adapters` \|.*\| `\[\{ use: "css" \}\]` \|/);
      assert.match(t["adapter:css"], /\| `sourceMap` \| `boolean` \| `false` \|.*skipped with a warning, an error with `--strict`/);
      assert.match(t["adapter:css"], /\| `values` .*`"baked"` and its object form.*the instance prints nothing \(`adapter\.not-yet`\)/);
      assert.match(t.top, /\| `root` \| `string` \| `":root"` \| [^|]*:host for shadow DOM/);
      assert.match(t["adapter:css"], /\| `shadow` .*`"isolated"`/);
      assert.match(t.adapters, /\| `styled-components` \| built \| `@refractkit\/styled-components` \|/);
      assert.match(t.adapters, /\| `react-native` \| no: a later 0\.2 release \|/);
      assert.match(t.adapters, /\| `scss` \| built \| `@refractkit\/scss` \|/);
      assert.match(t.adapters, /\| `css` \| built \| `@refractkit\/css` \|/);
      assert.ok(!/\|\s*\|\s*\|/.test(t.top), "no empty cell");
    });

    it("a changed default or a new not-yet row in the source fails the generator instead of passing quietly", () => {
      const core = join(REPO, "packages", "refract", "src", "core");
      const copy = () => {
        const d = mkdtempSync(join(tmpdir(), "config-docs-core-"));
        made.push(d);
        cpSync(join(core, "config"), join(d, "config"), { recursive: true });
        cpSync(join(core, "messages"), join(d, "messages"), { recursive: true });
        return d;
      };
      const run = (d) => spawnSync(process.execPath, [join(REPO, "scripts", "config-docs.mjs"), "--check", "--root", fixture()], { encoding: "utf8", env: { ...process.env, CONFIG_DOCS_CORE: d } });
      const ok = run(copy());
      assert.match(ok.stdout, /config {2}the "top" table/, "the copy builds tables (the fixture's are empty)");
      const defaults = copy();
      const f = join(defaults, "config", "defaults.ts");
      writeFileSync(f, readFileSync(f, "utf8").replace('out: "refract"', 'out: "dist"'));
      const changed = run(defaults);
      assert.notEqual(changed.status, 0);
      assert.match(changed.stderr, /docs\.ts says the default of out is "refract", CONFIG_DEFAULTS says "dist"/);
      const rows = copy();
      const g = join(rows, "messages", "not-yet.ts");
      writeFileSync(g, readFileSync(g, "utf8").replace("  sourceMap: {", '  newThing: { feature: "a new thing", milestone: "M9" },\n  sourceMap: {'));
      const added = run(rows);
      assert.notEqual(added.status, 0);
      assert.match(added.stderr, /not-yet\.ts row newThing has no mark in a config table/);
    });

    it("a marker that names no table fails; a page without markers is not checked", () => {
      const root = fixture(["top", "nope"]);
      assert.match(gen(root, "--check").stdout, /names no table/);
      const none = mkdtempSync(join(tmpdir(), "config-docs-test-"));
      made.push(none);
      mkdirSync(join(none, "docs", "reference"), { recursive: true });
      writeFileSync(join(none, "docs", "reference", "cli.md"), "# CLI\n");
      assert.equal(gen(none, "--check").status, 0);
    });
  });
});

describe("docs:check page template and previews (step 270)", () => {
  const SIMPLE = 'export default { colors: { brand: { ladder: "#6d28d9" } } };';
  const THEMEBLOCK = fence("ts theme", `import type { RawThemeInput } from "@refractkit/core";\n\nexport default {\n  colors: { brand: { ladder: "#6d28d9" } },\n} satisfies RawThemeInput;`);
  const BAD = 'export default { colors: { brand: "6d28d9" } };';
  const CONCEPT = (over = {}) => {
    const parts = {
      head: "# Page\n<!-- template: concept -->\n\nWhat it is, in one line.\n\nWhy it matters, in one sentence.\n\n",
      example: "## Quick start\n\n" + THEMEBLOCK + "\n" + fence("txt preview=swatches", "--acme-color-brand-*") + "\n",
      glance: "## At a glance\n\n| You write | You get | Level |\n| --- | --- | --- |\n| `a` | [one](#part) | Start |\n| `b` | [two](#part) | Start |\n\n",
      part: "<!-- level: start personas=1 -->\n## Part\n\ntext\n\n",
      mistakes: "## Common mistakes\n\n### One\n\n" + fence("ts theme fails", BAD) + "\n" + fence("txt", 'theme.ts: error[shape.out-of-range] colors.brand: "6d28d9" is a hex colour without its #; write "#6d28d9"') + "\n### Two\n\n" + fence("ts theme fails", BAD) + "\n" + fence("txt", 'theme.ts: error[shape.out-of-range] colors.brand: "6d28d9" is a hex colour without its #; write "#6d28d9"') + "\n",
      related: "## Next steps\n\n- [A](a.md): why go to A.\n- [B](a.md): why go to B.\n\n### Reference\n\n- [C](a.md): what C holds.\n",
      ...over,
    };
    return { "start/page.md": Object.values(parts).join(""), "start/a.md": "# A\n" };
  };
  it("a page that follows the template passes; a page that does not declare one is not checked", () => {
    const r = check(CONCEPT());
    assert.equal(r.code, 0, r.out);
    assert.equal(check({ "start/page.md": "# Page\n\ntext\n" }).code, 0);
  });
  it("a concept page needs why, an example above the fold, a preview, at a glance, 2 to 4 checked mistakes and next steps", () => {
    const miss = (over, text) => { const r = check(CONCEPT(over)); assert.equal(r.code, 1, text); assert.ok(r.lines.some((l) => l.includes("  template  ") && l.includes(text)), `${text}\n${r.out}`); };
    miss({ head: "# Page\n<!-- template: concept -->\n\nWhat it is.\n\n" }, "opens with what it is");
    miss({ glance: "" }, "At a glance");
    miss({ glance: "## At a glance\n\n| You write | You get | Level |\n| --- | --- | --- |\n| `a` | [one](#nowhere) | Start |\n| `b` | [two](#nowhere) | Start |\n\n" }, "#nowhere");
    miss({ example: "## Quick start\n\n" + THEMEBLOCK + "\n" }, "rendered preview");
    miss({ mistakes: "" }, "Common mistakes");
    // the intro ends at the first code block: a why paragraph after it does not count
    miss({ head: "# Page\n<!-- template: concept -->\n\nWhat it is.\n\n", example: "## Quick start\n\n" + THEMEBLOCK + "\nWhy it matters, after the example.\n\n" + fence("txt preview=swatches", "--acme-color-brand-*") + "\n" }, "opens with what it is");
    miss({ glance: "## At a glance\n\n| You write | You get |\n| --- | --- |\n| `a` | [one](#part) |\n| `b` | [two](#part) |\n\n" }, "Level column");
    miss({ glance: "## At a glance\n\n| You write | You get | Level |\n| --- | --- | --- |\n| `a` | [one](#part) | Expert |\n| `b` | [two](#part) | Start |\n\n" }, "not a level");
    miss({ related: "## Next steps\n\n- [A](a.md): why.\n" }, "Next steps lists 2 to 4 pages");
    miss({ related: "## Next steps\n\n- [A](a.md)\n- [B](a.md): why.\n" }, "one sentence");
    miss({ related: "## Next steps\n\n- [A](a.md): why.\n- [B](a.md): why.\n\n### Reference\n\n- [C](a.md)\n" }, "one sentence");
    miss({ related: "## Next steps\n\n- [A](a.md): why.\n- [B](a.md): why.\n\n**Next:** [A](a.md)\n" }, "no **Next:** line");
    miss({ related: "" }, "Next steps");
  });
  it("a concept page is by feature: Quick start first, a level badge on each feature, no heading per reader level", () => {
    const miss = (over, text) => { const r = check(CONCEPT(over)); assert.equal(r.code, 1, text); assert.ok(r.lines.some((l) => l.includes("  template  ") && l.includes(text)), `${text}\n${r.out}`); };
    const ex = "## Quick start\n\n" + THEMEBLOCK + "\n" + fence("txt preview=swatches", "--acme-color-brand-*") + "\n";
    miss({ example: ex.replace("## Quick start", "## Smallest example") }, "first ## heading is \"Quick start\"");
    miss({ part: "## Part\n\ntext\n\n" }, 'the feature section "Part" has no level badge');
    miss({ part: "" }, "at least one feature section");
    miss({ part: "<!-- level: start personas=1 -->\n## Start\n\ntext\n\n" }, "groups a page by reader level");
    miss({ part: "<!-- level: start personas=1 -->\n## Part\n\ntext\n\n<!-- level: start personas=1 -->\n## Unlisted\n\ntext\n\n" }, 'the feature "Unlisted" is in no At a glance row');
    miss({ part: "<!-- level: start personas=1 -->\n## More\n\ntext\n\n" }, "move each item into the feature it belongs to");
    // a task heading counts as the link to its feature; more than six features with no ### tasks is a page grouped by level
    const six = Array.from({ length: 7 }, (_, i) => `<!-- level: start personas=1 -->\n## F${i}\n\ntext\n\n`).join("");
    const sixGlance = "## At a glance\n\n| You write | You get | Level |\n| --- | --- | --- |\n" + Array.from({ length: 7 }, (_, i) => `| \`a${i}\` | [one](#f${i}) | Start |`).join("\n") + "\n\n";
    miss({ part: six, glance: sixGlance }, "none has ### tasks");
    const tasks = check(CONCEPT({ part: six.replace("## F0\n\ntext", "## F0\n\n### A task\n\ntext"), glance: sixGlance }));
    assert.equal(tasks.code, 0, tasks.out);
    const viaTask = check(CONCEPT({ part: "<!-- level: start personas=1 -->\n## Part\n\n### Do a thing\n\ntext\n\n", glance: "## At a glance\n\n| You write | You get | Level |\n| --- | --- | --- |\n| `a` | [one](#do-a-thing) | Start |\n| `b` | [two](#do-a-thing) | Start |\n\n" }));
    assert.equal(viaTask.code, 0, viaTask.out);
    // the same level may mark several features
    const many = check(CONCEPT({ part: "<!-- level: start personas=1 -->\n## Part\n\ntext\n\n<!-- level: start personas=1 -->\n## Two\n\ntext\n\n", glance: "## At a glance\n\n| You write | You get | Level |\n| --- | --- | --- |\n| `a` | [one](#part) | Start |\n| `b` | [two](#two) | Start |\n\n" }));
    assert.equal(many.code, 0, many.out);
  });
  it("a reference page needs a purpose line, a key table, a task table that links its entries and Next steps", () => {
    const REF = (over = {}) => ({
      "reference/r.md": Object.values({
        head: "# R\n<!-- template: reference -->\n\nWhat it holds.\n\n" + fence("txt", "r --x") + "\n",
        table: "| Key | What |\n| --- | --- |\n| `x` | [x](#x) |\n\n",
        task: "## Find it by task\n\n| You want to | Entry |\n| --- | --- |\n| do x | [x](#x) |\n| do y | [y](#x) |\n\n",
        entry: "## x\n\ntext\n\n",
        next: "## Next steps\n\n- [A](../start/a.md): why go to A.\n- [B](../start/a.md): why go to B.\n",
        ...over,
      }).join(""),
      "start/a.md": "# A\n",
    });
    assert.equal(check(REF()).code, 0, check(REF()).out);
    const miss = (over, text) => { const r = check(REF(over)); assert.equal(r.code, 1, text); assert.ok(r.out.includes(text), `${text}\n${r.out}`); };
    miss({ task: "" }, "Find it by task");
    miss({ task: "## Find it by task\n\n| You want to | Entry |\n| --- | --- |\n| do x | nowhere |\n\n" }, "links each task");
    miss({ table: "" }, "key table");
    miss({ task: "## Find it by task\n\n| You want to | Entry |\n| --- | --- |\n| do x | [x](#x) |\n| do y | [y](#x) |\n| do z | nowhere |\n\n" }, "this row has no #anchor link");
    miss({ next: "" }, "ends with");
    miss({ next: "## Next steps\n\n- [A](../start/a.md): why.\n" }, "2 to 4 pages");
  });
  it("a reference page that ends in Common mistakes still needs its task table (no exemption)", () => {
    const r = check({ "reference/r.md": "# R\n<!-- template: reference -->\n\nWhat it holds.\n\n" + fence("txt", "r --x") + "\n| Key | What |\n| --- | --- |\n| `x` | [x](#x) |\n\n## x\n\ntext\n\n## Common mistakes\n\n### One\n\n## Next steps\n\n- [A](../start/a.md): why.\n- [B](../start/a.md): why.\n", "start/a.md": "# A\n" });
    assert.equal(r.code, 1);
    assert.ok(r.out.includes("Find it by task"), r.out);
  });
  const CFG = (adapters) => fence("ts config fails", `export default { adapters: ${adapters} };`);
  it("a guide has an opening, a code block above the fold, optional checked Common mistakes and Next steps; it needs no preview, At a glance or level", () => {
    const GUIDE = (over = {}) => ({
      "adapters/g.md": Object.values({
        head: "# G\n<!-- template: guide -->\n\nWhat it is, in one line.\n\nWhy it matters. A second sentence. A third one.\n\n",
        example: "## Quick start\n\n" + fence("sh", "refract build") + "\n",
        part: "## A part\n\ntext\n\n",
        mistakes: "## Common mistakes\n\n### One\n\n" + fence("txt", "error[x.y] a: b; c") + "\n",
        next: "## Next steps\n\n- [A](../start/a.md): why go to A.\n- [B](../start/a.md): why go to B.\n",
        ...over,
      }).join(""),
      "start/a.md": "# A\n",
    });
    const ok = check(GUIDE());
    assert.equal(ok.code, 0, ok.out);
    assert.equal(check(GUIDE({ mistakes: "" })).code, 0, "Common mistakes is optional in a guide");
    assert.equal(check(GUIDE({ part: "", example: fence("sh", "refract build") + "\n" })).code, 0, "a guide with no ## but Next steps passes");
    const miss = (over, text) => { const r = check(GUIDE(over)); assert.equal(r.code, 1, text); assert.ok(r.lines.some((l) => l.includes("  template  ") && l.includes(text)), `${text}\n${r.out}`); };
    miss({ head: "# G\n<!-- template: guide -->\n\nWhat it is.\n\n" }, "opens with what it is");
    miss({ example: "## Quick start\n\ntext only\n\n" }, "smallest example");
    miss({ example: "## A part\n\ntext\n\n## Quick start\n\n" + fence("sh", "x") + "\n" }, "Quick start is its first");
    miss({ mistakes: "## Common mistakes\n\n### One\n\nno message here\n\n### Two\n\n" + fence("txt", "m") + "\n" }, "shows its message in a ```txt block");
    miss({ next: "## Next steps\n\n- [A](../start/a.md): why.\n" }, "Next steps lists 2 to 4 pages");
    miss({ head: "# G\n<!-- template: nope -->\n\nx\n" }, "is not a template");
    miss({ part: "## A part\n\ntext\n\n## Quick start\n\n" + fence("sh", "x") + "\n" }, "Quick start is its first");
    miss({ example: "## Quick start\n\ntext only\n\n", mistakes: "## Common mistakes\n\n### One\n\n" + fence("txt", "error[x.y] a: b; c") + "\n" }, "smallest example");
    miss({ part: "## Start\n\ntext\n\n" }, "name the feature (## Light and dark)");
    const cfgOnly = "## Common mistakes\n\n### One\n\n" + fence("txt", 'error[name.clash] adapters[1]: the adapter instance name "css" is used twice; give the second instance a `name`') + "\n";
    miss({ mistakes: cfgOnly }, "ts config fails <code>");
    const noDecl = check({ "adapters/x.md": "# X\n\ntext\n", "guides/y.md": "# Y\n\ntext\n" });
    assert.equal(noDecl.code, 1);
    assert.ok(noDecl.out.includes("docs/adapters/x.md:1  template  an adapter page or a guide declares a template") && noDecl.out.includes("docs/guides/y.md:1  template"), noDecl.out);
  });
  it("ts config fails <code>: the check must reject the config with that code, and the txt block must show the message", () => {
    const page = (cfg, msg) => ({ "start/c.md": "# C\n\n" + cfg + "\n" + (msg === undefined ? "" : fence("txt", msg)) });
    const clash = 'error[name.clash] adapters[1]: the adapter instance name "css" is used twice; give the second instance a `name` (also: adapters[0])';
    const good = check(page(fence("ts config fails name.clash", 'export default { adapters: ["css", { use: "css" }] };'), clash));
    assert.equal(good.code, 0, good.out);
    const accepted = check(page(fence("ts config fails name.clash", 'export default { adapters: ["css"] };'), clash));
    assert.equal(accepted.code, 1);
    assert.ok(accepted.out.includes("marked `fails` but the check accepts it"), accepted.out);
    const other = check(page(fence("ts config fails name.reserved", 'export default { adapters: ["css", { use: "css" }] };'), clash));
    assert.equal(other.code, 1);
    assert.ok(other.out.includes("the check prints name.clash"), other.out);
    const wrongText = check(page(fence("ts config fails name.clash", 'export default { adapters: ["css", { use: "css" }] };'), "error[name.clash] something else"));
    assert.equal(wrongText.code, 1);
    assert.ok(wrongText.out.includes("does not show what the check prints"), wrongText.out);
    const noMessage = check(page(fence("ts config fails name.clash", 'export default { adapters: ["css", { use: "css" }] };')));
    assert.equal(noMessage.code, 1);
    assert.ok(noMessage.out.includes("is followed by a txt block"), noMessage.out);
    const noTheme = check({ "start/t.md": "# T\n\n" + fence("ts theme fails", 'export default { colors: { brand: "6d28d9" } };') });
    assert.equal(noTheme.code, 1);
    assert.ok(noTheme.out.includes("is followed by a txt block"), noTheme.out);
    const notTxt = check(page(fence("ts config fails name.clash", 'export default { adapters: ["css", { use: "css" }] };') + "\n" + fence("sh", "x"), undefined));
    assert.equal(notTxt.code, 1);
    assert.ok(notTxt.out.includes("is followed by a txt block"), notTxt.out);
    const twoShown = check(page(fence("ts config fails name.clash", 'export default { adapters: ["css", { use: "css" }, { use: "css" }] };'), clash));
    assert.equal(twoShown.code, 1, "an error the txt block does not show fails");
    assert.ok(twoShown.out.includes("what the check prints"), twoShown.out);
    const noLoad = check(page(fence("ts config fails name.clash", "export default {{"), "x"));
    assert.equal(noLoad.code, 1);
    assert.ok(noLoad.out.includes("does not load"), noLoad.out);
    const near = check(page(fence("ts config fails clash", "export default {};"), "x"));
    assert.ok(near.out.includes("a code goes after `ts config fails`"), near.out);
    const noCode = check(page(fence("ts config fails", 'export default { adapters: [] };'), "x"));
    assert.equal(noCode.code, 1);
    assert.ok(noCode.out.includes("names the code the check prints"), noCode.out);
    const plain = check(page(fence("ts config", 'export default { adapters: ["css", { use: "css" }] };')));
    assert.equal(plain.code, 1, "a ts config block must pass the check");
    assert.ok(plain.out.includes("name.clash"), plain.out);
  });
  it("a callout is Note, Warning, Not built yet or Good to know", () => {
    const r = check(CONCEPT({ part: "<!-- level: start personas=1 -->\n## Part\n\n> **Tip:** text\n\n" }));
    assert.equal(r.code, 1);
    assert.ok(r.out.includes("callouts are Note, Warning, Not built yet or Good to know"), r.out);
    const g = check(CONCEPT({ part: "<!-- level: start personas=1 -->\n## Part\n\n> **Good to know:** text\n\n" }));
    assert.ok(!g.out.includes("callouts are"), g.out);
  });
  it("a fails block must fail the build, and its message block must show what the build prints", () => {
    const ok = check(CONCEPT({ mistakes: "## Common mistakes\n\n### One\n\n" + fence("ts theme fails", SIMPLE) + "\n" + fence("txt", "x") + "\n### Two\n\n" + fence("ts theme fails", BAD) + "\n" + fence("txt", "x") + "\n" }));
    assert.equal(ok.code, 1);
    assert.ok(ok.out.includes("marked `fails` but the build accepts it"), ok.out);
    assert.ok(ok.out.includes("does not show what the build prints"), ok.out);
  });
  it("preview grammar: html preview needs a theme block, preview=… a glob that matches a printed variable", () => {
    const noTheme = check({ "start/p.md": "# P\n\n" + fence("html preview", "<p>x</p>") });
    assert.equal(noTheme.code, 1);
    assert.ok(noTheme.out.includes("a preview needs a theme block"), noTheme.out);
    const glob = check({ "start/p.md": "# P\n\n" + THEMEBLOCK + "\n" + fence("txt preview=swatches", "--acme-color-nothing-*") });
    assert.equal(glob.code, 1);
    assert.ok(glob.out.includes("matches no variable"), glob.out);
    const wrong = check({ "start/p.md": "# P\n\n" + fence("css preview", "a{}") });
    assert.equal(wrong.code, 1);
    assert.ok(wrong.out.includes("preview goes on an html block"), wrong.out);
    const caption = check({ "start/p.md": "# P\n\n" + THEMEBLOCK + "\n" + fence('txt preview=swatches caption="the ladder, 50 to 950"', "--acme-color-brand-*") });
    assert.equal(caption.code, 0, caption.out);
    const stray = check({ "start/p.md": "# P\n\n" + fence('css caption="x"', "a{}") });
    assert.equal(stray.code, 1);
    assert.ok(stray.out.includes("caption= goes on a preview block"), stray.out);
    const good = check({ "start/p.md": "# P\n\n" + THEMEBLOCK + "\n" + fence("txt preview=swatches", "--acme-color-brand-*") });
    assert.equal(good.code, 0, good.out);
  });
});

describe("values (step 282)", () => {
  const valuesGen = (root, ...flags) => spawnSync(process.execPath, [join(REPO, "scripts", "values-docs.mjs"), "--root", root, ...flags], { encoding: "utf8" });
  const VALUES_PAGE_SRC = join(REPO, "docs", "reference", "values.md");
  const MARKS = "# Values\n\n<!-- values-docs: index -->\n<!-- /values-docs -->\n\n<!-- values-docs: entries -->\n<!-- /values-docs -->\n\n<!-- values-docs: apply -->\n<!-- /values-docs -->\n\n<!-- values-docs: pseudo -->\n<!-- /values-docs -->\n";
  /** A temp docs folder with the Values page (empty blocks) and the given pages. */
  const root = (pages = {}, values = MARKS) => {
    const r = mkdtempSync(join(tmpdir(), "values-docs-test-"));
    made.push(r);
    for (const [path, text] of Object.entries({ "reference/values.md": values, ...pages })) {
      mkdirSync(dirname(join(r, "docs", path)), { recursive: true });
      writeFileSync(join(r, "docs", path), text);
    }
    return r;
  };
  // the fixtures hold the Values page, which links the theme pages that are not in a fixture: only the lines of kind `values` (and the skip list) are read
  const run = (r) => {
    const x = spawnSync(process.execPath, [join(REPO, "scripts", "docs-check.mjs"), "--root", r], { encoding: "utf8" });
    const lines = x.stdout.split("\n").filter((l) => /  (values|skipped|skip)  /.test(l));
    return { status: lines.filter((l) => /  (values|skip)  /.test(l)).length > 0 ? 1 : 0, stdout: lines.join("\n"), all: x.stdout };
  };
  /** The Values page as the generator writes it, to put in a fixture so the rule is tested alone. */
  const written = () => {
    const r = root();
    valuesGen(r);
    return readFileSync(join(r, "docs", "reference", "values.md"), "utf8");
  };
  const PAGE = (body) => `# Page\n\n${body}\n`;
  const THEME_SCALE = fence("ts theme", 'export default { typography: { fontSize: { base: 16, scale: "golden" } } };');

  it("empty blocks fail docs:check as drift (kind values); the generator writes them and the check then passes", () => {
    const r = root();
    const before = run(r);
    assert.equal(before.status, 1, before.stdout);
    assert.match(before.stdout, /docs\/reference\/values\.md:\d+  values  the "index" block is not what the schema and values-docs\.ts say: run pnpm docs:values/);
    const wrote = valuesGen(r);
    assert.equal(wrote.status, 0, wrote.stdout + wrote.stderr);
    assert.equal(run(r).status, 0, run(r).stdout);
    assert.equal(valuesGen(r, "--check").status, 0);
  });

  it("the page says what the library says: the named ratios with their numbers, the state names, an anchor per key", async () => {
    const text = written();
    // the numbers are the library's own table, read from its source
    const source = readFileSync(join(REPO, "packages", "refract", "src", "core", "generators", "scale-ratios.ts"), "utf8");
    const table = /export const SCALE_RATIOS = \{([^}]*)\}/.exec(source)[1];
    const ratios = [...table.matchAll(/"?([a-z-]+)"?: ([\d.]+)/g)];
    assert.equal(ratios.length, 8);
    for (const [, name, ratio] of ratios) assert.match(text, new RegExp(`\\| \`"${name}"\` \\| \`${ratio}\` \\|`), `${name} is ${ratio}`);
    assert.match(text, /29 state names/, "the state names are counted from the core list");
    assert.match(text, /<a id="values-typography-fontSize-scale"><\/a>/);
    assert.match(text, /<a id="values-layout-spacing-scale"><\/a>/, "every key of a set has its anchor");
    for (const a of ["values-colors-harmony", "values-globals-reset", "values-states-names", "values-cli-check-list", "values-strategy"]) assert.ok(text.includes(`<a id="${a}"></a>`), a);
  });

  it("a value the schema gains with no text, and a text for a value that is gone, fail the generator with what to write", () => {
    const copy = () => {
      const d = mkdtempSync(join(tmpdir(), "values-docs-pkg-"));
      made.push(d);
      cpSync(join(REPO, "packages", "refract", "src"), join(d, "src"), { recursive: true });
      cpSync(join(REPO, "packages", "refract", "schema"), join(d, "schema"), { recursive: true });
      return d;
    };
    const go = (d) => spawnSync(process.execPath, [join(REPO, "scripts", "values-docs.mjs"), "--check", "--root", root()], { encoding: "utf8", env: { ...process.env, VALUES_DOCS_CORE: d } });
    assert.match(go(copy()).stdout, /values {2}the "index" block/, "the copy builds the page (the fixture's blocks are empty)");
    const added = copy();
    const g = join(added, "src", "core", "generators", "scale-ratios.ts");
    writeFileSync(g, readFileSync(g, "utf8").replace("  golden: 1.618,", "  golden: 1.618,\n  octave: 2,"));
    const out = mkdtempSync(join(tmpdir(), "values-docs-out-"));
    made.push(out);
    mkdirSync(join(out, "docs", "reference"), { recursive: true });
    writeFileSync(join(out, "docs", "reference", "values.md"), MARKS);
    const w = spawnSync(process.execPath, [join(REPO, "scripts", "values-docs.mjs"), "--root", out], { encoding: "utf8", env: { ...process.env, VALUES_DOCS_CORE: added } });
    assert.equal(w.status, 0, w.stdout + w.stderr);
    assert.match(readFileSync(join(out, "docs", "reference", "values.md"), "utf8"), /\| `"octave"` \| `2` \|/, "a ratio the generator gains is on the page with its number, from the source");
    const gone = copy();
    const d = join(gone, "src", "core", "schema", "values-docs.ts");
    writeFileSync(d, readFileSync(d, "utf8").replace('rem: "media queries print their widths in rem (16 px to the unit)",', 'rem: "media queries print their widths in rem (16 px to the unit)",\n      pt: "a unit the schema does not have",'));
    const b = go(gone);
    assert.match(b.stdout, /queryUnit.*is not in the schema with the values/, b.stdout);
  });

  it("a set of values of the schema that no entry covers fails, naming its keys", () => {
    const d = mkdtempSync(join(tmpdir(), "values-docs-pkg-"));
    made.push(d);
    cpSync(join(REPO, "packages", "refract", "src"), join(d, "src"), { recursive: true });
    cpSync(join(REPO, "packages", "refract", "schema"), join(d, "schema"), { recursive: true });
    const f = join(d, "src", "core", "schema", "values-docs.ts");
    const text = readFileSync(f, "utf8");
    const cut = text.indexOf('  {\n    name: "containers.type"');
    assert.ok(cut > 0);
    const end = text.indexOf("\n  },\n", cut) + 6;
    writeFileSync(f, text.slice(0, cut) + text.slice(end));
    const r = spawnSync(process.execPath, [join(REPO, "scripts", "values-docs.mjs"), "--check", "--root", root()], { encoding: "utf8", env: { ...process.env, VALUES_DOCS_CORE: d } });
    assert.match(r.stdout, /the schema has a key with the fixed values inline-size \| size \(containers\.type\) and values-docs\.ts has no entry for it/, r.stdout);
  });

  it("the generator names what drifts by path: a key left out of an entry, an object-form key not in the schema, a CLI word that changed", () => {
    const copy = () => {
      const d = mkdtempSync(join(tmpdir(), "values-docs-pkg-"));
      made.push(d);
      cpSync(join(REPO, "packages", "refract", "src"), join(d, "src"), { recursive: true });
      cpSync(join(REPO, "packages", "refract", "schema"), join(d, "schema"), { recursive: true });
      return d;
    };
    const go = (d) => spawnSync(process.execPath, [join(REPO, "scripts", "values-docs.mjs"), "--check", "--root", root()], { encoding: "utf8", env: { ...process.env, VALUES_DOCS_CORE: d } }).stdout;
    const edit = (d, file, from, to) => {
      const f = join(d, "src", ...file.split("/"));
      const t = readFileSync(f, "utf8");
      assert.ok(t.includes(from), from);
      writeFileSync(f, t.replace(from, to));
    };
    const keyLeft = copy();
    edit(keyLeft, "core/schema/values-docs.ts", '"typography.fontSize.fluid.follow", "<group>.<slot>.fluid.follow"', '"typography.fontSize.fluid.follow"');
    assert.match(go(keyLeft), /"fluid\.follow" does not list the keys .*layout\.spacing/, "a key that takes a described set is named");
    const field = copy();
    edit(field, "core/schema/values-docs.ts", '      { key: "precision",', '      { key: "gone", takes: "x", text: "y" },\n      { key: "precision",');
    assert.match(go(field), /"scale": fields lists .*gone.* and the schema's object form/);
    const cli = copy();
    edit(cli, "cli/init.ts", '  json: "@refractkit/json",', '  json: "@refractkit/json",\n  swift: "@refractkit/swift",');
    assert.match(go(cli), /--adapter lists css, scss, styled-components, json, dtcg and refract init has css, json, swift, scss, styled-components, dtcg/);
    const use = copy();
    edit(use, "core/schema/values-docs.ts", '      kotlin: "Kotlin constants",\n', "");
    assert.match(go(use), /config's JSON Schema has adapters.* kotlin/);
  });

  describe("a page that writes a named value", () => {
    it("in a theme block, with no list and no link, fails at the line; with the link, or with the values listed, it passes", () => {
      const values = written();
      const bad = run(root({ "theme/page.md": PAGE(THEME_SCALE) }, values));
      assert.equal(bad.status, 1, bad.stdout);
      assert.match(bad.stdout, /docs\/theme\/page\.md:\d+  values  the block writes scale: "golden" and writes a value of typography\.fontSize\.scale/);
      const linked = run(root({ "theme/page.md": PAGE(`${THEME_SCALE}\nThe ratios are in [Values](../reference/values.md#values-typography-fontSize-scale).`) }, values));
      assert.equal(linked.status, 0, linked.stdout);
      const names = ["minor-second", "major-second", "minor-third", "major-third", "perfect-fourth", "augmented-fourth", "perfect-fifth", "golden"].map((n) => `\`"${n}"\``).join(", ");
      const listed = run(root({ "theme/page.md": PAGE(`${THEME_SCALE}\nThe ratios are ${names}.`) }, values));
      assert.equal(listed.status, 0, listed.stdout);
      const partial = run(root({ "theme/page.md": PAGE(`${THEME_SCALE}\nThe ratios are \`"golden"\` and \`"minor-third"\`.`) }, values));
      assert.equal(partial.status, 1, "a list of some of the values is not the list");
    });

    it("in inline code, by the key's name: `scale: \"golden\"` fails, a value of another key or a value the key does not take does not", () => {
      const values = written();
      const bad = run(root({ "theme/page.md": PAGE('Write `scale: "golden"` for a wide ratio.') }, values));
      assert.equal(bad.status, 1, bad.stdout);
      assert.match(bad.stdout, /docs\/theme\/page\.md:3  values  `scale: "golden"` writes a value of typography\.fontSize\.scale/);
      const ok = run(root({ "theme/page.md": PAGE('Write `scale: 1.2`, `scale: "huge"` or `display: "flex"`; `fontWeight: 600` too.') }, values));
      assert.equal(ok.status, 0, ok.stdout);
    });

    it("a value of a CSS property in a css block is not a theme key; a `ts theme fails` block and a skipped block are not read", () => {
      const values = written();
      const css = fence("ts theme", 'export default { components: { box: { parts: { root: { css: { fontWeight: "bold", display: "block" } } } } } };');
      const r = run(root({ "theme/page.md": PAGE(css) }, values));
      assert.equal(r.status, 0, r.stdout);
      const skipped = `<!-- docs-check: skip not a whole theme -->\n${THEME_SCALE}`;
      const s = run(root({ "theme/page.md": PAGE(skipped) }, values));
      assert.equal(s.status, 0, s.stdout);
      assert.match(s.stdout, /skipped {2}not a whole theme/);
    });

    it("`values-ok <reason>` leaves a page out and lists the reason; with no reason it fails; the Values page and `format` are never flagged", () => {
      const values = written();
      const ok = run(root({ "theme/page.md": PAGE(`<!-- docs-check: values-ok the page quotes a 0.1 theme -->\n${THEME_SCALE}`) }, values));
      assert.equal(ok.status, 0, ok.stdout);
      assert.match(ok.stdout, /docs\/theme\/page\.md:3  skipped  values-ok: the page quotes a 0\.1 theme/);
      const bare = run(root({ "theme/page.md": PAGE(`<!-- docs-check: values-ok -->\n${THEME_SCALE}`) }, values));
      assert.equal(bare.status, 1);
      assert.match(bare.stdout, /a values-ok marker needs a reason/);
      const json = run(root({ "theme/page.md": PAGE(fence("json theme", '{ "format": 2 }')) }, values));
      assert.equal(json.status, 0, json.stdout);
    });

    it("a config block is read by its key path: `route: \"mode\"` under themes needs the link (two words are not listed by a mention)", () => {
      const values = written();
      const cfg = fence("ts config", 'export default { themes: [{ name: "a", theme: "./a.ts", route: "mode", selector: ".a" }] };');
      const bad = run(root({ "theme/page.md": PAGE(cfg) }, values));
      assert.match(bad.stdout, /docs\/theme\/page\.md:\d+  values  the block writes route: "mode" and writes a value of themes\.route/);
      const ok = run(root({ "theme/page.md": PAGE(`${cfg}\n\`route\` is [\`"island"\` or \`"mode"\`](../reference/values.md#values-themes-route).`) }, values));
      assert.equal(ok.status, 0, ok.stdout);
    });
    it("every family of writes is seen: env and state in a part's `when`, a state list, a brand's scale, a token under a mode, ratio on a length scale, a bind query", () => {
      const values = written();
      const cases = {
        env: ['export default { components: { b: { when: [{ if: { env: "print" }, css: { opacity: 1 } }] } } };', /writes env: "print"/],
        state: ['export default { components: { b: { when: [{ if: { state: "hover" }, css: { opacity: 1 } }] } } };', /writes state: "hover"/],
        states: ['export default { components: { b: { states: ["hover"] } } };', /writes states: "hover"/],
        brand: ['export default { brands: { b: { typography: { fontSize: { scale: "golden" } } } } };', /writes scale: "golden"/],
        mode: ['export default { typography: { fontWeight: { strong: { base: 700, modes: { density: { b: "bold" } } } } } };', /writes b: "bold"/],
        ratio: ['export default { layout: { spacing: { base: 8, scale: { ratio: "golden" } } } };', /writes ratio: "golden"/],
        bind: ['export default { modes: { motion: { values: ["a", "b"], bind: { b: "(prefers-reduced-motion: reduce)" } } } };', /writes b: "\(prefers-reduced-motion: reduce\)"/],
      };
      for (const [name, [code, expect]] of Object.entries(cases)) {
        const r = run(root({ "theme/page.md": PAGE(fence("ts theme", code)) }, values));
        assert.equal(r.status, 1, `${name}: ${r.stdout}`);
        assert.match(r.stdout, expect, name);
      }
    });

    it("inline forms: a quoted key, a single-quoted value and `=` are read; a CSS word in a span with css is not; one or two words need the link, not a mention", () => {
      const values = written();
      for (const text of ['Write `"scale": "golden"` here.', "Write `scale: 'golden'` here.", 'Write `scale = "golden"` here.']) {
        const r = run(root({ "theme/page.md": PAGE(text) }, values));
        assert.equal(r.status, 1, `${text}: ${r.stdout}`);
      }
      for (const text of ['A part\'s `css: { display: "block" }` is CSS.', 'Use `display: "block"` or `color: "transparent"` in the part.', 'The `direction: "row"` of a stack.']) {
        const r = run(root({ "theme/page.md": PAGE(text) }, values));
        assert.equal(r.status, 0, `${text}: ${r.stdout}`);
      }
      const mention = run(root({ "theme/page.md": PAGE('A unit is `"px"` or `"rem"`. Write `unit: "px"`.') }, values));
      assert.equal(mention.status, 1, "px and rem named in code on the page do not list unit");
      const linked = run(root({ "theme/page.md": PAGE('Write `unit: "px"` ([Values](../reference/values.md#values-typography-fontSize-unit)).') }, values));
      assert.equal(linked.status, 0, linked.stdout);
    });
  });
});

describe("messages page (scripts/messages-docs.mjs)", () => {
  const gen = (root, ...flags) => spawnSync(process.execPath, [join(REPO, "scripts", "messages-docs.mjs"), "--root", root, ...flags], { encoding: "utf8" });
  const made = [];
  after(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

  it("the committed page is current, and a changed page is reported as drift", () => {
    assert.equal(gen(REPO, "--check").status, 0, gen(REPO, "--check").stdout);
    const r = mkdtempSync(join(tmpdir(), "messages-docs-test-"));
    made.push(r);
    cpSync(join(REPO, "docs"), join(r, "docs"), { recursive: true });
    const page = join(r, "docs", "reference", "messages.md");
    writeFileSync(page, readFileSync(page, "utf8").replace("| error |", "| warning |"));
    const x = gen(r, "--check");
    assert.equal(x.status, 1);
    assert.match(x.stdout, /messages  the page is not what the registry/);
  });

  it("a page that does not exist is reported for the code that names it", () => {
    const r = mkdtempSync(join(tmpdir(), "messages-docs-test-"));
    made.push(r);
    cpSync(join(REPO, "docs"), join(r, "docs"), { recursive: true });
    rmSync(join(r, "docs", "theme", "anatomy.md"));
    const x = gen(r, "--check");
    assert.equal(x.status, 1);
    assert.match(x.stdout, /does not exist/);
  });

  const generator = () => import(pathToFileURL(join(REPO, "scripts", "messages-docs.mjs")).href);
  const table = () => import(pathToFileURL(join(REPO, "scripts", "messages-text.mjs")).href);
  const committed = () => readFileSync(join(REPO, "docs", "reference", "messages.md"), "utf8");
  /** The codes the three packages declare, read here on its own: the built adapters and the importer's package.json. */
  const declarations = async () => {
    const built = async (name) => (await import(pathToFileURL(join(REPO, "packages", name, "dist", "index.esm.js")).href)).default.codes;
    const importer = JSON.parse(readFileSync(join(REPO, "packages", "refract-dtcg-import", "package.json"), "utf8"));
    return { css: await built("refract-css"), dtcg: await built("refract-dtcg"), import: Object.assign({}, ...importer.refract.importers.map((i) => i.codes)) };
  };

  it("every area heading and every code has its anchor", async () => {
    const page = committed();
    const slugs = new Set([...page.matchAll(/^#{1,6} (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/`/g, "").replace(/[^a-z0-9 _-]/g, "").trim().replace(/ /g, "-")));
    for (const h of ["messages", "find-it-by-task", "key", "the-areas", "next-steps", "shape-the-form-of-a-key-or-a-value", "ref-references-between-tokens", "name-names", "condition-conditions", "cascade-which-rule-wins", "value-values-and-functions", "merge-child-themes", "build-the-build-of-a-whole-theme", "adapter-adapters", "config-the-config-file-and-the-theme-list", "project-the-committed-output", "check-the-check-command", "cli-the-command-line", "css-the-css-adapter", "dtcg-the-dtcg-export", "import-the-dtcg-import", "migrate-refract-migrate"])
      assert.ok(slugs.has(h), `no heading for #${h}`);
    const { TEXT, PACKAGE_TEXT } = await table();
    const declared = await declarations();
    for (const c of [...Object.keys(TEXT), ...Object.keys(PACKAGE_TEXT), ...Object.values(declared).flatMap((d) => Object.keys(d))]) assert.ok(page.includes(`<a id="${c}"></a>`), `no anchor for ${c}`);
    assert.match(page, /`@refractkit\/json` declares no code/);
  });

  it("a declared code with no text row fails, naming the code and the package", async () => {
    const { buildPage } = await generator();
    const { PACKAGE_TEXT } = await table();
    for (const [c, name] of [["css.no-form", "@refractkit/css"], ["dtcg.left-out", "@refractkit/dtcg"], ["import.summary", "@refractkit/dtcg-import"]]) {
      const { [c]: _, ...rest } = PACKAGE_TEXT;
      const r = await buildPage(REPO, { packageText: rest });
      assert.deepEqual(r.problems, [`the code ${c}, declared by ${name}, has no row in scripts/messages-text.mjs`]);
    }
  });

  it("a row for a code no package declares fails, naming it", async () => {
    const { buildPage } = await generator();
    const { PACKAGE_TEXT } = await table();
    for (const [c, name] of [["css.made-up", "@refractkit/css"], ["dtcg.made-up", "@refractkit/dtcg"], ["import.made-up", "@refractkit/dtcg-import"]]) {
      const r = await buildPage(REPO, { packageText: { ...PACKAGE_TEXT, [c]: ["when", "fix", "cssopts"] } });
      assert.deepEqual(r.problems, [`scripts/messages-text.mjs has a row for ${c}, which ${name} does not declare`]);
    }
  });

  it("every level on the page for the three packages is the declared one", async () => {
    const page = committed();
    for (const [prefix, codes] of Object.entries(await declarations())) {
      assert.ok(Object.keys(codes).length > 0, `${prefix} declares no code`);
      for (const [c, { level }] of Object.entries(codes)) assert.equal(page.match(new RegExp(`<a id="${c.replace(/\./g, "\\.")}"></a>\\\x60[^\\\x60]+\\\x60 \\| ([^|]+?) \\|`))?.[1], level, c);
    }
  });

  it("a bad declaration is a problem line that names the code and the package", async () => {
    const { buildPage } = await generator();
    const real = JSON.parse(readFileSync(join(REPO, "packages", "refract-dtcg-import", "package.json"), "utf8"));
    const dir = mkdtempSync(join(tmpdir(), "refract-messages-"));
    const problemsOf = async (change) => {
      const pkg = structuredClone(real);
      change(pkg.refract.importers[0].codes, pkg);
      const file = join(dir, "package.json");
      writeFileSync(file, JSON.stringify(pkg));
      return (await buildPage(REPO, { declaredFrom: { import: file } })).problems;
    };
    try {
      const by = "declared by @refractkit/dtcg-import,";
      for (const [change, want] of [
        [(c) => delete c["import.summary"].level, `the code import.summary, ${by} has the level undefined, which is not error, warning or note`],
        [(c) => (c["import.failed"] = { level: "note" }), `the code import.failed, ${by} is in the core's registry too: one of them must go`],
        [(c) => (c["css.no-form"] = { level: "note" }), `the code css.no-form, ${by} does not start with "import."`],
        [(c) => (c["import.summary"].doc = "#import.nope"), `the code import.summary, ${by} links to "#import.nope", and its row is at "#import.summary"`],
      ])
        assert.deepEqual(await problemsOf(change), [want]);
      assert.ok((await problemsOf((c) => (c["import.ghost"] = { level: "note" }))).includes("@refractkit/dtcg-import declares import.ghost, which its sources never report"));
      assert.match((await problemsOf((_c, pkg) => delete pkg.refract))[0], /cannot be read from .*: it has no refract\.importers$/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("a row with a level in an area that declares its levels fails", async () => {
    const { buildPage } = await generator();
    const { PACKAGE_TEXT } = await table();
    const r = await buildPage(REPO, { packageText: { ...PACKAGE_TEXT, "css.no-form": ["warning", ...PACKAGE_TEXT["css.no-form"]] } });
    assert.match(r.problems[0], /^the row of css\.no-form has 4 fields, not 3/);
  });

  it("the line that @refractkit/json declares no code fails once it declares one", async () => {
    const { buildPage } = await generator();
    const r = await buildPage(REPO, { declaredFrom: { "@refractkit/json": "packages/refract-css/dist/index.esm.js" } });
    assert.ok(r.problems.includes("the code css.no-form, declared by @refractkit/json, has no area in PACKAGE_AREAS of scripts/messages-text.mjs"));
  });

  it("a package that is not built is a problem line that says to build, not a stack trace", async () => {
    const { buildPage } = await generator();
    const r = await buildPage(REPO, { declaredFrom: { css: "packages/refract-css/no-dist/index.esm.js" } });
    assert.equal(r.problems.length, 1, r.problems.join("\n"));
    assert.match(r.problems[0], /@refractkit\/css declares cannot be read .*run `pnpm -r build`/);
  });
});

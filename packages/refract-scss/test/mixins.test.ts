// The part mixins through real Sass compilers: each included on its part's own class is the rules theme.css has for the part; a fixed axis value is the printed rules with that attribute given. What a browser makes of
// them is compared in `browser-tests/test/scss-mixins.test.ts`.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { fixtures } from "@refractkit/conformance";
import { build } from "@refractkit/core/build";
import { rulePieces } from "@refractkit/css-print";
import type { RulePiece } from "@refractkit/css-print";
import { built, compileAll, message, VERSIONS } from "./built.js";
import type { Built, Case, R, Result } from "./built.js";
import { sheetOf } from "@theme-registry/theme-fixtures/rules-of";
import { scss } from "../src/index.js";

const ALL = await fixtures();
/** What the fixtures don't have: rules under two axes, an on/off axis, names Sass could read as something else, relations of every form, an instance part, a pseudo-element, conditions of each kind. */
export const RICH: R = {
  format: 2,
  breakpoints: { md: "768px" },
  containers: { panel: { sizes: { sm: "280px" } } },
  modes: { tone: ["neutral", "danger"] },
  states: { hover: [{ data: "hovered" }], engaged: [{ state: "hover" }, { state: "focusVisible" }] },
  colors: { ink: { base: "#111111", modes: { tone: { danger: "#aa0000" } } } },
  components: {
    button: {
      axes: { kind: { red: { css: { color: "red" } }, "2xl": { css: { padding: 4 } }, null: { css: { padding: 5 } }, $default: "red" }, isOpen: { true: { css: { zIndex: 3 } } }, "2d": { a: { css: { order: 1 } }, b: { css: { order: 2 } } } },
      parts: {
        root: {
          css: { color: { ref: "colors.ink" }, background: "hsl(from red h s l / 0.5)", fontFamily: '"A #{b}", serif' },
          states: { hover: { css: { opacity: 0.9 } }, engaged: { css: { opacity: 0.8 } }, disabled: { css: { opacity: 0.4 } } },
          at: { md: { css: { padding: 9 } } },
          when: [
            { if: { axis: { kind: "red", isOpen: "true" }, state: "hover" }, css: { top: 1 } },
            { if: { axis: { kind: "2xl" }, at: "md" }, css: { top: 2 } },
            { if: { container: { panel: "sm" }, state: "engaged" }, css: { top: 3 } },
            { if: { env: "reduced-motion" }, css: { top: 4 } },
          ],
        },
        icon: { css: { width: 10 }, when: [{ if: { within: { part: "root", state: "hover" } }, css: { left: 1 } }, { if: { within: { part: "root", axis: { kind: "red" } } }, css: { left: 2 } }] },
        bare: {},
      },
    },
    // an axis on a child, an axis the root doesn't read, a component inside itself, a fix three parts share
    card: {
      nests: true,
      axes: { size: { $part: "body", s: { css: { width: 1 } }, l: { css: { width: 2 } } } },
      parts: {
        root: { css: { background: "red", border: "none" }, states: { focusVisible: { css: { outline: "none", boxShadow: "0 0 0 2px red" } } }, at: { md: { css: { padding: 1 }, states: { disabled: { css: { padding: 2 } } } } } },
        body: { css: { background: "blue" }, when: [{ if: { within: { part: "root", state: "hover" } }, css: { left: 1 } }] },
        foot: { css: { background: "blue" } },
      },
    },
    "2col": { parts: { root: { css: { columns: 2 } } } },
  },
};

type Rule = [at: string, selectors: string, body: string];
/** Every rule of a compiled sheet with its at-rules. */
function read(result: Result): Rule[] {
  expect(result.ok ? "" : result.error).toBe("");
  return sheetOf((result as { css: string }).css).rules.map((r) => [[...(r.layer === "" ? [] : [`@layer ${r.layer}`]), ...r.wrappers].join(" "), r.selector, r.declarations.map(([p, v]) => `${p}: ${v};`).join(" ")]);
}
/** `.p:hover .x…` as the mixin writes it on `.x`: `.x:where(.p:hover *)…`, and `.x` as the element it asks about inside a `:not()` as `*`. */
const turned = (item: string, own: string): string => {
  const at = item.lastIndexOf(`${own}`, item.indexOf(":where(:not(", item.indexOf(own)) < 0 ? undefined : item.indexOf(":where(:not(", item.indexOf(own)));
  const [before, after] = [item.slice(0, at), item.slice(at + own.length)];
  return before === "" ? item : `${own}:where(${before}*)${after.split(own).join("*")}`;
};
const items = (list: string): string[] => {
  const out = [""];
  let depth = 0;
  for (const c of list) {
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === "," && depth === 0) out.push("");
    else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim());
};
function want(b: Built, name: string, layered = true, options: R = {}): Rule[] {
  const { pieces } = rulePieces(b.model, b.core, { prefix: "df", rootSize: b.model.context.rootSize, options, report: () => {} }, { split: true });
  const own = `.${b.core.className(name.split(".")[0]!, { prefix: "df", part: name.split(".")[1]! })}`;
  const is = (p: { component: string; part: string }): boolean => `${p.component}.${p.part}` === name;
  const mine = pieces.flatMap((p: RulePiece) => {
    const shared = p.sharedBy?.filter((x) => is(x.part));
    if (shared !== undefined) return shared.map((x) => ({ ...p, selectors: x.selectors }));
    return p.part !== undefined && is(p.part) ? [p] : [];
  });
  const text = mine.map((p) => {
    const rule = `${p.selectors.map((x) => turned(x, own)).join(", ")} { ${p.declarations.map((d) => `${d.property}: ${d.value};`).join(" ")} }`;
    return [...(layered ? [`@layer ${p.layer}`] : []), ...p.wrappers].reduceRight((inner, at) => `${at} { ${inner} }`, rule);
  });
  return read({ ok: true, css: text.join("\n") });
}
const sorted = (rules: Rule[]): string[] => rules.map((r) => r.join(" | "));
const mixinOf = (b: Built, name: string): string => b.core.className(name.split(".")[0]!, { prefix: "", part: name.split(".")[1]! }).replace(/^\d/, (d) => `\\3${d} `);

describe("a mixin on its part's class", () => {
  const THEMES: (readonly [string, R, unknown, R?])[] = [["rich", RICH, undefined], ["rich, forced colors", RICH, undefined, { forcedColors: true }], ...ALL.map((f) => [f.name, f.theme as R, f.themes] as const)];
  const cases: (Case & { b: Built; name: string; layered: boolean; options?: R | undefined })[] = [];
  let got: Result[][];
  beforeAll(async () => {
    for (const [, theme, themes, options] of THEMES) {
      const b = await built(theme, themes as never, options);
      for (const name of b.core.parts(b.model))
        for (const layered of [true, false])
          cases.push({ b, name, layered, options, files: b.files, body: `.${b.core.className(name.split(".")[0]!, { prefix: "df", part: name.split(".")[1]! }).replace(/#/g, "")} { @include df.${mixinOf(b, name)}(${layered ? "" : "$unlayered: true"}); }` });
    }
    got = await Promise.all(VERSIONS.map((v) => compileAll(cases, v)));
  }, 60_000);
  it("prints the part's rules, in their layers and order, on every Sass", () => {
    expect(cases.length).toBeGreaterThan(8);
    cases.forEach((c, i) => {
      for (const results of got) expect(sorted(read(results[i]!)), `${c.name} ${c.layered}`).toEqual(sorted(want(c.b, c.name, c.layered, c.options)));
    });
  });
});

describe("what an include says", () => {
  let b: Built;
  beforeAll(async () => {
    b = await built(RICH);
  });
  const run = async (body: string): Promise<Result[]> => (await Promise.all(VERSIONS.map((v) => compileAll([{ files: b.files, body }], v)))).map((r) => r[0]!);
  it.each([
    [".a { @include df.button($kind: blue); }", 'button(): unknown value "blue": "kind" has "red", "2xl", "null".'],
    [".a { @include df.button($is-open: yes); }", 'button(): unknown value "yes": "isOpen" has "true", "false".'],
    ["@include df.button;", "button(): there is no element at the top level; include it inside a rule: .a { @include df.button; }"],
    [".a::before { @include df.button; }", 'button(): ".a::before" ends in a pseudo-element, and no condition can follow one. Include button() on the element and write the pseudo-element inside it: &::before { … }'],
  ])("%s stops", async (body, text) => {
    for (const r of await run(body)) expect(message(r)).toBe(text);
  });
  it("a fixed value needs no attribute and drops the other values, whatever Sass reads the value as", async () => {
    const all = await Promise.all(['red', '"null"', "2xl", "$is-open: true", "$is-open: false"].map((a) => run(`.a { @include df.button(${a}); }`)));
    for (const by of all) expect([by[1], by[2]]).toEqual([by[0], by[0]]);
    const [red, none, big, open, closed] = all.map((by) => read(by[0]!));
    const has = (rules: Rule[] | undefined, body: string): string[] => rules!.filter((r) => r[2] === body).map((r) => r[1]);
    expect(has(red, "color: red;")).toEqual([".a"]);
    expect(has(red, "padding: 4px;")).toEqual([]);
    expect(has(red, "top: 1px;")).toEqual([".a:where([data-df-button-is-open]:not([data-df-button-is-open=false]):is(:hover, [data-hovered]):not(:disabled, [disabled], [aria-disabled=true]))"]);
    expect(has(none, "padding: 5px;")).toEqual([".a"]);
    expect(has(none, "color: red;")).toEqual([]);
    expect(has(big, "top: 2px;")).toEqual([".a"]);
    expect(has(open, "z-index: 3;")).toEqual([".a"]);
    expect(has(closed, "z-index: 3;")).toEqual([]);
    expect(has(closed, "color: red;")).toEqual([".a:where(:not([data-df-button-kind]), [data-df-button-kind=red])"]);
  });
  it("a fixed value of one axis drops a rule that asks another value of it", async () => {
    for (const r of await run(".a { @include df.button($kind: 2xl, $is-open: true); }")) expect(read(r).filter((x) => x[2] === "top: 1px;")).toEqual([]);
  });
  it("the arguments of a part are the axes it carries, and the comment says what an include misses", () => {
    const card = b.files["scss/mixins/_card.scss"]!;
    expect(card).toContain("@mixin card-body($size: null, $unlayered: false)");
    expect(card).toContain("/// $size: nothing here depends on it.\n");
    expect(card).toContain("/// `.df-card-body` follows this part's states and attributes by its class: keep `df-card` on your element where the markup has it.\n");
    expect(card).toContain("@mixin card-foot($unlayered: false)");
  });
  it.each([
    ["df.button($kind: 010)", /^button\(\): unknown value "10": "kind" has .* write the value in quotes\.$/],
    ['df.button($unlayered: "false")', /^\$unlayered is true or false, not "false"\.$/],
  ])("%s says how to write it", async (include, text) => {
    for (const r of await run(`.a { @include ${include}; }`)) expect(message(r)).toMatch(text);
  });
  it("names Sass reads alike stop the build, not the app's stylesheets", async () => {
    const css = { css: { top: 1 } };
    const theme = { format: 2, components: { foo_bar: { parts: { root: css } }, "foo-bar": { parts: { root: css } }, x: { axes: { a_b: { s: css }, "a-b": { s: css } }, parts: { root: css } } } };
    const r = (await build(theme as never, { prefix: "df", adapters: ["scss"] } as never, { adapters: { scss } } as never)) as unknown as R;
    const said = r.messages.filter((m: R) => m.code === "name.clash" && m.level === "error").map((m: R) => m.problem);
    expect(said).toEqual([expect.stringContaining("the mixin foo-bar in Sass"), expect.stringContaining("the argument a-b in Sass")]);
  });
  it("`refract check` finds every mixin by its name", () => {
    const mixins = Object.entries(b.files).flatMap(([path, text]) => (path.startsWith("scss/mixins/") && !path.endsWith("_typography.scss") ? [...text.matchAll(/^@mixin (.+?)\(/gm)].map((m) => m[1]!) : []));
    const cwd = mkdtempSync(join(tmpdir(), "refract-check-"));
    try {
      const packages = fileURLToPath(new URL("../..", import.meta.url));
      mkdirSync(join(cwd, "node_modules", "@refractkit"), { recursive: true });
      for (const [name, folder] of [["core", "refract"], ["scss", "refract-scss"]] as const) symlinkSync(join(packages, folder), join(cwd, "node_modules", "@refractkit", name), "junction");
      writeFileSync(join(cwd, "package.json"), "{}");
      writeFileSync(join(cwd, "theme.json"), JSON.stringify(RICH));
      writeFileSync(join(cwd, "refract.config.json"), JSON.stringify({ prefix: "df", themes: ["./theme.json"], adapters: ["scss"] }));
      writeFileSync(join(cwd, "a.scss"), mixins.map((m) => `.a { @include df.${m}($unlayered: true); }\n`).join(""));
      // the command as an app runs it: it exits 0 with warnings
      const out = execFileSync(process.execPath, [join(packages, "refract", "dist", "cli", "bin.cjs"), "check", "--json"], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      const found = (JSON.parse(out) as R)["findings"].filter((m: R) => m.code === "project.scss-unlayered").map((m: R) => m.path);
      expect(found.sort()).toEqual([...b.core.parts(b.model)].sort());
    } finally {
      rmSync(cwd, { recursive: true });
    }
  });
  it("`readable` notes stand in the theme's files and in no include", async () => {
    const theme = { format: 2, modes: { tone: ["a", "b"] }, layout: { spacing: { base: 4, scale: { md: 4 }, live: true } }, components: { button: { css: { marginInlineStart: { join: ["calc(-1 * ", { ref: "layout.spacing.md" }, ")"] }, width: 1 }, when: [{ if: { mode: { tone: "b" } }, css: { width: 2 } }] } } };
    const { files } = await built(theme, undefined, { readable: true });
    expect(files["scss/components/_button.scss"]).toMatch(/\/\* [=≈] /);
    expect(files["scss/mixins/_button.scss"]).not.toMatch(/\/\* [=≈] /);
  });
  it("a relation stands behind any selector of the app's", async () => {
    for (const r of await run(".nav a, .b { @include df.button-icon; }")) {
      const [, hover] = [read(r), read(r).filter((x) => x[2] === "left: 1px;")];
      expect(hover.length).toBeGreaterThan(0);
      for (const [, selectors] of hover) for (const s of items(selectors)) expect(s).toMatch(/^(\.nav a|\.b):where\(:where\(\.df-button.*\) \*\)$/);
    }
  });
  it("typography() is the preset's declarations in the parts' base layer, or outside the layers", async () => {
    const theme: R = { format: 2, typography: { fontFamily: '"A B", serif', mixins: { lead: { css: { fontWeight: 700, lineHeight: "round(1.55, 0.1)", fontFamily: { ref: "typography.fontFamily" } } }, "2xl": { css: { fontSize: 20 } } } } };
    const files = (await built(theme)).files;
    const cases = ["df.typography(lead)", "df.typography(2xl, $unlayered: true)", "df.typography(leed)"].map((x) => ({ files, body: `.nav a { @include ${x}; }` }));
    for (const v of VERSIONS) {
      const [lead, big, typo] = await compileAll([...cases, { files, body: "@include df.typography(lead);" }], v);
      expect(read(lead!)).toEqual([["@layer refract.base.parts", ".nav a", 'font-weight: 700; line-height: round(1.55, 0.1); font-family: var(--df-font);']]);
      expect(read(big!)).toEqual([["", ".nav a", "font-size: 1.25rem;"]]);
      expect(message(typo!)).toBe('typography(): unknown preset "leed": this theme has "lead", "2xl".');
    }
  });
  it("is the golden file", async () => {
    await expect(b.files["scss/mixins/_button.scss"]).toMatchFileSnapshot("golden/rich/_button.scss");
  });
});

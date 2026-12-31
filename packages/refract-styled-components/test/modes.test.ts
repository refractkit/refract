// `styled/helpers`' `mode`, `state`, `alpha` and `mix` in an app's own styled component: the twins of SCSS's `mode()`, `state()`, `alpha()` and `mix()`, compared with compiled Sass (rules and errors) and in Chromium
// with the same setters, media and pointers.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { build as esbuild } from "esbuild";
import { chromium } from "playwright-core";
import type { Page } from "playwright-core";
import { compileString } from "sass";
import { describe, expect, it } from "vitest";
import { fixtures } from "@refractkit/conformance";
import { selectorItems, specificityOf } from "@refractkit/css-print";
import { css } from "@refractkit/css";
import { byLayer, sheetOf } from "@theme-registry/theme-fixtures/rules-of";
import { errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE, render } from "./render.js";
import type { App } from "./render.js";
import { linesOf, MORE } from "./sheets.js";
import { typecheck } from "./tsc.js";

const COPIES = ["styled-components", "styled-components-floor"];
const BROWSER = existsSync(chromium.executablePath());
const ADAPTERS = [{ use: css }, { use: "scss" }, { use: "styled-components" }];
const APPS = [{ use: "css" }, { use: "scss" }, { use: "styled-components" }];
const SC = [{ use: "styled-components" }];

const ink = (modes: R): R => ({ base: "#111111", modes });
/** Modes of every kind, parts whose `sets` fixes one (also with a condition), states with a hover alias. */
const EVERY: R = {
  format: 2,
  modes: {
    theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" } },
    highContrast: { values: [true], bind: { true: "(prefers-contrast: more)" } },
    tone: { values: ["neutral", "danger", "red"], bind: { danger: "(prefers-reduced-motion: reduce)", red: "(prefers-contrast: more)" } },
    size: ["md", "lg"],
    quiet: { values: [true] },
  },
  states: { hover: [{ data: "hovered" }], engaged: [{ state: "hover" }, { state: "focusVisible" }], busy: [{ aria: "busy" }] },
  colors: { a: ink({ theme: { dark: "#eeeeee" } }), b: ink({ highContrast: { true: "#222222" } }), c: ink({ tone: { danger: "#ff0000", red: "#aa0000" } }), d: ink({ size: { lg: "#000000" } }), e: ink({ quiet: { true: "#333333" } }) },
  components: {
    menu: { parts: { root: { css: { margin: 0 }, sets: { tone: "red" } } } },
    box: { axes: { kind: ["plain", "soft"] }, parts: { root: { css: { margin: 0 }, sets: { tone: "red" }, when: [{ if: { axis: { kind: "soft" } }, sets: { tone: "danger" } }] } } },
  },
};
const THEMES: { name: string; theme: unknown; themes?: unknown }[] = [{ name: "every kind", theme: EVERY }, { name: "every condition", theme: MORE }, ...(await fixtures())];

const camel = (s: string): string => s.replace(/-(\w)/g, (_, x: string) => x.toUpperCase());
const q = (s: string): string => JSON.stringify(s);
const modesOf = (manifest: R): [mode: string, value: string][] =>
  Object.entries((manifest["modes"] ?? {}) as R).flatMap(([name, m]) => ((m as R)["values"] as unknown[]).map((v): [string, string] => [name, String(v)]));
const access = (mode: string, value: string): string => `styled.mode[${q(camel(mode))}][${q(camel(value))}]`;

/** Sass's rules for `includes`, one `.f<i>` each, as lines of the items (`&` for the rule's own class). */
function sassOf(r: R, includes: readonly string[]): string[][] {
  const dir = mkdtempSync(join(tmpdir(), "refract-modes-"));
  try {
    for (const [p, t] of Object.entries(r["outputs"].scss as Record<string, string>)) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), t);
    }
    const sheet = sheetOf(compileString(`@use "scss/api" as df;\n${includes.map((x, i) => `.f${i} { @include df.${x} { k: v; } }`).join("\n")}`, { loadPaths: [dir], quietDeps: true }).css);
    const lines = linesOf({ ...sheet, rules: byLayer(sheet.rules) });
    return includes.map((_, i) => lines.filter((x) => x.item.startsWith(`.f${i}`) && !/^[\w-]/.test(x.item.slice(`.f${i}`.length))).map((x) => x.line(x.item.replace(`.f${i}`, "&"))));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
/** Each source in a styled component of its own, as lines on `&`. */
function linesPer(app: App, sources: readonly string[]): string[][] {
  const { css: sheet, html } = render(app, `h("div", null, ${sources.map((s, i) => `h(component.div\`\${${s}}\`, { key: ${i}, id: "f${i}" })`).join(", ")})`);
  const lines = linesOf({ ...sheet, rules: byLayer(sheet.rules) });
  return sources.map((_, i) => {
    const hash = new RegExp(`id="f${i}" class="[\\w-]+ ([\\w-]+)"|class="[\\w-]+ ([\\w-]+)" id="f${i}"`).exec(html);
    const cls = `.${hash?.[1] ?? hash?.[2] ?? "none"}`;
    return lines.filter((x) => x.item.startsWith(cls) && !/^[\w-]/.test(x.item.slice(cls.length))).map((x) => x.line(x.item.replace(cls, "&")));
  });
}
/** A state's Sass line with its `:where()` taken off, as the helper prints it. */
const unwrapped = (line: string): string =>
  line.replace(/&:where\((.*)\)(?= \|)/, (_, inner: string) => (selectorItems(inner).length > 1 ? `&:is(${inner})` : `&${inner}`));

/** A child-counting selector as SCSS has it: the styled one doesn't count a `<style>` (server-siblings.test.ts). */
const plainChild = (line: string): string => {
  const c = " of :where(:not(style)))";
  return line.replaceAll(`:nth-child(1${c}:where(:nth-last-child(1${c})`, ":only-child").replaceAll(`:nth-child(1${c}`, ":first-child").replaceAll(`:nth-last-child(1${c}`, ":last-child").replaceAll(c, ")");
};

/** The helper's line with its guards' `:where()` taken off: SCSS's text has none, as its whole selector weighs nothing. */
const guardless = (line: string): string => plainChild(line).replace(/:not\(:where\(((?:[^()]|\([^()]*\))*)\)\)/g, ":not($1)");

describe("each helper prints what SCSS's mixin prints for the same arguments", () => {
  for (const f of THEMES)
    it(f.name, async () => {
      const r = await run(ADAPTERS, f.theme as R, f.themes === undefined ? {} : { themes: f.themes });
      expect(errors(r)).toEqual([]);
      const manifest = JSON.parse(r["files"]["manifest.json"]) as R;
      const modes = modesOf(manifest);
      const states = (r["outputs"].scss["scss/_maps.scss"] as string).split("$states: (")[1]!.split("\n);")[0]!.match(/^ {2}"[^"]+"(?=:)/gm)!.map((s) => s.trim().slice(1, -1));
      const app = appOf(r, APPS);
      try {
        const sources = [...modes.map(([m, v]) => `${access(m, v)}\`k: v;\``), ...states.map((s) => `styled.state[${q(camel(s))}]\`k: v;\``)];
        const want = sassOf(r, [...modes.map(([m, v]) => `mode(${q(m)}, ${q(v)})`), ...states.map((s) => `state(${q(s)})`)]);
        const got = linesPer(app, sources);
        got.forEach((lines, i) => {
          expect(lines.length, sources[i]).toBeGreaterThan(0);
          expect(i < modes.length ? lines : lines.map(guardless), sources[i]).toEqual(i < modes.length ? want[i] : want[i]!.map(unwrapped));
        });
        // `.selector`: the mode's block selector, and a state's one compound
        const probe = app.node(
          "selectors.mjs",
          `import * as styled from "${PACKAGE}/styled/helpers";\nprocess.stdout.write(JSON.stringify([${[...modes.map(([m, v]) => `${access(m, v)}.selector`), ...states.map((s) => `styled.state[${q(camel(s))}].selector`)].join(",")}]));\n`,
        );
        expect(probe.stderr).toBe("");
        const selectors = JSON.parse(probe.stdout) as string[];
        const maps = r["outputs"].scss["scss/_maps.scss"] as string;
        modes.forEach(([m, v], i) => {
          const attribute = (manifest["modes"] as R)[m]["attribute"] as string;
          expect(selectors[i], `${m} ${v}`).toBe(v === "true" ? `[${attribute}]:not(:where([${attribute}="false"]))` : `[${attribute}="${v}"]`);
          expect(maps).toContain(q(selectors[i]!));
        });
        states.forEach((s, i) => expect(() => compileString(`.a${selectors[modes.length + i]} { x: y; }`), s).not.toThrow());
      } finally {
        app.remove();
      }
    });
});

it("the states of one element weigh one pseudo-class, guards included, so the later of two wins", async () => {
  const r = await run(SC, EVERY);
  const app = appOf(r, SC);
  try {
    const out = app.node("weights.mjs", `import { state } from "${PACKAGE}/styled/helpers";\nprocess.stdout.write(JSON.stringify(["hover", "active", "focusVisible", "disabled", "busy", "engaged"].map((s) => state[s].selector)));\n`);
    expect(out.stderr).toBe("");
    const selectors = JSON.parse(out.stdout) as string[];
    expect(selectors[0]).toContain(":not(:where(:disabled");
    // `specificityOf` adds up the items of an `:is()`, where a browser takes the heaviest: each is weighed alone
    const alone = (selector: string): string[] => {
      if (!selector.startsWith(":is(")) return [selector];
      let end = 4;
      for (let open = 1; open > 0; end++) open += selector[end] === "(" ? 1 : selector[end] === ")" ? -1 : 0;
      return selectorItems(selector.slice(4, end - 1)).flatMap(alone).map((item) => item + selector.slice(end));
    };
    for (const one of selectors.flatMap(alone)) expect(specificityOf(one), one).toEqual([0, 1, 0]);
  } finally {
    app.remove();
  }
});

it("the global form is SCSS's top-level block", async () => {
  const r = await run(ADAPTERS, EVERY);
  const modes = modesOf(JSON.parse(r["files"]["manifest.json"]) as R);
  const app = appOf(r, APPS);
  try {
    const dir = mkdtempSync(join(tmpdir(), "refract-modes-"));
    for (const [p, t] of Object.entries(r["outputs"].scss as Record<string, string>)) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), t);
    }
    const lines = (text: string): string[] => linesOf(sheetOf(text)).map((x) => x.line(x.item)).filter((l) => !l.includes("data-styled"));
    const { text } = render(app, `h("div", null, ${modes.map(([m, v], i) => `h(sc.createGlobalStyle\`\${${access(m, v)}.global\`--k${i}: v;\`}\`, { key: ${i} })`).join(", ")})`);
    modes.forEach(([m, v], i) => {
      const want = lines(compileString(`@use "scss/api" as df;\n@include df.mode(${q(m)}, ${q(v)}) { --k${i}: v; }`, { loadPaths: [dir] }).css);
      expect(want.length).toBeGreaterThan(0);
      expect(lines(text).filter((l) => l.endsWith(`--k${i}:v`)), `${m} ${v}`).toEqual(want);
    });
    rmSync(dir, { recursive: true, force: true });
  } finally {
    app.remove();
  }
});

// ---- the matrix of `browser-tests/test/scss-mode.test.ts`: on every chain of setters, in every bound media, the helper's rules match where SCSS's do

const MATRIX: R = {
  format: 2,
  modes: {
    theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" } },
    size: ["md", "lg"],
    dense: { values: [true], bind: { true: "(prefers-contrast: more)" } },
    tone: { values: ["neutral", "danger", "red"], bind: { danger: "(prefers-reduced-motion: reduce)", red: "(prefers-contrast: more)" } },
  },
  colors: { size: ink({ size: { lg: "#666666" } }), theme: ink({ theme: { dark: "#222222" } }), dense: ink({ dense: { true: "#333333" } }), tone: ink({ tone: { danger: "#444444", red: "#555555" } }) },
  components: {
    menu: { parts: { root: { css: { margin: 0 }, sets: { tone: "red" } } } },
    box: { axes: { kind: ["plain", "soft"] }, parts: { root: { css: { margin: 0 }, sets: { tone: "red" }, when: [{ if: { axis: { kind: "soft" } }, sets: { tone: "danger" } }] } } },
  },
};
interface Setter {
  cls?: string;
  attrs: Record<string, string>;
}
const none: Setter = { attrs: {} };
const attr = (mode: string, value: string): Setter => ({ attrs: { [`data-df-${mode}`]: value } });
const MENU: Setter = { cls: "df-menu", attrs: {} };
const SOFT: Setter = { cls: "df-box", attrs: { "data-df-box-kind": "soft" } };
type Media = { colorScheme: "light" | "dark"; contrast: "more" | "no-preference"; reducedMotion: "reduce" | "no-preference" };
const OFF: Media = { colorScheme: "light", contrast: "no-preference", reducedMotion: "no-preference" };
const CASES: { mode: string; values: string[]; kinds: Setter[]; media: Media[] }[] = [
  { mode: "theme", values: ["light", "dark"], kinds: [attr("theme", "light"), attr("theme", "dark")], media: [OFF, { ...OFF, colorScheme: "dark" }] },
  { mode: "dense", values: ["false", "true"], kinds: [attr("dense", "false"), attr("dense", "true"), attr("dense", "")], media: [OFF, { ...OFF, contrast: "more" }] },
  { mode: "size", values: ["md", "lg"], kinds: [attr("size", "md"), attr("size", "lg")], media: [OFF] },
  {
    mode: "tone",
    values: ["neutral", "danger", "red"],
    kinds: [attr("tone", "neutral"), attr("tone", "danger"), attr("tone", "red"), MENU, SOFT, { cls: "df-box", attrs: {} }, { ...MENU, attrs: { "data-df-tone": "neutral" } }, { ...SOFT, attrs: { ...SOFT.attrs, "data-df-tone": "red" } }],
    media: [OFF, { ...OFF, reducedMotion: "reduce" }, { ...OFF, contrast: "more" }, { ...OFF, contrast: "more", reducedMotion: "reduce" }],
  },
];
const open = (s: Setter, extra = "", id = ""): string => `<div${id}${s.cls === undefined && extra === "" ? "" : ` class="${[extra, s.cls].filter(Boolean).join(" ")}"`}${Object.entries(s.attrs).map(([k, v]) => ` ${k}="${v}"`).join("")}>`;

describe.skipIf(!BROWSER).each(COPIES)("the nearest setter, as SCSS has it, on %s", (copy) => {
  it("in every cell, for the helper and its global form", async () => {
    const r = await run(ADAPTERS, MATRIX);
    expect(errors(r)).toEqual([]);
    const app = appOf(r, APPS, copy);
    const browser = await chromium.launch();
    try {
      const dir = mkdtempSync(join(tmpdir(), "refract-modes-"));
      for (const [p, t] of Object.entries(r["outputs"].scss as Record<string, string>)) {
        mkdirSync(dirname(join(dir, p)), { recursive: true });
        writeFileSync(join(dir, p), t);
      }
      const pairs = CASES.flatMap(({ mode, values }) => values.map((v) => [mode, v] as const));
      const sass = compileString(
        `@use "scss/api" as df;\n${pairs.map(([m, v]) => `.probe { @include df.mode(${m}, "${v}") { --s-${m}-${v}: 1; } }\n@include df.mode(${m}, "${v}") { --t-${m}: ${v}; }`).join("\n")}`,
        { loadPaths: [dir] },
      ).css;
      rmSync(dir, { recursive: true, force: true });
      const { text, html } = render(
        app,
        `h("div", null, h(component.i\`${pairs.map(([m, v]) => `\${${access(m, v)}\`--h-${m}-${v}: 1;\`}`).join("")}\`, { id: "probe" }), ${pairs.map(([m, v], i) => `h(sc.createGlobalStyle\`\${${access(m, v)}.global\`--g-${m}: ${v};\`}\`, { key: ${i} })`).join(", ")})`,
      );
      const cls = /id="probe" class="[\w-]+ ([\w-]+)"|class="[\w-]+ ([\w-]+)" id="probe"/.exec(html)!;
      const styles = `${r["outputs"].css["theme.css"] as string}\n${sass}\n${text}`;
      const page = await browser.newPage();
      for (const { mode, values, kinds, media } of CASES) {
        const all = [none, ...kinds];
        for (const root of all.filter((s) => s.cls === undefined)) {
          const chains = all.flatMap((g) => all.flatMap((p) => all.map((e) => [g, p, e] as const)));
          const body = chains.map(([g, p, e], i) => `${open(g)}${open(p)}${open(e, `probe ${cls[1] ?? cls[2]}`, ` id="c${i}"`)}</div></div></div>`).join("");
          await page.setContent(`<!doctype html><html${Object.entries(root.attrs).map(([k, v]) => ` ${k}="${v}"`).join("")}><head><style>${styles.replace(/<\//g, "<\\/")}</style></head><body>${body}</body></html>`);
          for (const m of media) {
            await page.emulateMedia(m);
            const wrong = await page.evaluate(
              ({ mode, values, count }) => {
                const out: string[] = [];
                let some = 0;
                for (let i = 0; i < count; i++) {
                  const s = getComputedStyle(document.getElementById(`c${i}`)!);
                  const read = (p: string): string => s.getPropertyValue(p).trim();
                  const sass = values.map((v) => read(`--s-${mode}-${v}`)).join();
                  const helper = values.map((v) => read(`--h-${mode}-${v}`)).join();
                  if (sass.includes("1")) some++;
                  if (helper !== sass) out.push(`c${i}: helper ${helper}, sass ${sass}`);
                  if (read(`--g-${mode}`) !== read(`--t-${mode}`)) out.push(`c${i}: global ${read(`--g-${mode}`)}, sass ${read(`--t-${mode}`)}`);
                }
                return some === count ? out.slice(0, 5) : [`${some} of ${count} match any value`];
              },
              { mode, values, count: chains.length },
            );
            expect(wrong, `${mode} ${JSON.stringify(root.attrs)} ${JSON.stringify(m)}`).toEqual([]);
          }
        }
      }
    } finally {
      await browser.close();
      app.remove();
    }
  }, 120_000);
});

// ---- `state` against a theme part with the same state

const STATES = ["hover", "focusVisible", "active", "engaged", "busy", "disabled"];
const PROPS = ["order", "z-index", "orphans", "widows", "column-count", "tab-size"];
const WRITTEN = ["order", "zIndex", "orphans", "widows", "columnCount", "tabSize"];
const PART: R = {
  format: 2,
  states: { hover: [{ data: "hovered" }], engaged: [{ state: "hover" }, { state: "focusVisible" }], busy: [{ aria: "busy" }] },
  // a property of its own for each state, so none hides another
  components: { tip: { parts: { root: { css: { margin: 0 }, when: STATES.map((s, i) => ({ if: { state: s }, css: { [WRITTEN[i]!]: 7 } })) } } } },
};

const flags = (page: Page, selector: string): Promise<[string, string][]> =>
  page.evaluate(
    ({ selector, states, props }) => {
      const s = getComputedStyle(document.querySelector(selector)!);
      return states.map((x, i): [string, string] => [s.getPropertyValue(props[i]!).trim() === "7" ? "1" : "", s.getPropertyValue(`--h-${x}`).trim()]);
    },
    { selector, states: STATES, props: PROPS },
  );

it.skipIf(!BROWSER)("a state is on in an app's component when it is on in the theme's part", async () => {
  const r = await run(ADAPTERS, PART);
  expect(errors(r)).toEqual([]);
  const app = appOf(r, APPS);
  const browser = await chromium.launch();
  try {
    const { text, html } = render(app, `h(component.i\`${STATES.map((s) => `\${styled.state.${s}\`--h-${s}: 1;\`}`).join("")}\`, { id: "probe" })`);
    const own = /class="[\w-]+ ([\w-]+)"/.exec(html)![1]!;
    const button = (id: string, more: string): string => `<p><button id="${id}" class="df-tip ${own}" ${more}>${id}</button></p>`;
    let seen = 0;
    for (const hasTouch of [false, true]) {
      const page = await browser.newPage(hasTouch ? { hasTouch, isMobile: true } : {});
      await page.setContent(`<!doctype html><style>${r["outputs"].css["theme.css"] as string}\n${text}</style>${button("plain", "")}${button("hovered", "data-hovered")}${button("off", "disabled")}${button("aria", 'aria-disabled="true"')}${button("busy", 'aria-busy="true"')}`);
      const check = async (selector: string): Promise<void> => {
        for (const [i, [part, helper]] of (await flags(page, selector)).entries()) {
          expect(helper, `${selector} ${STATES[i]} touch=${hasTouch}`).toBe(part);
          if (part === "1") seen++;
        }
      };
      // by keyboard first, from the start of the page; the disabled button takes no focus
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press("Tab");
        await check(":focus");
      }
      await page.evaluate("document.activeElement.blur()");
      for (const id of ["plain", "hovered", "off", "aria", "busy"]) {
        await page.mouse.move(0, 0);
        await check(`#${id}`);
        await page.hover(`#${id}`, { force: true });
        await check(`#${id}`);
        await page.mouse.down();
        await check(`#${id}`);
        await page.mouse.up();
      }
      await page.close();
    }
    expect(seen).toBeGreaterThan(20);
  } finally {
    await browser.close();
    app.remove();
  }
});

// ---- alpha and mix

const COLOURS: R = { format: 2, modes: { theme: ["light", "dark"] }, colors: { ink: { base: "#336699", modes: { theme: { dark: "#cc9900" } } }, paper: "#ffffff" } };
const CALLS: [js: string, sass: string][] = [
  ["alpha(vars.colors.ink, 0.2)", "df.alpha(df.$color-ink, 0.2)"],
  ['alpha(vars.colors.ink, "20%")', "df.alpha(df.$color-ink, 20%)"],
  ['alpha("#8d5bed", 0.5)', 'df.alpha(string.unquote("#8d5bed"), 0.5)'],
  ['alpha("red", "var(--a)")', "df.alpha(red, var(--a))"],
  ["mix(vars.colors.ink, vars.colors.paper)", "df.mix(df.$color-ink, df.$color-paper)"],
  ['mix(vars.colors.ink, vars.colors.paper, "30%")', "df.mix(df.$color-ink, df.$color-paper, 30%)"],
  ['mix("red", "blue", "0%")', "df.mix(red, blue, 0%)"],
  ['mix("red", "blue", "100%")', "df.mix(red, blue, 100%)"],
  ['mix("red", "blue", "calc(var(--b) * 1%)")', "df.mix(red, blue, calc(var(--b) * 1%))"],
];
const WRONG: [js: string, sass: string][] = [
  ['alpha("red", "half")', 'df.alpha(red, "half")'],
  ['alpha("red", "2px")', 'df.alpha(red, "2px")'],
  ['alpha("red", "")', 'df.alpha(red, "")'],
  ['mix("red", "blue", 0.3)', "df.mix(red, blue, 0.3)"],
  ['mix("red", "blue", "150%")', "df.mix(red, blue, 150%)"],
  ['mix("red", "blue", "half")', 'df.mix(red, blue, "half")'],
];

it("alpha() and mix() write SCSS's text and stop with its words", async () => {
  const r = await run(ADAPTERS, COLOURS);
  const app = appOf(r, APPS);
  const dir = mkdtempSync(join(tmpdir(), "refract-modes-"));
  try {
    for (const [p, t] of Object.entries(r["outputs"].scss as Record<string, string>)) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), t);
    }
    const sass = (body: string): string => compileString(`@use "sass:string";\n@use "scss/api" as df;\n${body}`, { loadPaths: [dir] }).css;
    const say = (env: string, calls: readonly string[]): string[] => {
      const out = app.node(
        "say.mjs",
        `process.env.NODE_ENV = "${env}";\nconst { alpha, mix, vars } = await import("${PACKAGE}/styled");\nconst say = (f) => { try { return f(); } catch (e) { return e.message; } };\nprocess.stdout.write(JSON.stringify([${calls.map((c) => `say(() => ${c})`).join(",")}]));\n`,
      );
      expect(out.stderr).toBe("");
      return JSON.parse(out.stdout) as string[];
    };
    say("development", CALLS.map(([js]) => js)).forEach((got, i) => expect(sass(`x { v: ${CALLS[i]![1]}; }`), CALLS[i]![0]).toContain(`v: ${got};`));
    say("development", WRONG.map(([js]) => js)).forEach((got, i) => {
      expect(() => sass(`x { v: ${WRONG[i]![1]}; }`), WRONG[i]![0]).toThrow(got);
    });
    expect(say("production", WRONG.map(([js]) => js))).toEqual(["oklch(from red l c h / half)", "oklch(from red l c h / 2px)", "oklch(from red l c h / )", "color-mix(in oklch, red 0.3, blue)", "color-mix(in oklch, red 150%, blue)", "color-mix(in oklch, red half, blue)"]);
    const none = say("development", ["alpha(vars.colors.nope, 0.2)", "mix(vars.colors, 'red')", "alpha('red', NaN)", "alpha('red', '0.2')"]);
    expect(none).toEqual([
      "alpha(): the colour is undefined; a wrong key of vars gives undefined, a group is an object (its own value is under `base`)",
      "mix(): the colour is object; a wrong key of vars gives undefined, a group is an object (its own value is under `base`)",
      "alpha(): the alpha NaN is no number or percentage; write 0.2 or 20%.",
      'alpha(): the alpha "0.2" is no number or percentage; write 0.2 or 20%.',
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    app.remove();
  }
});

it.skipIf(!BROWSER)("alpha() and mix() compute as SCSS's do, and follow the mode", async () => {
  const r = await run(ADAPTERS, COLOURS);
  const app = appOf(r, APPS);
  const dir = mkdtempSync(join(tmpdir(), "refract-modes-"));
  const browser = await chromium.launch();
  try {
    for (const [p, t] of Object.entries(r["outputs"].scss as Record<string, string>)) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), t);
    }
    const calls = CALLS.filter(([js]) => js.includes("vars"));
    const sass = compileString(`@use "scss/api" as df;\n${calls.map(([, s], i) => `.s${i} { color: ${s}; }`).join("\n")}`, { loadPaths: [dir] }).css;
    const { text, html } = render(app, `h("div", null, ${calls.map(([js], i) => `h(component.i\`color: \${styled.${js.replace(/vars\./g, "styled.vars.")}};\`, { key: ${i}, id: "h${i}" })`).join(", ")})`);
    const classes = calls.map((_, i) => new RegExp(`id="h${i}" class="([\\w -]+)"|class="([\\w -]+)" id="h${i}"`).exec(html)!).map((m) => m[1] ?? m[2]!);
    const page = await browser.newPage();
    const each = (theme: string): string => calls.map((_, i) => `<i class="s${i}" id="s${i}-${theme}"></i><i class="${classes[i]}" id="h${i}-${theme}"></i>`).join("");
    await page.setContent(`<!doctype html><style>${r["outputs"].css["theme.css"] as string}\n${sass}\n${text}</style><div data-df-theme="light">${each("light")}</div><div data-df-theme="dark">${each("dark")}</div>`);
    const colour = (id: string): Promise<string> => page.evaluate((id) => getComputedStyle(document.getElementById(id)!).color, id);
    for (let i = 0; i < calls.length; i++) {
      const [light, dark] = [await colour(`h${i}-light`), await colour(`h${i}-dark`)];
      expect(light, calls[i]![0]).toBe(await colour(`s${i}-light`));
      expect(dark, calls[i]![0]).toBe(await colour(`s${i}-dark`));
      expect(light).toMatch(/^oklch/);
      expect(light, calls[i]![0]).not.toBe(dark);
    }
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
    app.remove();
  }
});

// ---- tags, unknown names, bundles, types

it("works as css does: interpolations, a missing `;`, other helpers", async () => {
  const r = await run([{ use: "styled-components" }], { ...EVERY, breakpoints: { md: 768 } });
  const app = appOf(r, SC);
  try {
    const { text } = render(
      app,
      `h(component.div\`\${styled.mode.theme.dark\`width: \${(p) => p.w}px; \${styled.state.busy\`\${styled.media.up("md")\`height: \${false}\${0}\`}\`}\`} margin: 0; \${styled.state.busy\`color: red // why\`} padding: 0; \${styled.mode.quiet.true\`order: 1\`} gap: 0;\`, { w: 7 })`,
    );
    const lines = linesOf(sheetOf(text)).map((x) => x.line(x.item.replace(/\.[\w-]+/, "&"))).filter((l) => !l.includes("data-styled"));
    for (const own of ["margin:0", "padding:0", "gap:0"]) expect(lines.some((l) => l.includes(own)), own).toBe(true);
    expect(lines.some((l) => l.includes("width:7px") && l.includes("data-df-theme"))).toBe(true);
    expect(lines.some((l) => /width>=\s*768px/.test(l) && l.includes("aria-busy") && l.includes("data-df-theme") && l.includes("height:0"))).toBe(true);
    expect(text).not.toContain("undefined");
  } finally {
    app.remove();
  }
});

it("an unknown mode, value or state says which there are, in development only", async () => {
  const r = await run([{ use: "styled-components" }], EVERY);
  const app = appOf(r, SC);
  const say = (expression: string, env: string): string => {
    const out = app.node("say.mjs", `process.env.NODE_ENV = "${env}";\nconst { mode, state, mix } = await import("${PACKAGE}/styled/helpers");\ntry { process.stdout.write(JSON.stringify(${expression}) ?? ""); } catch (e) { process.stdout.write(e.message); }\n`);
    expect(out.stderr).toBe("");
    return out.stdout;
  };
  try {
    const rows: [string, string][] = [
      ["mode.nope.dark`a: b;`", 'mode: unknown mode "nope": this theme has "theme", "highContrast", "tone", "size", "quiet"'],
      ["mode.theme.dim`a: b;`", 'mode.theme: unknown value "dim": "theme" has "light", "dark"'],
      ["mode.theme.constructor2.global`a: b;`", 'mode.theme: unknown value "constructor2": "theme" has "light", "dark"'],
      ["mode.theme.dim.selector", 'mode.theme: unknown value "dim": "theme" has "light", "dark"'],
      ["mode.dark`a: b;`", 'mode: unknown mode "dark": this theme has "theme"'],
      ["state.nope`a: b;`", 'state: unknown state "nope": this theme has '],
    ];
    // a proxy that answers `then` never lets an `await` end
    for (const env of ["development", "production"]) expect(say("(await Promise.all([mode, mode.theme, state, mode.nope])).length", env)).toBe("4");
    expect(say('mix("a", "30%")', "development")).toBe('mix(): the colour is 30%; write the colours first: mix(a, b, "30%")');
    for (const [expression, message] of rows) {
      expect(say(expression, "development"), expression).toContain(message);
      expect(say(expression, "production"), expression).toBe(expression.endsWith("selector") ? '""' : "[]");
    }
    expect(say("mode.theme.dark({ a: 1 })", "development")).toBe('the helper for mode.theme.dark takes its block in backticks: ${mode.theme.dark`color: red;`}');
    expect(say("[Object.keys(mode), Object.keys(mode.highContrast), Object.keys(JSON.parse(JSON.stringify(mode)))]", "development")).toBe('[["theme","highContrast","tone","size","quiet"],["false","true"],["theme","highContrast","tone","size","quiet"]]');
  } finally {
    app.remove();
  }
});

it("a bundle that uses no mode or state ships none of them", async () => {
  const three: R = { format: 2, breakpoints: { md: 768 }, modes: { theme: EVERY["modes"].theme, highContrast: EVERY["modes"].highContrast, tone: EVERY["modes"].tone }, colors: { a: EVERY["colors"].a, b: EVERY["colors"].b, c: EVERY["colors"].c }, components: EVERY["components"] };
  const r = await run([{ use: "styled-components" }], three);
  const app = appOf(r, SC);
  try {
    const bundle = async (code: string): Promise<{ text: string; gzip: number }> => {
      const out = await esbuild({ stdin: { contents: code, resolveDir: app.root }, bundle: true, minify: true, write: false, format: "esm", define: { "process.env.NODE_ENV": '"production"' } });
      return { text: out.outputFiles[0]!.text, gzip: gzipSync(out.outputFiles[0]!.contents, { level: 9 }).length };
    };
    const sizes: Record<string, number> = {};
    for (const [name, code] of [["widths", "x = media.widths"], ["modes", "x = mode"], ["states", "x = state"], ["colours", "x = [alpha, mix]"]]) {
      const { text, gzip } = await bundle(`import { media, mode, state, alpha, mix } from "${PACKAGE}/styled";\nglobalThis.${code};`);
      sizes[name!] = gzip;
      expect(text.includes("data-df-theme"), name).toBe(name === "modes");
      expect(text.includes("aria-disabled"), name).toBe(name === "states");
      expect(text, name).not.toContain("styled-components");
    }
    expect(sizes["widths"]).toBeLessThan(400);
    expect(sizes["colours"]).toBeLessThan(200);
    console.log("gzip bytes of a three-mode theme:", sizes);
  } finally {
    app.remove();
  }
});

const APP = (from: string): string => `import { styled, css, createGlobalStyle } from "styled-components";
import { alpha, mix, mode, state, vars } from "${from}";

export const A = styled.a<{ w: number }>\`
  \${mode.theme.dark<{ w: number }>\`border-color: \${alpha(vars.colors.a, 0.2)}; width: \${(p) => p.w}px;\`}
  \${state.hover\`color: \${mix(vars.colors.a, "red", "30%")};\`}
  \${state.focusVisible<{ w: number }>\`width: \${(p) => {
    // @ts-expect-error the props are typed, not any
    const s: string = p.w;
    return s;
  }};\`}
  \${mode.highContrast.true\`color: \${alpha("red", "var(--a)")};\`}
\`;
export const b = css\`\${mode.tone.danger\`color: red;\`}\`;
export const c = createGlobalStyle\`\${mode.theme.dark.global\`--x: 1;\`}\`;
export const s: string = mode.theme.dark.selector + state.hover.selector + mix("a", "b") + alpha("a", "20%");
// @ts-expect-error no such mode
mode.nope;
// @ts-expect-error no such value
mode.theme.dim;
// @ts-expect-error no such value
mode.highContrast.dark;
// @ts-expect-error no such state
state.nope;
// @ts-expect-error a global form has no global form
mode.theme.dark.global.global;
// @ts-expect-error the selector is read only
mode.theme.dark.selector = "";
// @ts-expect-error no amount
alpha("red", "half");
// @ts-expect-error a share is a percentage
mix("red", "blue", 0.3);
`;

it("is typed under NodeNext and Bundler, from declarations and from sources", async () => {
  const r = await run([{ use: "styled-components" }, { use: "styled-components", name: "ts", js: false }], EVERY);
  expect(errors(r)).toEqual([]);
  const app = appOf(r, [{ use: "styled-components" }, { use: "styled-components", name: "ts" }]);
  const bare = await run(SC, { format: 2 });
  const none = appOf(bare, SC);
  try {
    for (const from of [`${PACKAGE}/styled`, `${PACKAGE}/ts/styled`]) {
      writeFileSync(join(app.root, "use.tsx"), APP(from));
      for (const [module, moduleResolution] of [["ESNext", "Bundler"], ["NodeNext", "NodeNext"]])
        expect(typecheck(app.root, ["use.tsx"], { module, moduleResolution }), `${from} ${moduleResolution}`).toEqual([]);
    }
    writeFileSync(join(none.root, "use.ts"), `import { mode, state } from "${PACKAGE}/styled";\n// @ts-expect-error no modes here\nmode.theme;\nstate.hover;\n`);
    expect(typecheck(none.root, ["use.ts"], { module: "ESNext", moduleResolution: "Bundler" })).toEqual([]);
  } finally {
    app.remove();
    none.remove();
  }
});

it("the README's example is typed and runs", async () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const [, example] = /## Modes, states and colours\n[\s\S]*?```tsx\n([\s\S]*?)```/.exec(readme) ?? [];
  expect(example).toBeDefined();
  const r = await run(SC, { format: 2, modes: { theme: ["light", "dark"] }, colors: { ink: "#111111" }, components: { tip: { css: { color: "red" } } } });
  expect(errors(r)).toEqual([]);
  const app = appOf(r, SC);
  try {
    writeFileSync(join(app.root, "card.tsx"), example!.replace(/"\.\/refract\/styled"/g, `"${PACKAGE}/styled"`));
    expect(typecheck(app.root, ["card.tsx"], { module: "ESNext", moduleResolution: "Bundler" })).toEqual([]);
  } finally {
    app.remove();
  }
});

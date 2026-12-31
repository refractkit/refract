// The SCSS `mode()` mixin against the tokens, by matching: every nesting of a mode's setters (none, or an attribute's value, or a part's `sets`) on the root, two ancestors and the element, with each bound query on and
// off. On each element the `mode()` rules that match must be exactly the value the CSS tokens have there; at the top level the inherited value must be that one too. The scss package is read from its build, and its
// own Sass compiles the app's stylesheet (`pnpm -r build` first).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { withPage } from "../src/index.ts";
import { pageOf } from "../src/worked.ts";

const fromScss = createRequire(new URL("../../refract-scss/package.json", import.meta.url));

const ink = (modes: Record<string, unknown>) => ({ base: "#111111", modes });
const THEME = {
  format: 2,
  modes: {
    theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" } },
    // bound to nothing: the default is what applies where nothing sets the mode
    size: ["md", "lg"],
    quiet: { values: [true] },
    dense: { values: [true], bind: { true: "(prefers-contrast: more)" } },
    tone: { values: ["neutral", "danger", "red"], bind: { danger: "(prefers-reduced-motion: reduce)", red: "(prefers-contrast: more)" } },
  },
  colors: { size: ink({ size: { lg: "#666666" } }), quiet: ink({ quiet: { true: "#777777" } }), theme: ink({ theme: { dark: "#222222" } }), dense: ink({ dense: { true: "#333333" } }), tone: ink({ tone: { danger: "#444444", red: "#555555" } }) },
  components: {
    menu: { parts: { root: { css: { margin: 0 }, sets: { tone: "red" } } } },
    box: { axes: { kind: ["plain", "soft"] }, parts: { root: { css: { margin: 0 }, sets: { tone: "red" }, when: [{ if: { axis: { kind: "soft" } }, sets: { tone: "danger" } }] } } },
  },
};

/** What one level of a chain carries: a class and attributes. */
interface Setter {
  name: string;
  cls?: string;
  attrs: Record<string, string>;
}
const none: Setter = { name: "-", attrs: {} };
const attr = (mode: string, value: string): Setter => ({ name: value, attrs: { [`data-df-${mode}`]: value } });
const MENU: Setter = { name: "menu", cls: "df-menu", attrs: {} };
const SOFT: Setter = { name: "box-soft", cls: "df-box", attrs: { "data-df-box-kind": "soft" } };

const MODES: { mode: string; values: string[]; kinds: Setter[]; media: Media[] }[] = [];
type Media = { colorScheme: "light" | "dark"; contrast: "more" | "no-preference"; reducedMotion: "reduce" | "no-preference" };
const OFF: Media = { colorScheme: "light", contrast: "no-preference", reducedMotion: "no-preference" };
MODES.push(
  { mode: "theme", values: ["light", "dark"], kinds: [attr("theme", "light"), attr("theme", "dark")], media: [OFF, { ...OFF, colorScheme: "dark" }] },
  { mode: "dense", values: ["false", "true"], kinds: [attr("dense", "false"), attr("dense", "true"), { name: "bare", attrs: { "data-df-dense": "" } }], media: [OFF, { ...OFF, contrast: "more" }] },
  { mode: "size", values: ["md", "lg"], kinds: [attr("size", "md"), attr("size", "lg")], media: [OFF] },
  { mode: "quiet", values: ["false", "true"], kinds: [attr("quiet", "false"), attr("quiet", "true"), { name: "bare", attrs: { "data-df-quiet": "" } }], media: [OFF] },
  {
    mode: "tone",
    values: ["neutral", "danger", "red"],
    kinds: [attr("tone", "neutral"), attr("tone", "danger"), attr("tone", "red"), MENU, SOFT, { name: "box", cls: "df-box", attrs: {} }, { ...MENU, name: "menu+neutral", attrs: { "data-df-tone": "neutral" } }, { ...SOFT, name: "box-soft+red", attrs: { ...SOFT.attrs, "data-df-tone": "red" } }],
    media: [OFF, { ...OFF, reducedMotion: "reduce" }, { ...OFF, contrast: "more" }, { ...OFF, contrast: "more", reducedMotion: "reduce" }],
  },
);

let sheet = "";
let dir = "";
beforeAll(async () => {
  const { scss } = fromScss("./dist/index.cjs");
  const r = await build(THEME as never, { prefix: "df", adapters: [{ use: "css" }, { use: "scss" }] } as never, { adapters: { css, scss } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  dir = mkdtempSync(join(tmpdir(), "refract-scss-mode-"));
  const app = [
    '@use "api" as df;',
    ...MODES.flatMap(({ mode, values }) => values.map((v) => `.probe { @include df.mode(${mode}, "${v}") { --m-${mode}-${v}: 1; } }`)),
    ...MODES.flatMap(({ mode, values }) => values.map((v) => `@include df.mode(${mode}, "${v}") { --t-${mode}: ${v}; }`)),
  ].join("\n");
  for (const [path, contents] of Object.entries({ ...(r.outputs["scss"] as Record<string, string>), "scss/app.scss": app })) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), contents);
  }
  sheet = `${r.outputs["css"]!["theme.css"] as string}\n${fromScss("sass").compile(join(dir, "scss/app.scss")).css as string}`;
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const open = (s: Setter, id = ""): string => `<div${id}${s.cls === undefined ? "" : ` class="${s.cls}"`}${Object.entries(s.attrs).map(([k, v]) => ` ${k}="${v}"`).join("")}>`;

interface Read {
  chain: string;
  tokens: string;
  matched: string[];
  top: string;
}

/** Every chain `root > grandparent > parent > element` of the mode's setters, read in each media state. A part's class is left off the root. */
async function read(engine: "chromium" | "webkit", { mode, values, kinds, media }: (typeof MODES)[number]): Promise<Read[]> {
  const all = [none, ...kinds];
  const out: Read[] = [];
  for (const root of all.filter((s) => s.cls === undefined)) {
    const chains = all.flatMap((g) => all.flatMap((p) => all.map((e) => [g, p, e] as const)));
    const refs = values.map((v) => `<div id="ref-${v}" data-df-${mode}="${v}"></div>`).join("");
    const body = chains.map(([g, p, e], i) => `${open(g)}${open(p)}${open({ ...e, cls: `probe ${e.cls ?? ""}` }, ` id="c${i}"`)}</div></div></div>`).join("");
    const html = pageOf(sheet, refs + body).replace("<html>", `<html${Object.entries(root.attrs).map(([k, v]) => ` ${k}="${v}"`).join("")}>`);
    await withPage(engine, html, async (page) => {
      for (const m of media) {
        await page.emulateMedia(m);
        const got = await page.evaluate(
          ({ mode, values, count }) => {
            const style = (id: string) => getComputedStyle(document.getElementById(id)!);
            const value = new Map(values.map((v) => [style(`ref-${v}`).getPropertyValue(`--df-color-${mode}`).trim(), v]));
            return {
              distinct: value.size,
              media: [matchMedia("(prefers-color-scheme: dark)").matches, matchMedia("(prefers-contrast: more)").matches, matchMedia("(prefers-reduced-motion: reduce)").matches],
              rows: Array.from({ length: count }, (_, i) => {
                const s = style(`c${i}`);
                return { tokens: value.get(s.getPropertyValue(`--df-color-${mode}`).trim()) ?? "?", matched: values.filter((v) => s.getPropertyValue(`--m-${mode}-${v}`).trim() === "1"), top: s.getPropertyValue(`--t-${mode}`).trim() };
              }),
            };
          },
          { mode, values, count: chains.length },
        );
        expect([got.distinct, got.media]).toEqual([values.length, [m.colorScheme === "dark", m.contrast === "more", m.reducedMotion === "reduce"]]);
        const on = [m.colorScheme === "dark" && "dark", m.contrast === "more" && "contrast", m.reducedMotion === "reduce" && "motion"].filter(Boolean).join("+") || "no query";
        got.rows.forEach((row, i) => out.push({ chain: `${[root, ...chains[i]!].map((s) => s.name).join(" > ")} (${on})`, ...row }));
      }
    });
  }
  return out;
}

/** How many levels of a chain set the mode. */
const switches = (chain: string): number => chain.replace(/ \(.*/, "").split(" > ").filter((n) => n !== "-").length;

describe.each(["chromium", "webkit"] as const)("mode() and the tokens, %s", (engine) => {
  it.each(MODES.map((m) => [m.mode, m] as const))("%s: the rules that match are the tokens' value", async (_, m) => {
    const rows = await read(engine, m);
    const wrong = rows.filter((r) => r.matched.length !== 1 || r.matched[0] !== r.tokens);
    // exact to three setters inside one another; a fourth can be one switch too many
    expect(wrong.filter((r) => switches(r.chain) <= 3)).toEqual([]);
    // at the top level the value is inherited, at any depth
    expect(rows.filter((r) => r.top !== r.tokens)).toEqual([]);
    // every miss past that: a stale rule matches, beside the right one, or for the default of an unbound mode in its place (v, other, v, other from the root)
    const either = m.mode === "size" || m.mode === "quiet";
    for (const r of wrong) expect([[2, true], ...(either ? [[1, false]] : [])], r.chain).toContainEqual([r.matched.length, r.matched.includes(r.tokens)]);
  });
});

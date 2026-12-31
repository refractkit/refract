// `_maps.scss` read back through real Sass compilers: every query, selector, attribute and name against the CSS adapter's theme.css and the manifest.
import { beforeAll, describe, expect, it } from "vitest";
import { CORE_STATE_MEMBERS } from "@refractkit/core/adapter";
import { fixtures } from "@refractkit/conformance";
import { sassValue } from "../src/sass.js";
import { built, compileAll, leaves, VERSIONS } from "./built.js";
import type { Built, R } from "./built.js";

const ALL = await fixtures();

const states = [...Object.keys(CORE_STATE_MEMBERS), "engaged", "busy"];
const only = (name: string, css: R): R => ({ parts: { root: { ...css, ...(name !== "" && { use: [name] }) } } });
/** Every condition the maps hold, each used: what the conformance fixtures don't have. */
const EVERY: R = {
  format: 2,
  breakpoints: { sm: "640px", md: "48rem", lg: "1024px" },
  containers: { card: { sizes: { md: "440px", sm: "280px" } }, aside: { sizes: { sm: "200px" } } },
  modes: { theme: { values: ["light", "dark", "sharp"], scheme: { sharp: "light" }, bind: { sharp: "(prefers-contrast: more)", dark: "(prefers-color-scheme: dark)" } }, contrast: { values: [true], bind: { true: "(prefers-contrast: more)" } } },
  states: { hover: [{ data: "hovered" }], engaged: [{ state: "hover" }, { state: "focusVisible" }], busy: [{ aria: "busy" }] },
  colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee", sharp: "#000000" } } }, edge: { base: "#222222", modes: { contrast: { true: "#000000" } } } },
  animation: { keyframes: { fadeIn: { from: { opacity: 0 }, to: { opacity: 1 } } } },
  typography: {
    fontFamily: `"A B", serif`,
    mixins: {
      lead: { css: { color: { ref: "colors.ink" }, fontWeight: 700, userSelect: "none" }, states: { hover: { css: { textDecoration: "underline" } } } },
      loud: { css: { letterSpacing: "2px" } },
      calm: { css: { fontWeight: 300 }, states: { hover: { use: ["typography.mixins.loud"] } } },
      plain: { use: ["typography.mixins.lead"], css: { fontFamily: { ref: "typography.fontFamily" }, fontWeight: 400 } },
    },
  },
  components: {
    // each state on a part with a disabled entry, which is where hover and active are guarded
    ...Object.fromEntries(states.map((s, i) => [`s${i}`, only("", { states: { disabled: { css: { opacity: 0.2 } }, ...(s !== "disabled" && { [s]: { css: { color: "red" } } }) } })])),
    text: only("typography.mixins.plain", {}),
    wide: only("", {
      at: { sm: { css: { opacity: 1 } }, md: { css: { opacity: 0.9 } }, lg: { css: { opacity: 0.8 } } },
      when: [
        ...["sm", "md", "lg"].flatMap((bp) => [{ if: { at: { max: bp } }, css: { margin: 0 } }, { if: { at: { only: bp } }, css: { padding: 0 } }]),
        { if: { container: { card: "sm" } }, css: { zIndex: 1 } },
        { if: { container: { card: "md" } }, css: { zIndex: 2 } },
      ],
    }),
  },
};

const WALK = `@mixin walk($value, $path) {
  @if meta.type-of($value) == "map" {
    @each $k, $v in $value { @include walk($v, "#{$path}|#{$k}"); }
  } @else {
    @if meta.type-of($value) == "list" {
      $i: 0;
      @each $v in $value { @include walk($v, "#{$path}|#{$i}"); $i: $i + 1; }
    } @else {
      x { k: "#{$path}"; v: #{$value}; }
    }
  }
}
${["breakpoints", "queries", "containers", "modes", "states", "keyframes", "typography"].map((n) => `@include walk(df.$${n}, "${n}");`).join("\n")}
`;

/** The read leaves as the nested object the maps are (a list is an object by index). */
function tree(read: Map<string, string>): R {
  const out: R = {};
  for (const [key, value] of read) {
    const keys = key.split("|");
    let at = out;
    for (const k of keys.slice(0, -1)) at = at[k] ??= {};
    at[keys.at(-1)!] = value;
  }
  return out;
}
const list = (x: R | undefined): any[] => Object.values(x ?? {}); // eslint-disable-line @typescript-eslint/no-explicit-any
const entries = (x: R | undefined): [string, any][] => Object.entries(x ?? {}); // eslint-disable-line @typescript-eslint/no-explicit-any

function check(b: Built, m: R): void {
  const sheet = b.sheet;
  // breakpoints and queries: the manifest's numbers and queries, and no width query of the sheet is missing
  expect(Object.keys(m.breakpoints ?? {})).toEqual(Object.keys(b.manifest.breakpoints));
  for (const [name, bp] of entries(b.manifest.breakpoints)) {
    expect([m.breakpoints[name], m.queries.up[name]]).toEqual([`${bp.px}px`, bp.query]);
    expect(m.queries.down[name]).toBe(`(width < ${m.breakpoints[name]})`);
  }
  const queries = ["up", "down", "only"].flatMap((e) => list(m.queries?.[e]));
  for (const [, q] of sheet.matchAll(/@media (\([^{]*width[^{]*\)) \{/g)) {
    // a range between two breakpoints is the next step's `media-between()`: its two widths are breakpoints
    const [, lo, hi] = /^\((\S+) <= width < (\S+)\)$/.exec(q!) ?? [];
    if (lo === undefined || queries.includes(q!)) expect(queries).toContain(q);
    else for (const w of [lo, hi]) expect(list(m.breakpoints)).toContain(w);
  }
  // containers
  expect(Object.keys(m.containers ?? {})).toEqual(Object.keys(b.manifest.containers));
  for (const [name, c] of entries(b.manifest.containers)) {
    const mine = m.containers[name];
    expect([mine.anchor, mine.type, entries(mine.sizes).map(([k, v]) => [k, parseFloat(v)])]).toEqual([c.anchor, c.type, entries(c.sizes).sort(([, x], [, y]) => x - y)]);
  }
  // modes
  expect(Object.keys(m.modes ?? {})).toEqual(Object.keys(b.manifest.modes));
  for (const [name, x] of entries(b.manifest.modes)) {
    const mine = m.modes[name];
    expect([mine.attribute, mine.default, list(mine.values), mine.media]).toEqual([x.attribute, String(x.default), x.values.map(String), x.bind]);
    expect(Object.keys(mine.selectors)).toEqual(x.values.map(String));
    for (const [value, selector] of entries(mine.selectors)) if (value !== mine.default) expect(sheet, selector).toContain(selector);
    for (const q of list(mine.media)) expect(sheet).toContain(`@media ${q} {\n    ${mine.unset} {`);
  }
  // keyframes
  for (const name of list(m.keyframes)) expect(sheet).toContain(`@keyframes ${name} {`);
  expect(list(m.keyframes)).toHaveLength([...sheet.matchAll(/@keyframes /g)].length);
}

const THEMES = [...ALL.map((f) => [f.name, f.theme, f.themes] as const), ["every condition", EVERY, undefined] as const];
const BUILT: Built[] = [];
const READ: R[][] = [];
beforeAll(async () => {
  for (const [, theme, themes] of THEMES) BUILT.push(await built(theme, themes));
  const all = await Promise.all(VERSIONS.map((v) => compileAll(BUILT.map((b) => ({ files: b.files, body: WALK })), v)));
  BUILT.forEach((_, i) => READ.push(all.map((results) => tree(leaves(results[i]!)))));
});

describe.each(THEMES.map(([name], i) => [name, i] as const))("%s", (name, i) => {
  let b: Built;
  let read: R[];
  beforeAll(() => {
    b = BUILT[i]!;
    read = READ[i]!;
  });

  it("is the same on every Sass, and is what theme.css and the manifest say", () => {
    expect(read[1]).toEqual(read[0]);
    expect(read[2]).toEqual(read[0]);
    check(b, read[0]!);
  });

  if (name === "every condition")
    it("holds each condition as the sheet prints it", () => {
      const m = read[0]!;
      for (const edge of ["up", "down", "only"]) for (const q of list(m.queries[edge])) expect(b.sheet, q).toContain(`@media ${q} {`);
      expect(m.queries.only.sm).toBe("(640px <= width < 768px)");
      for (const size of list(m.containers.card.sizes)) expect(b.sheet).toContain(`@container ${m.containers.card.name} (width >= ${size}) {`);
      expect(b.sheet).toContain(`.${m.containers.card.anchor} {`);
      expect(Object.keys(m.states)).toEqual(b.model.context.vocabulary.states.map((s) => b.core.kebab(s.name)));
      expect(Object.keys(m.states)).toContain("focus-visible");
      for (const [state, s] of entries(m.states))
        for (const half of list(s)) {
          // on the part that has this state, not anywhere in the sheet
          expect(b.sheet, state).toContain(`.df-s${states.indexOf(state.replace(/-(.)/g, (_, c: string) => c.toUpperCase()))}${half.selector} {`);
          if (half.media !== undefined) expect(b.sheet).toContain(`@media ${half.media} {`);
        }
      expect(list(m.states.hover).map((h) => h.media)).toEqual(["(hover: hover)"]);
      expect(list(m.states.engaged).map((h) => h.media)).toEqual([undefined, "(hover: hover)"]);
      expect(Object.keys(m.containers)).toEqual(Object.keys(b.manifest.containers));
      expect(m.modes.theme.media).toEqual({ sharp: "(prefers-contrast: more)", dark: "(prefers-color-scheme: dark)" });
      // presets: the base declarations only, what is used folded in, each line one the sheet has
      expect(m.typography.plain).toEqual({ color: "var(--df-color-ink)", "-webkit-user-select": "none", "user-select": "none", "font-family": "var(--df-font)", "font-weight": "400" });
      expect(Object.keys(m.typography.plain)).toEqual(["color", "-webkit-user-select", "user-select", "font-family", "font-weight"]);
      expect(m.typography.lead["text-decoration"]).toBeUndefined();
      expect(m.typography.calm).toEqual({ "font-weight": "300" });
      for (const [property, value] of entries(m.typography.plain)) expect(b.sheet).toContain(`${property}: ${value};`);
      expect(m.keyframes).toEqual({ "fade-in": "df-fade-in" });
      expect(m.modes.contrast.media).toEqual({ true: "(prefers-contrast: more)" });
    });
});

describe("_maps.scss", () => {
  it("is the golden file for the worked example", async () => {
    const b = BUILT[0]!;
    await expect(b.files["scss/_maps.scss"]).toMatchFileSnapshot("golden/worked-example/_maps.scss");
  });
  it("a breakpoint of width 0 has the manifest's query, and a string keeps its #{", async () => {
    const b = await built({ format: 2, breakpoints: { xs: 0, md: 768 } });
    expect(b.files["scss/_maps.scss"]).toContain(`"xs": "${b.manifest.breakpoints.xs.query}"`);
    expect(sassValue(new Map([["a#{b}", '"c"']]))).toContain('"a\\#{b}"');
  });
  it("writes a list of one value with its comma and an empty map as ()", async () => {
    const b = await built({ format: 2, colors: { ink: "#000000" } });
    expect(b.files["scss/_maps.scss"]).toContain("$breakpoints: ();");
    expect(b.files["scss/_maps.scss"]).toContain("$keyframes: ();");
    expect(sassValue(['"a"'])).toBe('("a",)');
  });
});

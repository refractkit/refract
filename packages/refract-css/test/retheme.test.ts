// Step 134a (M1.T4.S10 part 1): `retheme(seeds, { selector? })`, the function printed in `derivations.js`.
// The oracle (the spec's acceptance): for the worked example and three seed sets, `retheme(seeds).css` applied over `theme.css` gives, for every mode combination the sheet has, the same value for every token as a build of a child theme that `extends` the
// worked example with the same seeds. The method is the first of the spec's two: a small cascade resolver (`cascade.ts`) over the two sheets' rules (layers, specificity, source order, `var()` with its fallback, inherited custom properties), on a root
// element with a descendant that carries the mode attributes, per combination; colours within 0.05 dE and alpha 0.005, everything else (lengths, text) exactly.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { parseSheets, resolve } from "./cascade.ts";
import type { El } from "./cascade.ts";
import { loadModule } from "./load-module.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...path: string[]): Promise<R> => (await import(pathToFileURL(golden(...path)).href)) as R;
const worked = async (): Promise<R> => (await load("theme", "theme.ts"))["default"] as R;
const blue = async (): Promise<R> => (await load("theme", "brand-blue.ts"))["default"] as R;

const run = async (theme: R, island = true) => {
  const themes = island ? [{ name: "diffract", theme }, { name: "blue", theme: await blue(), route: "island" }] : [{ name: "diffract", theme }];
  const r = await build(theme as never, { prefix: "df", themes, adapters: ["css"] } as never, { adapters: { css }, theme: "diffract" } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.outputs["css"] as Record<string, string>;
};
/** The worked example with one more moded colour: a light/dark pair seed with a derived colour, an alias and a contrast pick over it (the worked example has no moded seed). */
const withPair = async (): Promise<R> => {
  const base = await worked();
  const { alpha, contrast, ref } = (await load("types", "builders.ts")) as R;
  return { ...base, colors: { ...base["colors"], edge: { base: ["#336699", "#99ccff"], soft: alpha("colors.edge", 0.5), on: contrast("colors.edge", [ref("colors.white"), ref("colors.neutral.900")]), line: ref("colors.edge.soft") } } };
};

type Data = {
  modes: Record<string, { attribute: string; values: (string | boolean)[]; default: string | boolean; bind?: Record<string, string> }>;
  seeds: Record<string, { token: string | null }>;
  scales: Record<string, { base: string; ratio?: string }>;
  tokens: Record<string, { variable: string; seed?: string; scale?: string; decls: { refs?: string[]; scope?: string }[] }>;
  resolved: Record<string, { source: string; pin?: unknown; fn: string; cells: { scope?: string; chain: string[] }[]; steps?: { fn: string; args: unknown[] }[]; args?: unknown[] }>;
};
interface Combo {
  name: string;
  attrs: Record<string, string>;
  media: string[];
}
/** Every combination of the modes the sheet has: each value as an attribute, and a bound mode also unset under each of its media conditions (the system's choice). */
function combos(data: Data): Combo[] {
  let out: Combo[] = [{ name: "", attrs: {}, media: [] }];
  for (const [m, info] of Object.entries(data.modes)) {
    const options: { label: string; attr?: string; media: string[] }[] = info.values.map((v) => ({ label: `${m}=${v}`, attr: String(v), media: [] }));
    if (info.bind !== undefined) {
      options.push({ label: `${m}=system`, media: [] });
      for (const [v, query] of Object.entries(info.bind)) options.push({ label: `${m}=system-${v}`, media: [query] });
    }
    out = out.flatMap((c) => options.map((o) => ({ name: `${c.name} ${o.label}`.trim(), attrs: { ...c.attrs, ...(o.attr !== undefined && { [info.attribute]: o.attr }) }, media: [...c.media, ...o.media] })));
  }
  return out;
}
/** The trees a combination is read in (the element read is the last): the modes on a descendant of the root, on the root itself, split over two nested elements, and an explicit value on the root under a descendant that sets the rest. With a selector class, S is that class: the element read, a descendant of the root, inside a section that has the modes, or having them itself. */
function trees(c: Combo, data: Data, cls?: string, island?: string): { name: string; chain: El[] }[] {
  const at = (attrs: Record<string, string>, own = false): El => ({ attrs, ...(own && cls !== undefined && { classes: [cls] }) });
  const entries = Object.entries(c.attrs);
  const half = Object.fromEntries(entries.slice(0, Math.ceil(entries.length / 2)));
  const rest = Object.fromEntries(entries.slice(Math.ceil(entries.length / 2)));
  if (cls !== undefined) return [
    { name: "S in the root", chain: [at({}), at({}, true)] },
    { name: "S inside a section with the modes", chain: [at({}), at(c.attrs), at({}, true)] },
    { name: "S with the modes itself", chain: [at({}), at(c.attrs, true)] },
    { name: "S with a mode element inside", chain: [at({}), at(half, true), at(rest)] },
  ];
  const first = Object.entries(data.modes)[0];
  // the island (scopes/blue.css, in refract.scopes.d1, after the layer retheme writes into): it keeps the tokens it re-declares, in its own mode sections too, and follows the retheme for the rest (Q850)
  if (island !== undefined) return [
    { name: "an island with a mode section inside", chain: [at({}), at({ [island]: "blue" }), at(c.attrs)] },
    { name: "an island with the modes itself", chain: [at({}), at({ [island]: "blue", ...c.attrs })] },
  ];
  return [
    { name: "on a descendant", chain: [at({}), at(c.attrs)] },
    { name: "on the root", chain: [at(c.attrs)] },
    { name: "split over two nested elements", chain: [at({}), at(half), at(rest)] },
    ...(first === undefined ? [] : [{ name: `the first mode explicit on the root (${first[1].values[0]}), the rest below`, chain: [at({ [first[1].attribute]: String(first[1].values[0]) }), at(c.attrs)] }]),
  ];
}

const OKLCH = /^oklch\(([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)$/;
/** The distance of two colours in OKLab, lightness 0-100 (alpha is not part of it). */
const dE = (a: number[], b: number[]): number => {
  const ab = (c: number[]): [number, number] => [c[1]! * Math.cos((c[2]! * Math.PI) / 180), c[1]! * Math.sin((c[2]! * Math.PI) / 180)];
  const [a1, b1] = ab(a);
  const [a2, b2] = ab(b);
  return 100 * Math.sqrt((a[0]! - b[0]!) ** 2 + (a1 - a2) ** 2 + (b1 - b2) ** 2);
};
/** The two values agree: colours within 0.05 dE and alpha 0.005, anything else exactly. */
function agree(a: string | undefined, b: string | undefined): boolean {
  if (a === b) return true;
  const x = OKLCH.exec(a ?? "");
  const y = OKLCH.exec(b ?? "");
  if (x === null || y === null) return false;
  return dE([+x[1]!, +x[2]!, +x[3]!], [+y[1]!, +y[2]!, +y[3]!]) <= 0.05 && Math.abs(+(x[4] ?? 1) - +(y[4] ?? 1)) <= 0.005;
}

/** The statement and the tokens layer of theme.css: the oracle resolves custom properties, and the rules after the tokens (step 165) hold selectors its resolver does not read. */
const tokensOf = (file: string): string => file.slice(0, file.indexOf("\n}\n", file.indexOf("@layer refract.tokens {")) + 3);

/** Per mode combination and tree: where `theme.css` + the patch disagrees with the child build (`wrong`), which tokens differ between the parent and the child (`differs`), and which variables the patch declares. */
function compare(files: Record<string, string>, data: Data, patch: string, child: Record<string, string>, cls?: string, island = false) {
  const isl = (f: Record<string, string>): string[] => (island ? [f["scopes/blue.css"]!] : []);
  const before = parseSheets(tokensOf(files["theme.css"]!), ...isl(files));
  const patched = parseSheets(tokensOf(files["theme.css"]!), ...isl(files), patch);
  // the island file is the deployed one (the parent's): it was built against the parent, and an island keeps what it re-declares, so the child's own main sheet with that file is what the page shows
  const wanted = parseSheets(tokensOf(child["theme.css"]!), ...isl(files));
  const attr = (data as unknown as { scopes: Record<string, { attribute: string }> }).scopes["blue"]?.attribute;
  if (island && attr === undefined) throw new Error("the data has no island");
  const names = Object.values(data.tokens).map((t) => t.variable);
  const differs = new Set<string>();
  const wrong: string[] = [];
  let seen = 0;
  for (const c of combos(data)) {
    const env = { media: c.media };
    for (const t of trees(c, data, cls, island ? attr : undefined)) {
      const plain = t.chain.map((e) => ({ attrs: e.attrs }));
      const [old, got, want] = [resolve(before, plain, env), resolve(patched, t.chain, env), resolve(wanted, plain, env)];
      for (const n of names) {
        seen++;
        if (!agree(old.get(n), want.get(n))) differs.add(n);
        if (!agree(got.get(n), want.get(n))) wrong.push(`${c.name} / ${t.name}: ${n} is ${got.get(n)}, the child build has ${want.get(n)}`);
      }
    }
  }
  const declared = new Set(patched.rules.slice(before.rules.length).flatMap((r) => r.decls.map(([n]) => n)));
  return { wrong, differs, declared, seen, names };
}

/** The variables a set of seeds re-declares, worked out from the data alone: the seeds' tokens, the steps of their scales, and everything that reads one, by a declaration's refs or a colour's source, chain and contrast candidates (a ladder step pinned to a plain colour reads nothing). */
function closure(data: Data, seeds: R): Set<string> {
  const keys: string[] = [];
  const walk = (v: unknown, p: string): void => {
    if (v !== null && typeof v === "object" && !Array.isArray(v)) for (const [k, x] of Object.entries(v)) walk(x, p === "" ? k : `${p}.${k}`);
    else keys.push(p);
  };
  walk(seeds, "");
  const seedKeys = keys.map((p) => (p in data.seeds ? p : `${p}.base` in data.seeds ? `${p}.base` : `${p}.ratio`));
  const set = new Set<string>();
  for (const [p, t] of Object.entries(data.tokens)) if ((t.seed !== undefined && seedKeys.includes(t.seed)) || (t.scale !== undefined && seedKeys.some((k) => k === data.scales[t.scale!]?.base || k === data.scales[t.scale!]?.ratio))) set.add(p);
  const reads = (p: string): string[] => {
    const own = (data.tokens[p]?.decls ?? []).filter((d) => d.scope === undefined).flatMap((d) => d.refs ?? []);
    const r = data.resolved[p];
    if (r === undefined || typeof r.pin === "string") return own;
    const steps = r.fn === "chain" ? r.steps! : [r];
    const picks = steps.flatMap((x) => (x.fn === "contrast" ? ((x.args as unknown[])[0] as string[]) : []));
    return [...own, r.source, ...r.cells.filter((c) => c.scope === undefined).flatMap((c) => c.chain), ...picks];
  };
  for (let grew = true; grew; ) {
    grew = false;
    for (const p of Object.keys(data.tokens)) {
      if (set.has(p) || !reads(p).some((q) => set.has(q))) continue;
      set.add(p);
      grew = true;
    }
  }
  return new Set([...set].map((p) => data.tokens[p]!.variable));
}

const SETS: { name: string; seeds: R; pair?: true; same: string[] }[] = [
  // the same lightness as the violet seed: a ladder anchors its curve on the seed's lightness, `retheme` keeps the step lightnesses the build computed (ADR 0003 decision 9, "a tenant seed far from the ladder's anchor stretches the ladder")
  { name: "the brand colour", seeds: { colors: { violet: { base: "oklch(56% 0.16 200)" } } }, same: ["--df-color-accent-on", "--df-color-tone-on-fill"] },
  { name: "a scale ratio with precision (and the bases of two scales)", seeds: { typography: { fontSize: { base: 18, scale: { ratio: 1.333 } } }, layout: { spacing: { base: 5 } } }, same: ["--df-text-xs"] },
  { name: "a light/dark pair on a moded colour", seeds: { colors: { edge: { base: ["#cc3366", "#ffaacc"] } } }, pair: true, same: ["--df-color-edge-on"] },
];

describe("retheme(seeds).css over theme.css equals a child build with the same seeds, per mode combination (the oracle)", () => {
  for (const set of SETS) {
    it(set.name, async () => {
      const parent = set.pair === true ? await withPair() : await worked();
      const files = await run(parent);
      const m = await loadModule(files);
      const data = m["data"] as Data;
      const { css: patch, vars } = m["retheme"](set.seeds) as { css: string; vars: Record<string, string> };
      const child = await run({ format: 2, extends: parent, ...set.seeds }, false);

      const { wrong, differs, declared, seen, names } = compare(files, data, patch, child);
      expect(wrong.slice(0, 8)).toEqual([]);
      expect(seen).toBeGreaterThan(names.length * 10);
      // no missing dependent: every token that differs between the parent and the child is re-declared. The set `css` declares is that set plus the tokens that follow from a moved seed and recompute to the same value (the brand set: accent.on picks the same ink; the scale set: a step that rounds to the same px)
      expect([...differs].filter((n) => !declared.has(n))).toEqual([]);
      expect(differs.size).toBeGreaterThan(0);
      expect(patch).toMatch(/^@layer refract\.scopes\.runtime \{/);
      // Q850: with the island loaded (scopes/blue.css, a mode section inside the island, the modes on the island itself), the island keeps the tokens it re-declares and follows the retheme for the rest
      const isl = compare(files, data, patch, child, undefined, true);
      expect(isl.wrong.slice(0, 8)).toEqual([]);
      expect(isl.seen).toBeGreaterThan(names.length * 5);
      expect(vars).toEqual({}); // no live seed in this theme
      // the set is the closure of the seeds over the data, worked out apart from retheme; what it declares beyond what differs recomputes to the same value (named)
      expect([...declared].sort()).toEqual([...closure(data, set.seeds)].sort());
      expect([...declared].filter((n) => !differs.has(n)).sort()).toEqual(set.same);
    });
  }
});

describe("ladders follow a re-seeded palette as the build does (Q839): the curve's lightness is computed per cell from that cell's seed", () => {
  const CASES: { name: string; colors: R; seeds: R; extra?: R; min?: number }[] = [
    { name: "a table ladder, a much lighter seed", colors: { brand: { ladder: "oklch(50% 0.15 250)" } }, seeds: { colors: { brand: { base: "oklch(88% 0.08 250)" } } } },
    { name: "a table ladder, a much darker seed", colors: { brand: { ladder: "oklch(50% 0.15 250)" } }, seeds: { colors: { brand: { base: "oklch(22% 0.08 40)" } } } },
    { name: "a table ladder on a neutral (the darker end of the table)", colors: { grey: { ladder: "oklch(55% 0.01 250)" } }, seeds: { colors: { grey: { base: "oklch(35% 0.02 250)" } } } },
    { name: "a linear ladder, a new lightness", colors: { brand: { base: "oklch(50% 0.15 250)", ladder: { curve: "linear" } } }, seeds: { colors: { brand: { base: "oklch(80% 0.12 100)" } } } },
    { name: "a table ladder over a light/dark pair: a new light-side lightness, the dark cell follows the dark seed", colors: { brand: { base: ["#336699", "#99ccff"], ladder: true } }, seeds: { colors: { brand: { base: ["oklch(75% 0.12 150)", "#e6f2ff"] } } } }, // a re-seeded pair keeps the parent's anchor in the merge (Q851), as retheme does
    { name: "a light/dark pair on a moded length", colors: {}, extra: { modes: { theme: ["light", "dark"] }, colors: { ink: "#111111", soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } }, borders: { radius: { md: [10, 20] } } }, seeds: { borders: { radius: { md: [14, 28] } } }, min: 0 },
    { name: "a live colour ladder (table steps): re-declared as the printed expression, the lightness of a table step from the new seed", colors: { brand: { base: "oklch(50% 0.15 250)", live: true, ladder: true } }, seeds: { colors: { brand: { base: "oklch(80% 0.1 100)" } } }, min: 5 },
    { name: "a live length scale: the base and the ratio", colors: {}, extra: { typography: { fontSize: { base: 16, live: true, scale: { ratio: 1.25 } } } }, seeds: { typography: { fontSize: { base: 18, scale: { ratio: 1.333 } } } }, min: 2 },
  ];
  for (const c of CASES) {
    it(c.name, async () => {
      const parent = { format: 2, colors: { ink: "#111111", ...c.colors }, ...c.extra };
      const files = await run(parent, false);
      const m = await loadModule(files);
      const { css: patch } = m["retheme"](c.seeds) as { css: string };
      const child = await run({ format: 2, extends: parent, ...c.seeds }, false);
      const r = compare(files, m["data"] as Data, patch, child);
      expect(r.wrong.slice(0, 5)).toEqual([]);
      expect(r.differs.size).toBeGreaterThan(c.min ?? 5);
    });
  }
});

describe("a selector: S is an element of the page, not the root", () => {
  it(".brand-b read in the root, inside a section with the modes, with the modes itself and with a mode element inside", async () => {
    const files = await run(await worked());
    const m = await loadModule(files);
    const seeds = { colors: { violet: { base: "oklch(56% 0.16 200)" } } };
    const { css: patch } = m["retheme"](seeds, { selector: ".brand-b" }) as { css: string };
    const child = await run({ format: 2, extends: await worked(), ...seeds }, false);
    const r = compare(files, m["data"] as Data, patch, child, "brand-b");
    expect(r.wrong.slice(0, 8)).toEqual([]);
    expect(r.differs.size).toBeGreaterThan(0);
  });
});

describe("the oracle can fail", () => {
  it("without the mode blocks, or without the dependents, the patch disagrees with the child build", async () => {
    const parent = await withPair();
    const files = await run(parent);
    const m = await loadModule(files);
    const seeds = { colors: { edge: { base: ["#cc3366", "#ffaacc"] } } };
    const { css: patch } = m["retheme"](seeds) as { css: string };
    const child = await run({ format: 2, extends: parent, ...seeds }, false);
    expect(compare(files, m["data"] as Data, patch, child).wrong).toEqual([]);
    const rootOnly = patch.slice(0, patch.indexOf("  :root :where(")) + "}\n";
    expect(compare(files, m["data"] as Data, rootOnly, child).wrong.length).toBeGreaterThan(0);
    const seedOnly = patch.replace(/^ {4}--df-color-edge-(soft|on|line):.*\n/gm, "");
    expect(seedOnly).not.toBe(patch);
    expect(compare(files, m["data"] as Data, seedOnly, child).wrong.length).toBeGreaterThan(0);
  });
});

describe("what css and vars hold", () => {
  it("one @layer block: S's own rule first (a toggle expression over every mode a token depends on), then each mode value's copy under `S :where(…)`, in the sheet's order; no bound-block copy", async () => {
    const m = await loadModule(await run(await worked()));
    const { css: patch } = m["retheme"]({ colors: { violet: { base: "oklch(56% 0.16 200)" } } }) as { css: string };
    const heads = [...patch.matchAll(/^ {2}([^\s@].* )\{$/gm)].map((x) => x[1]!.trim());
    expect(heads).toEqual([":root", ':root :where([data-df-theme="light"])', ':root :where([data-df-theme="dark"])', ':root :where([data-df-tone="accent"])', ':root :where([data-df-tone="neutral"])', ':root :where([data-df-tone="danger"])']);
    expect(patch).not.toContain("@media");
    expect(patch).not.toContain(":not(:where(");
    // the changed seed itself is plain in S's rule (a colour seed with no mode table); a token that varies by the theme is the toggle expression, as the island file prints it
    expect(patch).toMatch(/--df-color-violet: oklch\(0\.56 0\.0952 200\);/);
    expect(patch).toMatch(/--df-color-accent-subtle: var\(--df-theme-light, var\(--df-color-violet-100\)\) var\(--df-theme-dark, var\(--df-color-violet-700\)\);/);
    // a copy inside a mode is that mode's value, plain when the token depends on no other mode
    const dark = patch.slice(patch.indexOf(':root :where([data-df-theme="dark"])'));
    expect(dark).toContain("--df-color-accent-subtle: var(--df-color-violet-700);");
    // an island is a build-time form: no declaration of it
    expect(patch).not.toContain("data-df-brand");
  });
  it("a selector moves the rules: .brand-b gets S's rule and its mode copies under it", async () => {
    const m = await loadModule(await run(await worked()));
    const { css: patch } = m["retheme"]({ colors: { violet: { base: "oklch(56% 0.16 200)" } } }, { selector: ".brand-b" }) as { css: string };
    expect(patch).toContain("  .brand-b {");
    expect(patch).toContain('.brand-b :where([data-df-theme="dark"]) {');
    expect(patch).not.toContain(":root");
    expect(() => m["retheme"]({}, { selector: ".a { color: red }" })).toThrow(/the selector.*cannot hold/);
  });
  it("vars holds the changed seeds marked live whose variable no mode table re-declares, and is a subset of css", async () => {
    const theme = { format: 2, colors: { brand: { base: "#336699", live: true }, ink: "#111111", edge: { base: ["#336699", "#99ccff"] } }, typography: { fontSize: { base: 16, live: true, scale: { ratio: 1.25 } } }, layout: { spacing: { base: 4, scale: { md: 4 } } } };
    const r = await build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }], adapters: ["css"] } as never, { adapters: { css }, theme: "diffract" } as never);
    expect(r.messages.filter((x) => x.level === "error")).toEqual([]);
    const m = await loadModule(r.outputs["css"] as Record<string, string>);
    const out = m["retheme"]({ colors: { brand: { base: "#cc3366" }, ink: "#222222", edge: { base: ["#cc3366", "#ffaacc"] } }, typography: { fontSize: { base: 18, scale: { ratio: 1.333 } } }, layout: { spacing: { base: 5 } } }) as { css: string; vars: Record<string, string> };
    // live (a live seed has no mode table): the brand seed, the scale's base and its ratio; not the plain ink or spacing seeds, not the moded edge
    expect(Object.keys(out.vars).sort()).toEqual(["--df-color-brand", "--df-text", "--df-text-px", "--df-text-ratio"]);
    // Q842: the unitless px token the rounded steps read moves with the base
    expect(out.vars["--df-text-px"]).toBe("18");
    expect(out.vars["--df-color-brand"]).toMatch(/^oklch\(/);
    expect(out.vars["--df-text"]).toBe("1.125rem");
    expect(out.vars["--df-text-ratio"]).toBe("1.333");
    for (const [name, value] of Object.entries(out.vars)) expect(out.css, name).toContain(`${name}: ${value};`);
    // a live tree is re-declared as its expression, for the browser to recompute
    expect(out.css).toMatch(/--df-text-lg: calc\(/);
  });
});

describe("errors", () => {
  const module = async () => loadModule(await run(await worked()));
  it("a path that is not a seed names the path and extends", async () => {
    const m = await module();
    expect(() => m["retheme"]({ colors: { accent: { base: "#336699" } } })).toThrow(/^retheme: "colors\.accent\.base" is not a seed of this theme.*extends/);
    expect(() => m["retheme"]({ nothing: { here: 1 } })).toThrow(/"nothing\.here" is not a seed.*extends/);
  });
  it("a named ratio is an error naming the number to write", async () => {
    const m = await module();
    expect(() => m["retheme"]({ typography: { fontSize: { scale: "major-third" } } })).toThrow(/takes the ratio as a number, not the name "major-third": write 1\.25/);
    expect(() => m["retheme"]({ typography: { fontSize: { scale: { ratio: "golden" } } } })).toThrow(/not the name "golden": write 1\.618/);
    expect(() => m["retheme"]({ typography: { fontSize: { scale: { ratio: "fifth" } } } })).toThrow(/takes a number, not "fifth"/);
  });
  it("a structured value is the extends error", async () => {
    const m = await module();
    expect(() => m["retheme"]({ colors: { white: { l: 1, c: 0, h: 0 } } })).toThrow(/"colors\.white" takes one value, not a structure.*extends/);
    expect(() => m["retheme"]({ effects: { shadow: { base: { offsetX: 1 } } } })).toThrow(/"effects\.shadow\.base\.offsetX" is not a seed.*extends/);
  });
  it("a pair where the seed has one value, a bad colour and a bad length are errors naming the path", async () => {
    const m = await module();
    expect(() => m["retheme"]({ colors: { violet: { base: ["#336699", "#99ccff"] } } })).toThrow(/"colors\.violet\.base" has one value here, not a pair.*extends/);
    expect(() => m["retheme"]({ colors: { violet: { base: "oklab(0.5 0.1 0.1)" } } })).toThrow(/"colors\.violet\.base" takes a colour/);
    expect(() => m["retheme"]({ colors: { violet: { base: "rebeccapurple" } } })).toThrow(/colour names are not read here/);
    expect(() => m["retheme"]({ colors: { violet: { base: "rgb(1 2 3)" } } })).toThrow(/takes a colour as hex or oklch\(\).*rgb\(\), hsl\(\) and colour names are not read here/);
    expect(() => m["retheme"]({ colors: { violet: { base: "hsl(10 50% 50%)" } } })).toThrow(/not read here/);
    expect(() => m["retheme"]({ layout: { spacing: { base: "wide" } } })).toThrow(/"layout\.spacing\.base" takes a length/);
  });
  it("Q844: text that goes into the sheet as it is cannot carry ; { } < or a line break", async () => {
    const m = await module();
    expect(() => m["retheme"]({ typography: { fontFamily: { mono: "x; } body { display: none" } } })).toThrow(/cannot hold ; \{ \} < or a line break/);
    expect(() => m["retheme"]({ typography: { fontFamily: { mono: "a</style>" } } })).toThrow(/cannot hold/);
    expect(() => m["retheme"]({ typography: { fontFamily: { mono: "a\nb" } } })).toThrow(/cannot hold/);
    expect(m["retheme"]({ typography: { fontFamily: { mono: "Georgia, serif" } } }).css).toContain("--df-font-mono: Georgia, serif;");
  });
  it("Q843: a pair is [the mode's default value, its other value] as the raw theme writes it; the { light, dark } object is a structured value", async () => {
    const m = await loadModule(await run(await withPair()));
    const { css: a } = m["retheme"]({ colors: { edge: { base: ["#cc3366", "#ffaacc"] } } }) as { css: string };
    expect(a).toContain(':root :where([data-df-theme="dark"])');
    expect(() => m["retheme"]({ colors: { edge: { base: { light: "#cc3366", dark: "#ffaacc" } } } })).toThrow(/"colors\.edge\.base" takes one value, not a structure/);
    expect(() => m["retheme"]({ colors: { edge: { base: ["#cc3366"] } } })).toThrow(/takes a pair of two values, \[light, dark\]/);
    expect(() => m["retheme"]({ colors: { edge: { base: ["#cc3366", "#ffaacc", "#000000"] } } })).toThrow(/takes a pair of two values/);
  });
  it("Q841: a bare value on a moded seed replaces both sides, as a child theme does", async () => {
    const m = await loadModule(await run(await withPair()));
    const { css: patch } = m["retheme"]({ colors: { edge: { base: "#cc3366" } } }) as { css: string };
    const line = (block: string): string => new RegExp(`${block.replace(/[()[\]"=]/g, "\\$&")} \\{[^}]*?(--df-color-edge: [^;]*;)`).exec(patch)![1]!;
    const light = line(':root :where([data-df-theme="light"])');
    expect(line(':root :where([data-df-theme="dark"])')).toBe(light);
    expect(light).toMatch(/^--df-color-edge: oklch\(0\.5[0-9]* /);
  });
  it("round 2: a dotted key, a key named toString, a pair of three, a ratio of 1 or less and a length of 0 are errors naming the path (Q853, findings 12, 13)", async () => {
    const m = await module();
    expect(() => m["retheme"]({ "colors.violet.base": "#336699" })).toThrow(/"colors\.violet\.base" is a dotted key: nest it as the raw theme does/);
    expect(() => m["retheme"]({ toString: "x" })).toThrow(/"toString" is not a seed/);
    expect(() => m["retheme"]({ colors: { violet: { base: ["#336699", "#99ccff", "#000000"] } } })).toThrow(/has one value here, not a pair/);
    expect(() => m["retheme"]({ typography: { fontSize: { scale: { ratio: 1 } } } })).toThrow(/"typography\.fontSize\.scale\.ratio" takes a ratio above 1/);
    expect(() => m["retheme"]({ layout: { spacing: { base: 0 } } })).toThrow(/"layout\.spacing\.base" takes a length above 0/);
  });
  it("a number the build refuses in the seed's slot is an error naming the path, and so is one with no end", async () => {
    const m = await module();
    const refused = (seeds: R, message: RegExp): void => expect(() => m["retheme"](seeds)).toThrow(message);
    refused({ effects: { opacity: { disabled: 3 } } }, /"effects\.opacity\.disabled" takes a number from 0 to 1, not 3/);
    refused({ effects: { opacity: { disabled: -0.1 } } }, /takes a number from 0 to 1, not -0\.1/);
    refused({ animation: { duration: { base: -5 } } }, /"animation\.duration\.base" takes a number from 0, not -5/);
    refused({ typography: { fontWeight: { medium: 1200 } } }, /takes a number from 1 to 1000, not 1200/);
    refused({ typography: { lineHeight: { base: -1 } } }, /takes a number from 0, not -1/);
    for (const x of [Infinity, NaN]) {
      refused({ layout: { spacing: { base: x } } }, /"layout\.spacing\.base" takes a length above 0/);
      refused({ effects: { opacity: { disabled: x } } }, /takes a number/);
    }
    expect(m["retheme"]({ effects: { opacity: { disabled: 0 } }, animation: { duration: { base: "300ms" } } }).css).toMatch(/--df-opacity-disabled: 0;[^}]*--df-duration: 300ms;/);
  });
  it("round 2: a colour error says what to write for hex without its #, and rgb()", async () => {
    const m = await module();
    expect(() => m["retheme"]({ colors: { violet: { base: "336699" } } })).toThrow(/write "#336699"/);
    expect(() => m["retheme"]({ colors: { violet: { base: "rgb(1, 2, 3)" } } })).toThrow(/rgb\(\), hsl\(\) and colour names are not read here/);
  });
  it("Q856: a selector list is an error naming :is(); a comma inside :is() or brackets is fine", async () => {
    const m = await module();
    expect(() => m["retheme"]({}, { selector: ".a, .b" })).toThrow(/is a list: use :is\(a, b\)/);
    expect(() => m["retheme"]({ colors: { violet: { base: "#336699" } } }, { selector: ":is(.a, .b)" }).css).not.toThrow();
  });
  it("the non-seed error lists the nearest seed paths", async () => {
    const m = await module();
    expect(() => m["retheme"]({ colors: { violet: { 400: "#336699" } } })).toThrow(/did you mean colors\.violet/);
  });
});

describe("the printed module", () => {
  it("still imports nothing, with retheme in it", async () => {
    const js = (await run(await worked()))["derivations.js"]!;
    expect(js).toContain("export function retheme(");
    expect(js).not.toMatch(/^\s*import\s/m);
    expect(js).not.toMatch(/\bimport\s*\(/);
    expect(js).not.toMatch(/\brequire\s*\(/);
    expect(js).not.toMatch(/^\s*export\s+(?:\*|\{[^}]*\})\s*from\b/m);
  });
  it("a theme with no colour prints no colour code and retheme still moves its scale", async () => {
    const theme = { format: 2, layout: { spacing: { base: 4, scale: { md: 4, lg: 6 } } } };
    const r = await build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }], adapters: ["css"] } as never, { adapters: { css }, theme: "diffract" } as never);
    const files = r.outputs["css"] as Record<string, string>;
    expect(files["derivations.js"]).not.toContain("function parseColour");
    expect(files["derivations.js"]).not.toContain("function normalize");
    const m = await loadModule(files);
    const out = m["retheme"]({ layout: { spacing: { base: 5 } } }) as { css: string };
    expect(out.css).toContain("--df-spacing: 5px;");
    expect(out.css).toContain("--df-spacing-lg: 30px;");
  });
});

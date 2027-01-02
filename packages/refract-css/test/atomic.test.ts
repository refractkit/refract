// M2.7.T1 (step 225): `strategy: "atomic"` (ADR 0007 decisions 3 to 5). The proof is on the printed sheets: what a part's class string brings under `atomic` is what its one class brings under `composed`, and every two
// declarations that can meet on one property keep their order, so the winner is the same whatever holds on the element.
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import type { Core } from "@refractkit/core/adapter";
import { golden } from "@theme-registry/theme-fixtures";
import { randomOf } from "@theme-registry/theme-fixtures/random-theme";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Printed { layer: number; at: number; property: string; id: string }
interface Sheet { css: string; by: Map<string, Printed[]>; classes: Record<string, string>; errors: string[]; core: Core }

/** The part layers of a sheet by class: each declaration with its layer, its at-rules and what follows the class in the selector. */
function read(text: string): Sheet["by"] {
  const by: Sheet["by"] = new Map();
  const root = postcss.parse(text);
  let layers: string[] = [], n = 0;
  root.walkAtRules("layer", (a) => { if (a.nodes === undefined && layers.length === 0) layers = a.params.split(",").map((x) => x.trim()); });
  root.walkDecls((d) => {
    const rule = d.parent as postcss.Rule;
    if (rule.type !== "rule") return;
    const wrappers: string[] = [];
    let layer = "";
    for (let p = rule.parent as postcss.AtRule | undefined; p?.type === "atrule"; p = p.parent as postcss.AtRule | undefined) if (p.name === "layer") layer = p.params; else wrappers.unshift(`@${p.name} ${p.params}`);
    if (!/^refract\.[\w-]+\.(parts|instances)$/.test(layer)) return;
    for (const s of postcss.list.comma(rule.selector)) {
      const m = /^([^]*[ )>+~])?\.((?:[\w-]|\\[^])+)([^]*)$/.exec(s)!; // an ancestor's condition comes before the part's class
      const name = m[2]!.replace(/\\([^])/g, "$1");
      const property = d.prop.startsWith("--") ? d.prop : d.prop.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
      by.set(name, [...(by.get(name) ?? []), { layer: layers.indexOf(layer), at: n++, property, id: [layer, ...wrappers, m[1], m[3], `${d.prop}: ${d.value}`].join(" | ") }]);
    }
  });
  return by;
}
async function sheet(theme: R, strategy: "composed" | "atomic", instance: R = {}): Promise<Sheet> {
  let core!: Core;
  const adapter = { ...css, print: (m: never, c: Core, ctx: never) => ((core = c), (css as R)["print"](m, c, ctx)) };
  const r = await build(theme as never, { prefix: "t", strategy, adapters: [{ use: "css", ...instance }] } as never, { adapters: { css: adapter } } as never);
  const text = String((r.outputs["css"] as R | undefined)?.["theme.css"] ?? "");
  const classes: Record<string, string> = {};
  for (const [c, x] of Object.entries((JSON.parse((r.files["manifest.json"] as string | undefined) ?? "{}") as R)["components"] ?? {})) for (const [p, y] of Object.entries((x as R)["parts"] as R)) classes[`${c}.${p}`] = (y as R)["className"];
  return { css: text, by: read(text), classes, errors: r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`), core };
}
/** Every difference between the two sheets, part by part; `pairs`: how many ordered pairs were compared. */
function differences(a: Sheet, b: Sheet): { wrong: string[]; pairs: number; atoms: Set<string> } {
  const wrong: string[] = [], atoms = new Set<string>();
  let pairs = 0;
  const brought = (s: Sheet, names: readonly string[]): Printed[] => names.flatMap((n) => s.by.get(n) ?? []).sort((p, q) => p.layer - q.layer || p.at - q.at);
  for (const [part, one] of Object.entries(a.classes)) {
    const own = b.classes[part]!.split(" ");
    if (own[0] !== one) wrong.push(`${part}: the anchor is ${own[0]}, not ${one}`);
    for (const x of own.slice(1)) { atoms.add(x); if (!b.by.has(x)) wrong.push(`${part}: no rule for ${x}`); }
    const x = brought(a, [one]), y = brought(b, own);
    if (x.map((d) => d.id).sort().join("\n") !== y.map((d) => d.id).sort().join("\n")) { wrong.push(`${part}: other declarations`); continue; }
    const place = new Map(y.map((d, i) => [d.id, i]));
    x.forEach((p, i) => x.slice(i + 1).forEach((q) => {
      const own = p.property.startsWith("--") || q.property.startsWith("--");
      if (p.property !== q.property && (own || !a.core.overlaps(p.property, q.property))) return;
      pairs++;
      if (place.get(p.id)! > place.get(q.id)!) wrong.push(`${part}: ${p.id}  must come before  ${q.id}`);
    }));
  }
  return { wrong, pairs, atoms };
}
const both = async (theme: R, instance: R = {}) => { const a = await sheet(theme, "composed", instance), b = await sheet(theme, "atomic", instance); return { a, b, ...differences(a, b) }; };

const ref = (path: string): R => ({ ref: path });
const base = (components: R): R => ({
  format: 2, breakpoints: { sm: 400, md: 600, lg: 900 }, containers: { box: { sizes: { s: 300, l: 500 } } }, modes: { theme: ["light", "dark"] },
  colors: { a: "#aa0000", b: "#00bb00", c: ["#0000cc", "#ccccff"], d: "#dddddd" }, layout: { spacing: { sm: 4, md: 8, lg: 16 } }, borders: { radius: { sm: 2, lg: 8 }, width: { thin: 1 } }, components,
});
const PAINT = ["colors.a", "colors.b", "colors.c", "colors.d"], SPACE = ["layout.spacing.sm", "layout.spacing.md", "layout.spacing.lg"];
/** Random components: every kind of condition, shorthands beside longhands, literals beside tokens. */
function components(seed: number): R {
  const { next, chance, pick } = randomOf(seed);
  const block = (): R => {
    const out: R = {};
    const add: (() => void)[] = [
      () => (out["color"] = ref(pick(PAINT))), () => (out["background"] = ref(pick(PAINT))), () => (out["borderColor"] = chance(0.3) ? "#123456" : ref(pick(PAINT))), () => (out["borderTopColor"] = ref(pick(PAINT))),
      () => (out["padding"] = chance(0.2) ? 3 : ref(pick(SPACE))), () => (out["paddingInline"] = ref(pick(SPACE))), () => (out["paddingInlineStart"] = ref(pick(SPACE))), () => (out["marginTop"] = ref(pick(SPACE))),
      () => (out["display"] = pick(["flex", "block", "none", "grid"])), () => (out["borderRadius"] = ref(pick(["borders.radius.sm", "borders.radius.lg"]))), () => (out["width"] = pick([10, "100%", ref("layout.spacing.lg")])),
    ];
    for (let i = 1 + Math.floor(next() * 3); i > 0; i--) pick(add)();
    return out;
  };
  const conditions: (() => R)[] = [
    () => ({ at: pick(["sm", "md", "lg", { max: "md" }, { only: "sm" }, { min: "sm", max: "lg" }]) }), () => ({ state: pick(["hover", "focusVisible", "active", "disabled", "pressed"]) }), () => ({ data: { x: pick(["1", "2"]) } }), () => ({ data: { y: "1" } }),
    () => ({ aria: { sort: "ascending" } }), () => ({ env: pick(["print", "reduced-motion", "forced-colors"]) }), () => ({ container: { box: pick(["s", "l"]) } }), () => ({ state: "hover", at: "md" }), () => ({ axis: { kind: pick(["solid", "soft"]) } }),
  ];
  // a mode entry on a property the part sets: its declaration is the rule's varying one, between the others
  const DARK: R = { padding: ref("layout.spacing.sm"), borderColor: ref("colors.d"), background: ref("colors.c") };
  const dark = (css: R): R[] => { const on = Object.keys(DARK).filter((k) => k in css); return on.length > 0 && chance(0.7) ? [{ if: { mode: { theme: "dark" } }, css: { [on[0]!]: DARK[on[0]!] } }] : []; };
  return Object.fromEntries(Array.from({ length: 3 }, (_, i) => [i, block()] as const).map(([i, css]) => [`c${i}`, { axes: { kind: { solid: { css: block() }, soft: { css: block() } } }, css, when: [...dark(css), ...new Map(Array.from({ length: Math.floor(next() * 4) }, () => pick(conditions)()).map((c) => [JSON.stringify(c), c])).values()].map((c) => ({ if: c, css: block() })) }]));
}

describe("atomic shows what composed shows", () => {
  it("random components: the same declarations by class string, in the same order where two can meet", async () => {
    let themes = 0, pairs = 0, atoms = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const theme = base(components(seed));
      const r = await both(theme);
      if (r.a.errors.length > 0) { expect(r.b.errors, `seed ${seed}`).toEqual(r.a.errors); continue; }
      expect(r.b.errors, `seed ${seed}`).toEqual([]);
      expect(r.wrong, `seed ${seed}: ${JSON.stringify(theme["components"])}`).toEqual([]);
      themes++; pairs += r.pairs; atoms += r.atoms.size;
    }
    expect(themes).toBeGreaterThan(80);
    expect(pairs).toBeGreaterThan(500);
    expect(atoms).toBeGreaterThan(500);
  }, 60_000);
  it("the worked example and the extras, with and without the forced-colors fixes", async () => {
    for (const p of [["theme", "theme.ts"], ["extras", "theme", "extras.ts"]])
      for (const instance of [{}, { forcedColors: true }]) {
        const r = await both(((await import(pathToFileURL(golden(...p)).href)) as R)["default"], { skip: ["keyframes", "animation", "transition"], ...instance });
        expect(r.b.errors).toEqual(r.a.errors);
        expect(r.wrong).toEqual([]);
        expect(r.atoms.size).toBeGreaterThan(5);
        if (p.length === 2 && !("forcedColors" in instance)) await expect(r.b.css).toMatchFileSnapshot("./golden/atomic.css");
      }
  });
});

describe("what is shared, and what stays on the anchor", () => {
  const strings = async (components: R): Promise<Record<string, string>> => { const r = await both(base(components)); expect([...r.a.errors, ...r.b.errors, ...r.wrong]).toEqual([]); return r.b.classes; };
  it("tokens and keywords are shared, with their conditions in the name; a literal, an axis value, a pseudo-element and a mode stay", async () => {
    expect(await strings({
      card: { css: { background: ref("colors.a"), padding: ref("layout.spacing.md"), display: "flex", width: 36 }, when: [{ if: { at: "md" }, css: { padding: ref("layout.spacing.lg") } }, { if: { state: "hover", data: { open: "1" } }, css: { color: ref("colors.b") } }] },
      tag: { axes: { kind: { solid: { css: { background: ref("colors.a") } } } }, css: { color: ref("colors.a") }, when: [{ if: { mode: { theme: "dark" } }, css: { color: ref("colors.b") } }], pseudo: { before: { css: { content: '""', color: ref("colors.a") } } } },
    })).toEqual({ "card.root": "t-card t_background-a t_flex t_p-md t_md:p-lg t_data-open=1:hover:text-b", "tag.root": "t-tag" });
  });
  it("a shorthand and its longhand stay together; so does a hover that skips disabled elements", async () => {
    expect(await strings({
      a: { css: { padding: ref("layout.spacing.md"), paddingInline: ref("layout.spacing.lg") }, states: { hover: { css: { color: ref("colors.a") } }, disabled: { css: { color: ref("colors.d") } } } },
      b: { css: { padding: ref("layout.spacing.md") }, states: { hover: { css: { color: ref("colors.a") } } } },
    })).toEqual({ "a.root": "t-a t_disabled:text-d", "b.root": "t-b t_p-md t_hover:text-a" });
  });
  it("a state of the theme's own that holds hover is shared only between parts that treat disabled elements alike", async () => {
    const on = { states: { touched: { css: { color: ref("colors.a") } } } };
    const r = await both({ ...base({ a: { ...on, css: { color: ref("colors.b") }, states: { ...on.states, disabled: { css: { color: ref("colors.d") } } } }, b: on }), states: { touched: [{ state: "hover" }, { state: "pressed" }] } });
    expect([...r.a.errors, ...r.b.errors, ...r.wrong]).toEqual([]);
    expect(r.b.classes).toEqual({ "a.root": "t-a t_text-b t_disabled:text-d", "b.root": "t-b t_touched:text-a" });
  });
  it("a declaration a mode changes keeps its place between those that stay when an atom leaves the rule", async () => {
    const r = await both(base({ card: { css: { display: "flex", margin: ref("layout.spacing.lg"), marginInlineStart: ref("layout.spacing.sm") }, when: [{ if: { mode: { theme: "dark" } }, css: { margin: ref("layout.spacing.md") } }] } }));
    expect(r.wrong).toEqual([]);
    expect(r.b.classes).toEqual({ "card.root": "t-card t_flex" });
    expect(r.b.css.indexOf("margin-inline-start:")).toBeGreaterThan(r.b.css.indexOf("margin: var(--_"));
  });
  it("a name two tokens of the theme could have is nobody's, used or not; a token goes before a keyword", async () => {
    const more = (components: R): R => { const t = base(components); return { ...t, colors: { ...t["colors"], sm: "#111111", transparent: "#ff0000" }, typography: { fontSize: { sm: 12 } } }; };
    const x = { css: { color: ref("colors.sm") } }, y = { css: { fontSize: ref("typography.fontSize.sm") } }, k = { css: { color: "transparent" } }, t = { css: { color: ref("colors.transparent") } };
    for (const c of [{ x }, { y }, { x, y }, { k }, { t }, { k, t }] as R[]) {
      const r = await both(more(c));
      expect([...r.b.errors, ...r.wrong]).toEqual([]);
      for (const [part, s] of Object.entries(r.b.classes)) expect(s, part).toBe(part === "t.root" ? "t-t t_text-transparent" : `t-${part[0]}`);
    }
  });
  it("an island's file is composed's, and its own rules beat the atoms", async () => {
    const parent = base({ button: { css: { background: ref("colors.a"), color: ref("colors.d") }, states: { hover: { css: { background: ref("colors.b") } } } } });
    const child = { extends: parent, colors: { a: "#9f1239" }, components: { button: { css: { color: ref("colors.b") }, states: { hover: { css: { background: ref("colors.d") } } } } } };
    const files = async (strategy: string): Promise<R> => { const r = await build(parent as never, { prefix: "t", strategy, adapters: ["css"], themes: [{ name: "main", theme: parent }, { name: "rose", theme: child, route: "island" }] } as never, { adapters: { css } } as never); expect(r.messages.filter((m) => m.level === "error")).toEqual([]); return r.outputs["css"] as R; };
    const a = await files("composed"), b = await files("atomic");
    expect(String(b["theme.css"])).toContain(".t_background-a");
    expect(String(a["scopes/rose.css"])).toContain(".t-button");
    expect(b["scopes/rose.css"]).toBe(a["scopes/rose.css"]);
    // the layer of each of its rules comes after the layer the atoms of that band are in
    const layers = /@layer ([^;{]+);/.exec(String(b["theme.css"]))![1]!.split(",").map((l) => l.trim());
    for (const band of ["base", "interactive"]) expect(layers.indexOf(`refract.${band}.scopes.d1`)).toBeGreaterThan(layers.indexOf(`refract.${band}.parts`));
  });
  const first = async (): Promise<number> => { for (let seed = 1; ; seed++) if ((await sheet(base(components(seed)), "atomic")).classes["c1.root"]?.includes(" t_")) return seed; };
  it("a part's class string does not depend on the other components", async () => {
    const all = components(await first()), one = { c1: all["c1"] };
    const alone = await sheet(base(one), "atomic"), among = await sheet(base(all), "atomic"), moved = await sheet(base(Object.fromEntries(Object.entries(all).reverse())), "atomic");
    expect(alone.classes["c1.root"]).toMatch(/ t_/);
    expect(among.classes["c1.root"]).toBe(alone.classes["c1.root"]);
    expect(moved.classes["c1.root"]).toBe(alone.classes["c1.root"]);
  });
});

// M2.7.T1.S3 (step 226): what the class strings cost, in `diagnostics.json` and the summary, and `budget.classAtoms` (ADR 0007 decision 9).
describe("the class strings in the size report, and budget.classAtoms", () => {
  // by hand: `a` carries two atoms, `b` one (the colour, shared with `a`), `c` none (a literal stays on the anchor)
  const three = base({ a: { css: { color: ref("colors.a"), paddingInline: ref("layout.spacing.md") } }, b: { css: { color: ref("colors.a") } }, c: { css: { width: "10px" } } });
  const run = async (config: R = {}): Promise<{ messages: R[]; size: R; strings: R | undefined; summary: R; classes: string[] }> => {
    const r = (await build(three as never, { prefix: "t", strategy: "atomic", adapters: [{ use: "css" }], ...config } as never, { adapters: { css } } as never)) as unknown as R;
    // a build that fails writes nothing: only its messages
    const json = (name: string): R => JSON.parse(r["files"]?.[name] ?? "{}") as R;
    const components = (json("manifest.json")["components"] ?? {}) as R;
    return {
      messages: (r["messages"] as R[]).filter((m) => m["path"] === "config.budget.classAtoms"),
      size: (json("diagnostics.json")["size"] ?? {}) as R,
      strings: json("diagnostics.json")["classStrings"] as R | undefined,
      summary: r["summary"] as R,
      classes: Object.values(components).map((c) => (c as R)["parts"]["root"]["className"] as string),
    };
  };
  const A = "t-a t_px-md t_text-a", B = "t-b t_text-a", C = "t-c";

  it("every number of the report, by hand; the summary holds the same", async () => {
    const { classes, strings, summary, messages } = await run();
    expect(classes).toEqual([A, B, C]);
    expect(strings).toEqual({
      atoms: 2,
      reused: 1,
      parts: 3,
      bytes: { total: A.length + B.length + C.length, max: A.length },
      perPart: { median: 1, max: 2 },
      most: [{ part: "a.root", atoms: 2, bytes: A.length }, { part: "b.root", atoms: 1, bytes: B.length }, { part: "c.root", atoms: 0, bytes: C.length }],
    });
    expect(summary["classStrings"]).toEqual(strings);
    expect(messages).toEqual([]);
  });
  it("composed has no classStrings; the budget gets a note there, and strict does not make it a failure", async () => {
    const plain = await run({ strategy: "composed" });
    expect(plain.strings).toBeUndefined();
    expect(plain.summary).not.toHaveProperty("classStrings");
    expect(plain.messages).toEqual([]);
    for (const strict of [false, true]) {
      const r = await run({ strategy: "composed", budget: { classAtoms: 1, strict } });
      expect(r.messages.map((m) => [m["level"], m["code"]])).toEqual([["note", "build.budget-unused"]]);
      expect(r.messages[0]!["problem"]).toContain("nothing to count");
    }
  });
  it("at and under the limit nothing; over it one warning; strict is an error that names every part over", async () => {
    for (const classAtoms of [2, 3]) expect((await run({ budget: { classAtoms } })).messages).toEqual([]);
    const over = await run({ budget: { classAtoms: 1 } });
    expect(over.messages.map((m) => [m["level"], m["code"], m["problem"], m["fix"]])).toEqual([
      ["warning", "build.budget", "1 part carries more than 1 shared class (budget.classAtoms); the costliest is a.root (2)", 'split the part, or use strategy: "composed"'],
    ]);
    const strict = await run({ budget: { classAtoms: 1, strict: true } });
    expect(strict.messages.map((m) => m["level"])).toEqual(["error"]);
  });
  it("many parts over: the warning names the 3 with the most atoms, ties by name, and strict names all", async () => {
    const one = { css: { color: ref("colors.a"), paddingInline: ref("layout.spacing.md") } };
    const four = base({ d: one, c: one, b: one, a: one });
    const problem = async (strict: boolean): Promise<string> => {
      const r = await build(four as never, { prefix: "t", strategy: "atomic", budget: { classAtoms: 1, strict }, adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
      return r.messages.find((m) => m.code === "build.budget")!.problem;
    };
    expect(await problem(false)).toMatch(/^4 parts carry .*are a\.root \(2\), b\.root \(2\), c\.root \(2\)$/);
    expect(await problem(true)).toMatch(/c\.root \(2\), d\.root \(2\)$/);
  });
});

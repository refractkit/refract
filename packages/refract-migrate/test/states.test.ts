// Step 220a (M1.T7.S13 part a): 0.1's states that map to no core state (aliases, Q1225), `within` reads (Q1226), sibling reads, pseudo-elements and the responsive variant swap (Q1227).
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { resolve } from "@theme-registry/refract/query";
import { compareWinners, migrate, runMigrate } from "../src/index.ts";
import { aliasPlace, coreRank } from "../src/passes/conditions.ts";

type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const fixture = (name: string): Dict => JSON.parse(readFileSync(`${__dirname}/fixtures/0.1/${name}`, "utf8")) as Dict;
const messages = async (raw: unknown): Promise<{ level: string; code: string; path: string; problem: string }[]> => ((await build(raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never)).messages as never);
const errorsOf = async (raw: unknown): Promise<string[]> => (await messages(raw)).filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`);
const under = (i: { path: string | readonly (string | number)[] }, base: string): boolean => String(i.path).startsWith(base);

// 0.1's state order (core/states.ts STATE_SELECTORS), by slot, written out here on its own so the table test does not read the migrate's copy
const ORDER_01 = ["rtl", "ltr", "link", "visited", "hover", "focus", "focus-visible", "focus-within", "active", "checked", "indeterminate", "open", "aria-selected", "aria-expanded", "aria-sort", "placeholder-shown", "aria-invalid", "aria-checked", "aria-current", "aria-busy", "aria-hidden", "read-only", "aria-readonly", "aria-required", "aria-disabled", "disabled", "pressed", "aria-pressed", "placeholder", "data-"];
const slot = (s: string): string => (s.startsWith("data-") ? "data-" : s.startsWith("aria-") ? s.split("=")[0]! : s);
// every aria and data state 0.1 accepts that no core state holds and 0.2 does not place on its own (aria-current and aria-invalid, but "false", sit at their state)
const ALIASED = ["aria-selected=false", "aria-expanded=false", "aria-sort=ascending", "aria-invalid=false", "aria-checked=false", "aria-current=false", "aria-busy", "aria-busy=false", "aria-hidden", "aria-readonly=false", "aria-required=false", "aria-disabled=false", "aria-pressed=false", "aria-pressed=mixed", "data-loading", "data-state=busy"];

describe("1. aliases for the aria and data states no core state holds (Q1225, Q1253)", () => {
  const out = migrate(fixture("statesTheme.json"));
  const raw = out.raw as Dict;

  it("statesTheme: each data and aria state no core state holds is an alias with `as`, read in the parts; aria-current is the raw condition core places at its state; the theme builds clean", async () => {
    // 0.1's order: aria-busy before the data states
    expect(Object.keys(raw["states"])).toEqual(["busy", "loading"]);
    expect(raw["states"]).toEqual({
      busy: { as: "invalid", members: [{ aria: "busy" }] },
      loading: { as: "disabled", members: [{ data: "loading" }] },
    });
    const root = raw["components"]["fields"]["parts"]["root"];
    expect(Object.keys(root["states"])).toEqual(["hover", "loading", "busy"]);
    expect(root["when"]).toContainEqual({ if: { aria: { current: "page" } }, css: { fontWeight: "700" } });
    // an alias in a `within` subject reads the same name
    expect(raw["components"]["fields"]["parts"]["icon"]["when"][2]).toEqual({ if: { within: { part: "root", state: "loading" } }, css: { opacity: "0.3" } });
    expect(out.items.filter((i) => i.kind === "unmigrated" && (under(i, "components") || String(i.path).includes("recipes")))).toEqual([]);
    expect(await errorsOf(raw)).toEqual([]);
    // hover, data-loading and aria-busy set the background on one part: 0.1's last wins (busy after hover; the data state after both)
    const model = (await build(raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never)).model as never;
    const bg = (states: string[]): unknown => resolve(model, "fields", { states } as never).find((p) => p.property.startsWith("background"))?.value;
    const text = (states: string[]): string => JSON.stringify(bg(states));
    expect(text(["hover"])).toContain("eee");
    expect(text(["hover", "busy"])).toContain("ffd");
    expect(text(["hover", "busy", "loading"])).toContain("fdd");
    expect(text(["hover", "loading"])).toContain("fdd");
  });

  it("counts the aliases as a mechanical rewrite and lists each one as a done line with its place", () => {
    expect(out.rewrites["alias"]).toBe(2);
    const done = out.items.filter((i) => i.kind === "done").map((i) => i.what);
    expect(done).toEqual(expect.arrayContaining(["data-loading → loading, as: disabled", "aria-busy → busy, as: invalid"]));
  });

  it("the name is camelCase of the 0.1 name without its prefix; a collision (core state, breakpoint, container, another alias) adds the source as a suffix, a forbidden prefix gets `is`", () => {
    const t = {
      breakpoints: { sm: 576 },
      containers: { card: { sm: 300 } },
      components: { recipes: { a: { root: { css: { color: "red" }, states: [
        { state: "aria-invalid=false", css: { color: "red" } }, { state: "data-open", css: { color: "red" } }, { state: "data-sm", css: { color: "red" } }, { state: "data-card", css: { color: "red" } },
        { state: "data-not-ready", css: { color: "red" } }, { state: "data-aria-x", css: { color: "red" } }, { state: "aria-sort=ascending", css: { color: "red" } }, { state: "data-loading", css: { color: "red" } },
        { state: "data-busy", css: { color: "red" } }, { state: "aria-busy", css: { color: "red" } },
      ] } }, b: { root: { states: [{ state: "aria-invalid=false", css: { color: "blue" } }, { state: "data-loading", css: { color: "blue" } }] } } } },
    };
    const s = (migrate(t, { axes: { a: { root: "root" }, b: { root: "root" } } }).raw as Dict)["states"];
    // 0.1's order (aria forms first, in STATE_SELECTORS order, then data states in first appearance), whichever recipe is read first; the aria form keeps the plain name, the data form takes `Data`
    expect(Object.keys(s)).toEqual(["sortAscending", "invalidFalseAria", "busy", "openData", "smData", "cardData", "isNotReady", "isAriaX", "loading", "busyData"]);
    expect(s["invalidFalseAria"]).toEqual({ as: "invalid", members: [{ aria: { invalid: "false" } }] });
    expect(s["busy"].members).toEqual([{ aria: "busy" }]);
    expect(s["busyData"].members).toEqual([{ data: "busy" }]);
    // the same theme with the recipes in the other order gives the same names (the data states' order is that of first appearance)
    const u = { ...t, components: { recipes: { b: t.components.recipes.b, a: t.components.recipes.a } } };
    expect(Object.keys((migrate(u, { axes: { a: { root: "root" }, b: { root: "root" } } }).raw as Dict)["states"]).sort()).toEqual(Object.keys(s).sort());
  });

  it("a name core reads as a core state is never a near-twin of it: aria-readonly=false, case and - and _ ignored", () => {
    const t = { components: { recipes: { a: { root: { css: { color: "red" }, states: [{ state: "aria-readonly=false", css: { color: "blue" } }, { state: "data-read-only", css: { color: "blue" } }] } } } } };
    const names = Object.keys((migrate(t, { axes: { a: { root: "root" } } }).raw as Dict)["states"]);
    expect(names).toEqual(["readOnlyFalseAria", "readOnlyData"]);
  });

  it("an aria form core places at its state is not an alias: aria-current and aria-invalid with any value but false stay the raw condition (217's output), and those STATE_ARIA holds are the state", () => {
    const t = { components: { recipes: { a: { root: { css: { color: "red" }, states: [{ state: "aria-current=page", css: { color: "red" } }, { state: "aria-current", css: { color: "red" } }, { state: "aria-invalid=grammar", css: { color: "red" } }, { state: "aria-checked=mixed", css: { color: "red" } }, { state: "aria-pressed", css: { color: "red" } }] } } } } };
    const out = migrate(t, { axes: { a: { root: "root" } } });
    expect((out.raw as Dict)["states"]).toBeUndefined();
    const root = (out.raw as Dict)["components"]["a"];
    expect(root["states"]).toEqual({ indeterminate: { css: { color: "red" } }, pressed: { css: { color: "red" } } });
    expect(root["when"].map((w: Dict) => w["if"])).toEqual([{ aria: { current: "page" } }, { aria: "current" }, { aria: { invalid: "grammar" } }]);
  });

  it("`as` for every 0.1 slot that becomes an alias: its 0.2 order against hover, focus, active, checked and disabled is 0.1's (it beats each one 0.1 ranked before it; equal where `as` is that state, which the combination entry settles)", () => {
    for (const st of ALIASED) {
      const as = aliasPlace(st);
      for (const ref of ["hover", "focus", "active", "checked", "disabled"]) {
        const before = ORDER_01.indexOf(ref) < ORDER_01.indexOf(slot(st));
        if (before) expect(coreRank(as), `${st} vs ${ref}`).toBeGreaterThanOrEqual(coreRank(ref));
        else expect(coreRank(as), `${st} vs ${ref}`).toBeLessThanOrEqual(coreRank(ref));
      }
    }
    expect(aliasPlace("data-loading")).toBe("disabled");
    expect(aliasPlace("aria-busy")).toBe("invalid");
    expect(aliasPlace("aria-selected=false")).toBe("open");
    expect(aliasPlace("aria-pressed=mixed")).toBe("disabled");
    expect(aliasPlace("aria-haspopup")).toBe("hover");
  });

  it("the placement builds: every alias with hover, focus, active, checked and disabled beside it, on one property, gives no error and no hover warning", async () => {
    const states = ALIASED.map((st) => ({ state: st, css: { color: "red" } }));
    const t = { components: { recipes: { a: { root: { css: { color: "black" }, states: [{ state: "hover", css: { color: "#111" } }, { state: "focus", css: { color: "#222" } }, { state: "active", css: { color: "#333" } }, { state: "checked", css: { color: "#444" } }, { state: "disabled", css: { color: "#555" } }, ...states] } } } } };
    const raw = migrate(t, { axes: { a: { root: "root" } } }).raw;
    expect(await errorsOf(raw)).toEqual([]);
    expect((await messages(raw)).filter((m) => m.code === "cascade.hover-loses")).toEqual([]);
  });

  it("a mixin of a domain recipe reads the alias too, and a has on a data state is the alias", async () => {
    const t = { colors: { primary: "#4dabf7", recipes: { solid: { primary: { background: "primary", states: [{ state: "data-loading", background: "primary" }, { has: "data-pinned", background: "primary" }] } } } } };
    const raw = migrate(t).raw as Dict;
    expect(raw["colors"]["mixins"]["solid"]["primary"]["states"]["loading"]).toBeDefined();
    expect(raw["colors"]["mixins"]["solid"]["primary"]["when"][0]["if"]).toEqual({ has: { state: "pinned" } });
    expect(Object.keys(raw["states"])).toEqual(["loading", "pinned"]);
  });

  it("data-state=<core state> stays an alias placed like any data state; the Done line names the shorter form; a top-level 0.1 states key is listed, never carried", async () => {
    const t = { states: { x: 1 }, components: { recipes: { a: { root: { css: { display: "none" }, states: [{ state: "data-state=open", css: { display: "block" } }, { state: "data-state=checked", css: { color: "red" } }] } } } } };
    const out = migrate(t, { axes: { a: { root: "root" } } });
    const raw = out.raw as Dict;
    expect(raw["states"]).toEqual({ stateChecked: { as: "stateOpen", members: [{ data: { state: "checked" } }] }, stateOpen: { as: "disabled", members: [{ data: { state: "open" } }] } });
    expect(raw["components"]["a"]["states"]).toEqual({ stateOpen: { css: { display: "block" } }, stateChecked: { css: { color: "red" } } });
    const done = out.items.filter((i) => i.kind === "done").map((i) => i.what);
    expect(done.find((w) => w.startsWith("data-state=open"))).toMatch(/open: \[\{ data: \{ state: "open" \} \}\].*also matches \[open\].*selected band/);
    const old = out.items.filter((i) => i.kind === "unmigrated" && i.path === "states");
    expect(old).toHaveLength(1);
    expect(old[0]!.entries).toEqual(['{"x":1}']);
    expect(await errorsOf(raw)).toEqual([]);
  });

  it("an input `states` key is listed unmigrated and never carried, with aliases or without", () => {
    const none = migrate({ states: { x: 1 }, layout: { spacing: { base: 4 } } });
    expect((none.raw as Dict)["states"]).toBeUndefined();
    expect(none.items.filter((i) => i.kind === "unmigrated" && i.path === "states")).toHaveLength(1);
    const some = migrate({ states: { x: 1 }, components: { recipes: { a: { root: { css: { color: "red" }, states: [{ state: "data-loading", css: { color: "blue" } }] } } } } }, { axes: { a: { root: "root" } } });
    expect(Object.keys((some.raw as Dict)["states"])).toEqual(["loading"]);
    expect(some.items.filter((i) => i.kind === "unmigrated" && i.path === "states")).toHaveLength(1);
  });
});

describe("1b. states at one place (Q1254, Q1258, Q1260): the order, and the entry for a flipped winner", () => {
  const one = (states: Dict[], extra: Dict = {}): { out: ReturnType<typeof migrate>; root: Dict } => {
    const out = migrate({ components: { recipes: { a: { root: { css: { color: "black", background: "white", ...extra }, states } } } } }, { axes: { a: { root: "root" } } });
    return { out, root: (out.raw as Dict)["components"]["a"] };
  };
  const built = async (raw: unknown): Promise<Awaited<ReturnType<typeof build>>> => build(raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
  const winner = async (raw: unknown, ctx: Dict, prop = "width"): Promise<unknown> => resolve((await built(raw)).model as never, "a", ctx as never).find((p) => p.property === prop)?.value;

  it("three data states and disabled on one property: written in 0.1's order, no entry for any pair, no overlap, and the last data state wins", async () => {
    const { out, root } = one([{ state: "data-a", css: { width: "1px" } }, { state: "data-b", css: { width: "2px" } }, { state: "disabled", css: { width: "5px" } }, { state: "data-c", css: { width: "3px" } }]);
    const raw = out.raw as Dict;
    expect(Object.keys(raw["states"])).toEqual(["a", "b", "c"]);
    // aliases that would share one place are a chain in 0.1's order: the first after the core state, each next after the one before
    expect(Object.values(raw["states"]).map((v) => (v as Dict)["as"])).toEqual(["disabled", "a", "b"]);
    expect(root["when"]).toBeUndefined();
    expect(out.rewrites["combination"]).toBeUndefined();
    expect(await errorsOf(raw)).toEqual([]);
    expect((await messages(raw)).filter((m) => m.code.startsWith("cascade."))).toEqual([]);
    expect(await winner(raw, { states: ["disabled", "a", "b", "c"] })).toMatchObject({ value: 3 });
    expect(await winner(raw, { states: ["disabled", "a", "b"] })).toMatchObject({ value: 2 });
    expect(await winner(raw, { states: ["disabled"] })).toMatchObject({ value: 5 });
  });

  it("a state 0.2 sorts before an alias that 0.1 ranked before it gets the entry for both with 0.1's winner, counted and listed in plain words", async () => {
    const { out, root } = one([{ state: "aria-busy", css: { width: "1px" } }, { state: "pressed", css: { width: "2px" } }]);
    expect(root["when"]).toEqual([{ if: { state: ["busy", "pressed"] }, css: { width: "2px" } }]);
    expect(out.rewrites["combination"]).toBe(1);
    expect(out.items.filter((i) => i.kind === "done" && String(i.path).startsWith("components")).map((i) => i.what)).toEqual(["busy and pressed: the entry for both keeps 0.1's winner, pressed (0.2 sorts them the other way round)"]);
    expect(await errorsOf(out.raw)).toEqual([]);
    expect(await winner(out.raw, { states: ["busy", "pressed"] })).toMatchObject({ value: 2 });
  });

  it("a raw aria condition core places at its state against an alias: the same entry", async () => {
    const { out, root } = one([{ state: "aria-sort=ascending", css: { width: "1px" } }, { state: "aria-current=page", css: { width: "2px" } }]);
    expect(root["when"]).toContainEqual({ if: { state: "sortAscending", aria: { current: "page" } }, css: { width: "2px" } });
    expect(await errorsOf(out.raw)).toEqual([]);
    expect(await winner(out.raw, { states: ["sortAscending"], aria: { current: "page" } })).toMatchObject({ value: 2 });
  });

  it("an entry that sets the property on the part and a mixin it uses is compared across both", async () => {
    const t = { colors: { primary: "#4dabf7", recipes: { solid: { primary: { background: "primary", states: [{ state: "aria-busy", background: "primary" }] } } } }, components: { recipes: { a: { root: { colors: "solid.primary", css: { color: "red" }, states: [{ state: "pressed", css: { background: "red" } }] } } } } };
    const out = migrate(t, { axes: { a: { root: "root" } } });
    expect(JSON.stringify((out.raw as Dict)["components"]["a"])).toContain('"state":["busy","pressed"]');
  });

  it("two values of one attribute never match together: no entry", async () => {
    const { out, root } = one([{ state: "aria-sort=ascending", css: { color: "red" } }, { state: "aria-sort=descending", css: { color: "blue" } }]);
    expect(root["when"]).toBeUndefined();
    expect(await errorsOf(out.raw)).toEqual([]);
  });

  type S = { s: string; ctx: (names: Dict) => Dict; core?: string };
  const CSS = ["hover", "focus", "focus-visible", "focus-within", "active", "checked", "indeterminate", "open", "disabled", "pressed", "link", "visited", "placeholder-shown", "read-only"];
  const states: S[] = [
    ...CSS.map((s) => ({ s, ctx: () => ({ states: [s.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())] }), core: s })),
    { s: "aria-pressed", ctx: () => ({ states: ["pressed"] }), core: "pressed" },
    { s: "aria-checked=mixed", ctx: () => ({ states: ["indeterminate"] }), core: "indeterminate" },
    ...["selected", "expanded", "checked", "required"].map((n) => ({ s: `aria-${n}`, ctx: () => ({ states: [n] }), core: n })),
    { s: "aria-current=page", ctx: () => ({ aria: { current: "page" } }) },
    { s: "aria-invalid=grammar", ctx: () => ({ aria: { invalid: "grammar" } }) },
    ...ALIASED.map((s) => ({ s, ctx: (names: Dict) => ({ states: [names[s]] }) })),
    ...["data-a", "data-b", "data-c"].map((s) => ({ s, ctx: (names: Dict) => ({ states: [names[s]] }) })),
  ];
  const attr = (s: string): string => (s.startsWith("aria-") || s.startsWith("data-state") ? s.split("=")[0]! : s);
  const rank = (s: string): number => (s.startsWith("data-") ? ORDER_01.length : ORDER_01.indexOf(slot(s)));
  const members: Dict = { "aria-pressed=false": { aria: { pressed: "false" } }, "aria-busy": { aria: "busy" }, "aria-hidden": { aria: "hidden" }, "data-loading": { data: "loading" }, "data-state=busy": { data: { state: "busy" } }, "data-a": { data: "a" }, "data-b": { data: "b" }, "data-c": { data: "c" } };
  /** One part per ordered combination of states, each setting one property to its own value; the winner the build prints against 0.1's (the later slot, a later authored data state). */
  const winners = async (combos: number[][]): Promise<string[]> => {
    const recipes: Dict = { root: { css: { width: "0px" } } };
    combos.forEach((c, n) => { recipes[`p${n}`] = { css: { width: "0px" }, states: c.map((i) => ({ state: states[i]!.s, css: { width: `${i + 1}px` } })) }; });
    const out = migrate({ components: { recipes: { a: recipes } } }, { axes: { a: { root: "root" } } });
    const raw = out.raw as Dict;
    const bad: string[] = [];
    const errs = await errorsOf(raw);
    if (errs.length > 0) bad.push(...errs.slice(0, 5));
    const names: Dict = {};
    for (const s of states) {
      const m = members[s.s] ?? { aria: Object.fromEntries([s.s.replace(/^aria-/, "").split("=")]) };
      const key = Object.entries((raw["states"] ?? {}) as Dict).find(([, v]) => JSON.stringify((v as Dict)["members"][0]) === JSON.stringify(m))?.[0];
      if (key !== undefined) names[s.s] = key;
    }
    const model = (await built(raw)).model as never;
    combos.forEach((c, n) => {
      const ctx = { aria: Object.assign({}, ...c.map((i) => states[i]!.ctx(names)["aria"] ?? {})), states: c.flatMap((i) => states[i]!.ctx(names)["states"] ?? []) };
      // 0.1's winner: the later slot; data states share a slot, the later written wins
      const win = c.reduce((a, i) => (rank(states[i]!.s) >= rank(states[a]!.s) ? i : a), c[0]!);
      const got = resolve(model, `a.p${n}`, ctx as never).find((p) => p.property === "width")?.value as { value?: number } | undefined;
      if (got?.value !== win + 1) bad.push(`${c.map((i) => states[i]!.s).join(" then ")}: got ${got?.value}, 0.1 gave ${win + 1} (${states[win]!.s})`);
    });
    return bad;
  };
  const together = (c: number[]): boolean => c.every((i, k) => c.slice(k + 1).every((j) => (states[i]!.core === undefined || states[i]!.core !== states[j]!.core) && !((states[i]!.s.startsWith("aria-") || states[i]!.s.startsWith("data-state")) && attr(states[i]!.s) === attr(states[j]!.s))));

  it("every pair of the states migrate handles, on one property, in both orders: the printed winner is 0.1's", async () => {
    const pairs: number[][] = [];
    states.forEach((_x, i) => states.forEach((_y, j) => { if (i !== j && together([i, j])) pairs.push([i, j]); }));
    expect(pairs.length).toBeGreaterThan(1200);
    expect(await winners(pairs)).toEqual([]);
  });

  it("a sample of triples (a fixed seed), each in a shuffled order: the build has no error and the winner is 0.1's", async () => {
    let seed = 20261222;
    const rnd = (n: number): number => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296) * n | 0;
    const triples: number[][] = [];
    while (triples.length < 600) {
      const c = [rnd(states.length), rnd(states.length), rnd(states.length)];
      if (new Set(c).size === 3 && together(c)) triples.push(c);
    }
    expect(await winners(triples)).toEqual([]);
  });

  it("a Radix-style kit: three data states authored in different orders on two components, no overlap, and each component's last authored wins", async () => {
    const mk = (names: string[]): Dict => ({ root: { css: { width: "0px" }, states: names.map((n, i) => ({ state: n, css: { width: `${i + 1}px` } })) } });
    const out = migrate({ components: { recipes: { a: mk(["data-disabled", "data-selected", "data-highlighted"]), option: mk(["data-highlighted", "data-selected", "data-disabled"]) } } }, { axes: { a: { root: "root" }, option: { root: "root" } } });
    expect(await errorsOf(out.raw)).toEqual([]);
    const model = (await built(out.raw)).model as never;
    const bg = (c: string, st: string[]): unknown => resolve(model, c, { states: st } as never).find((p) => p.property === "width")?.value;
    expect(bg("option", ["highlighted", "selectedData", "disabledData"])).toMatchObject({ value: 3 });
    expect(bg("option", ["highlighted", "selectedData"])).toMatchObject({ value: 2 });
    expect(bg("a", ["highlighted", "selectedData", "disabledData"])).toMatchObject({ value: 3 });
    expect(out.rewrites["combination"]).toBeGreaterThan(0);
  });

  it("open + aria-selected + aria-expanded, and hover + placeholder-shown + aria-required, each authored in 0.1's reverse: no overlap, 0.1's winner", async () => {
    const t = { components: { recipes: {
      a: { root: { css: { width: "0px" }, states: [{ state: "aria-expanded", css: { width: "3px" } }, { state: "aria-selected", css: { width: "2px" } }, { state: "open", css: { width: "1px" } }] } },
      b: { root: { css: { width: "0px" }, states: [{ state: "aria-required", css: { width: "3px" } }, { state: "placeholder-shown", css: { width: "2px" } }, { state: "hover", css: { width: "1px" } }] } },
    } } };
    const out = migrate(t, { axes: { a: { root: "root" }, b: { root: "root" } } });
    expect(await errorsOf(out.raw)).toEqual([]);
    const model = (await built(out.raw)).model as never;
    const w = (c: string, st: string[]): unknown => resolve(model, c, { states: st } as never).find((p) => p.property === "width")?.value;
    expect(w("a", ["open", "selected", "expanded"])).toMatchObject({ value: 3 });
    expect(w("a", ["open", "selected"])).toMatchObject({ value: 2 });
    expect(w("b", ["hover", "placeholderShown", "required"])).toMatchObject({ value: 3 });
    expect(w("b", ["hover", "placeholderShown"])).toMatchObject({ value: 2 });
  });

  it("a bare aria-invalid beside aria-current=page is written in the spelling core accepts, and builds", async () => {
    const { out } = one([{ state: "aria-invalid", css: { width: "1px" } }, { state: "aria-current=page", css: { width: "2px" } }]);
    expect(JSON.stringify((out.raw as Dict)["components"]["a"]["when"])).toContain('{"if":{"aria":{"current":"page"},"state":"invalid"},"css":{"width":"2px"}}');
    expect(await errorsOf(out.raw)).toEqual([]);
    expect(await winner(out.raw, { states: ["invalid"], aria: { current: "page" } })).toMatchObject({ value: 2 });
  });
});

describe("1c. has, within and at against a plain state (F3)", () => {
  const built = async (raw: unknown): Promise<Awaited<ReturnType<typeof build>>> => build(raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
  const root = (states: Dict[], extra: Dict = {}): Dict => ({ breakpoints: { md: 768 }, components: { recipes: { x: { root: { css: { width: "0px" }, states, ...extra } } } } });
  const axes = { x: { root: "root" } };

  it("a `has` entry against a state that 0.1 sorted later is a changed-winner item naming both entries and both values (the comparison of winners.ts, 223a, replaced the check line)", async () => {
    const out = migrate(root([{ has: "aria-busy", css: { width: "1px" } }, { state: "pressed", css: { width: "2px" } }]), { axes });
    const b = await built(out.raw);
    const found = compareWinners(out.winners, out.raw, b.model);
    expect(found).toHaveLength(1);
    expect(found[0]!.kind).toBe("changed-winner");
    expect(found[0]!.what).toContain("0.1 showed 2px");
    expect(found[0]!.what).toContain("0.2 shows 1px");
    expect(found[0]!.entries).toHaveLength(2);
    expect(found[0]!.entries[0]).toContain("pressed");
    expect(found[0]!.entries[1]).toContain("components.x.when[0]");
  });

  it("the same state read through the same `within` subject gets the entry for both, and builds", async () => {
    const out = migrate({ components: { recipes: { x: { root: { css: { width: "0px" } }, t: { css: { width: "0px" }, states: [{ state: "aria-busy", within: "root", css: { width: "1px" } }, { state: "pressed", within: "root", css: { width: "2px" } }] } } } } }, { axes });
    expect(JSON.stringify((out.raw as Dict)["components"]["x"]["parts"]["t"]["when"])).toContain('"within":{"part":"root","state":["busy","pressed"]}},"css":{"width":"2px"}');
    expect(await errorsOf(out.raw)).toEqual([]);
    const model = (await built(out.raw)).model as never;
    const ctx = { states: [], ancestors: [{ part: "x.root", states: ["busy", "pressed"] }] };
    expect(resolve(model, "x.t", ctx as never).find((p) => p.property === "width")?.value).toMatchObject({ value: 2 });
  });

  it("a responsive entry on aria-busy against a plain pressed: the entry for both, under the same breakpoint", async () => {
    const out = migrate(root([{ state: "pressed", css: { width: "2px" } }], { responsive: [{ breakpoint: "md", query: "min", state: "aria-busy", css: { width: "1px" } }] }), { axes });
    expect(JSON.stringify((out.raw as Dict)["components"]["x"]["when"])).toContain('"at":"md","state":["busy","pressed"]},"css":{"width":"2px"}');
    expect(await errorsOf(out.raw)).toEqual([]);
    const model = (await built(out.raw)).model as never;
    const bg = (width: number): unknown => resolve(model, "x", { states: ["busy", "pressed"], width } as never).find((p) => p.property === "width")?.value;
    expect(bg(900)).toMatchObject({ value: 2 });
    expect(bg(500)).toMatchObject({ value: 2 });
  });
});

describe("2. within reads (Q1226)", () => {
  const map = { box: { root: "root", axes: { size: ["root.sm", "root.lg"] }, defaults: { size: "md" }, modifiers: { selected: { part: "root" } } }, star: { root: "icon" } };
  const theme = (tick: unknown[]): Dict => ({ components: { recipes: {
    box: { root: { css: { display: "flex" }, variants: { sm: { css: { padding: "2px" } }, lg: { css: { padding: "8px" } } } }, selected: { css: { color: "red" } }, tick: { css: { opacity: "0" }, states: tick } },
    star: { icon: { css: { width: "16px" } } },
  } } });
  const tick = (list: unknown[]): Dict => ((migrate(theme(list), { axes: map as never }).raw as Dict)["components"]["box"]["parts"]["tick"]);

  it("an ancestor's hover and a variant → 0.2 within with state and axis", () => {
    const t = tick([{ state: "hover", within: "root", css: { color: "red" } }, { within: "root.sm", css: { width: "12px" } }, { state: "hover", within: "root.lg", css: { width: "20px" } }, { has: "checked", within: "root", css: { opacity: "1" } }]);
    expect(t["when"]).toEqual([
      { if: { within: { part: "root", state: "hover" } }, css: { color: "red" } },
      { if: { within: { part: "root", axis: { size: "sm" } } }, css: { width: "12px" } },
      { if: { within: { part: "root", axis: { size: "lg" }, state: "hover" } }, css: { width: "20px" } },
      { if: { within: { part: "root", has: { state: "checked" } } }, css: { opacity: "1" } },
    ]);
  });

  it("a read of a modifier recipe is the on/off axis; another component's part is `component.part`; its own part and an unknown recipe are listed", () => {
    const out = migrate(theme([{ within: "selected", css: { color: "red" } }, { state: "hover", within: "components:star.icon", css: { width: "20px" } }, { within: "tick", css: { width: "1px" } }, { within: "nope", css: { width: "2px" } }]), { axes: map as never });
    const t = (out.raw as Dict)["components"]["box"]["parts"]["tick"];
    expect(t["when"]).toEqual([
      { if: { within: { part: "root", axis: { selected: true } } }, css: { color: "red" } },
      { if: { within: { part: "star.root", state: "hover" } }, css: { width: "20px" } },
    ]);
    const left = out.items.filter((i) => i.kind === "unmigrated" && under(i, "components.box")).map((i) => i.what);
    expect(left).toHaveLength(2);
    const fixes = out.items.filter((i) => i.kind === "unmigrated" && under(i, "components.box")).map((i) => i.fix);
    expect(fixes).toEqual(expect.arrayContaining(["read the part's own state instead (a state of this part, not a within)", "the 0.1 within names nothing: remove it, or name a recipe the component has"]));
    expect(left.filter((w) => /own part/.test(w))).toHaveLength(1);
    expect(left.filter((w) => /names no recipe/.test(w))).toHaveLength(1);
  });

  it("a within with an env or mode of its own keeps them on the entry, not in the subject", () => {
    const t = tick([{ state: "motion-reduce", within: "root", mode: "size.sm", css: { transition: "none" } }]);
    expect(t["when"]).toEqual([{ if: { env: "reduced-motion", mode: { size: "sm" }, within: { part: "root" } }, css: { transition: "none" } }]);
  });

  it("the migrated within builds", async () => {
    const out = migrate(theme([{ state: "hover", within: "root.sm", css: { color: "red" } }, { within: "selected", css: { color: "red" } }]), { axes: map as never });
    expect(await errorsOf(out.raw)).toEqual([]);
  });
});

describe("3. pseudo-elements and the responsive variant swap (Q1227)", () => {
  const t = (fields: Dict): Dict => ({ breakpoints: { sm: 576, md: 768, lg: 992 }, components: { recipes: { x: fields } } });

  it("before and after with a hover inside → pseudo blocks that carry the state", async () => {
    const out = migrate(t({ root: { css: { position: "relative" }, pseudo: { before: { css: { content: '""', display: "block" }, states: [{ state: "hover", css: { opacity: "0.5" } }] }, after: { css: { content: '"x"' } } } } }), { axes: { x: { root: "root" } } });
    const root = (out.raw as Dict)["components"]["x"];
    expect(root["pseudo"]).toEqual({
      before: { css: { content: '""', display: "block" }, when: [{ if: { state: "hover" }, css: { opacity: "0.5" } }] },
      after: { css: { content: '"x"' } },
    });
    expect(out.items.filter((i) => i.kind === "unmigrated" && under(i, "components"))).toEqual([]);
    expect(await errorsOf(out.raw)).toEqual([]);
  });

  it("a responsive swap to a sibling recipe → a when with at that carries its declarations; the recipe's composition fields are listed (0.2 takes no use under at)", async () => {
    const raw = { ...t({ root: { css: { padding: "8px" }, responsive: [{ breakpoint: "lg", query: "min", variant: "compact" }] }, compact: { colors: "solid.p", css: { padding: "2px", gap: "1px" } } }), colors: { p: "#4dabf7", recipes: { solid: { p: { background: "p" } } } } };
    const out = migrate(raw, { axes: { x: { root: "root", axes: {} } } });
    const x = (out.raw as Dict)["components"]["x"];
    expect(x["parts"]).toBeUndefined();
    expect(x["when"]).toEqual([{ if: { at: "lg" }, css: { padding: "2px", gap: "1px" } }]);
    expect(out.items.filter((i) => i.kind === "done").map((i) => i.what)).toContain("compact is only adopted by a responsive swap: its declarations are written under that breakpoint, so it is not a part of x");
    expect(out.rewrites["swap"]).toBe(1);
    expect(out.items.filter((i) => i.kind === "unmigrated" && under(i, "components.x")).map((i) => i.what)).toEqual([expect.stringMatching(/also sets colors: solid\.p, and 0\.2 takes no `use` under a breakpoint/)]);
    expect(await errorsOf(out.raw)).toEqual([]);
  });

  it("a swap to `recipe.variant` is the variant's own delta, on top of the root's axis value", async () => {
    const out = migrate(t({ root: { css: { padding: "8px" }, variants: { dense: { css: { padding: "2px" } } }, responsive: [{ breakpoint: "md", query: "min", variant: "root.dense" }] } }), { axes: { x: { root: "root", axes: { density: ["root.dense"] }, defaults: { density: "roomy" } } } });
    const x = (out.raw as Dict)["components"]["x"];
    expect(x["when"]).toContainEqual({ if: { at: "md" }, css: { padding: "2px" } });
    expect(await errorsOf(out.raw)).toEqual([]);
  });

  it("0.1's variants inherited the swap, so at the breakpoint the swap won over a value of an axis that sets the same property: 0.2 gives that winner", async () => {
    const raw = { breakpoints: { sm: 576, md: 768, lg: 992 }, components: { recipes: { x: { root: { css: { padding: "8px" }, variants: { sm: { css: { padding: "4px" } } }, responsive: [{ breakpoint: "md", query: "min", variant: "big" }] }, big: { css: { padding: "12px" } } } } } };
    const out = migrate(raw, { axes: { x: { root: "root", axes: { size: ["root.sm"] }, defaults: { size: "md" } } } });
    const root = (out.raw as Dict)["components"]["x"];
    expect(root["when"]).toEqual([
      { if: { at: "md" }, css: { padding: "12px" } },
    ]);
    // the value's own content, and its swap at md as an inner `when` (it ANDs with the value's condition)
    expect(root["axes"]["size"]["sm"]).toEqual({ css: { padding: "4px" }, when: [{ if: { at: "md" }, css: { padding: "12px" } }] });
    expect(await errorsOf(out.raw)).toEqual([]);
    const built = await build(out.raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
    const padding = (width: number, size: string): unknown => resolve(built.model as never, "x", { axes: { size }, width } as never).find((p) => p.property === "paddingTop")?.value;
    expect(padding(500, "sm")).toMatchObject({ value: 4 });
    expect(padding(800, "sm")).toMatchObject({ value: 12 });
    expect(padding(800, "md")).toMatchObject({ value: 12 });
  });

  it("the swap is also written under a value of an axis that sets a swapped property through vars, and under an on/off recipe of the part; the variant's own responsive entry at that breakpoint wins", async () => {
    const raw = { breakpoints: { sm: 576, md: 768, lg: 992 }, components: { recipes: { x: {
      root: { css: { padding: "8px" }, vars: { gap: "1px" }, variants: { sm: { css: { padding: "4px" }, vars: { gap: "2px" }, responsive: [{ breakpoint: "md", query: "min", css: { padding: "6px" } }] }, lg: { vars: { gap: "3px" } } }, responsive: [{ breakpoint: "md", query: "min", variant: "big" }] },
      big: { css: { padding: "12px" }, vars: { gap: "9px" } },
      tight: { css: { padding: "1px" } },
    } } } };
    const out = migrate(raw, { axes: { x: { root: "root", axes: { size: ["root.sm", "root.lg"] }, defaults: { size: "md" }, modifiers: { tight: { part: "root" } } } } });
    const x = (out.raw as Dict)["components"]["x"];
    const whens = JSON.stringify([x["when"], x["axes"]["size"]]);
    // the swapped vars reach the value of the axis that sets them; the variant's own entry at md leaves padding out of that copy
    expect(JSON.stringify(x["axes"]["size"]["lg"])).toContain('{"if":{"at":"md"},"vars":{"gap":"9px"}}');
    expect(JSON.stringify(x["axes"]["size"]["sm"])).toContain('{"if":{"at":"md"},"css":{"padding":"6px"},"vars":{"gap":"9px"}}');
    expect(whens).toContain('"at":"md","axis":{"tight":true}');
    expect(await errorsOf(out.raw)).toEqual([]);
  });

  it("a swap to a recipe that does not exist is listed", () => {
    const out = migrate(t({ root: { css: { padding: "8px" }, responsive: [{ breakpoint: "md", variant: "ghost" }] } }), { axes: { x: { root: "root" } } });
    expect(out.items.filter((i) => i.kind === "unmigrated" && under(i, "components.x")).map((i) => i.what)).toEqual([expect.stringMatching(/names no recipe or variant/)]);
  });
});

describe("4. the build's hover warning", () => {
  const dirs: string[] = [];
  afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
  const run = async (theme: Dict, ...args: string[]): Promise<{ code: number; report: string; err: string }> => {
    const dir = mkdtempSync(join(tmpdir(), "refract-migrate-"));
    dirs.push(dir);
    writeFileSync(join(dir, "t.json"), JSON.stringify(theme, null, 2));
    let err = "";
    const code = await runMigrate(["t.json", ...args], { cwd: dir, stdout: { write: () => undefined }, stderr: { write: (x) => (err += x) } });
    return { code, report: readFileSync(join(dir, "migrate-report.md"), "utf8"), err };
  };

  it("a migrated theme whose aliases share properties with hover has no hover warning, whatever 0.1 state it came from", async () => {
    const states = ALIASED.map((st) => ({ state: st, css: { background: "#fdd" } }));
    const r = await run({ components: { recipes: { x: { root: { css: { background: "white" }, states: [{ state: "hover", css: { background: "#eee" } }, ...states] } } } } });
    expect(r.code).toBe(0);
    expect(r.report).not.toContain("hover wins");
    expect(r.err).not.toContain("hover-loses");
  });

  it("a warning core raises for a hand-made 0.2 state (a carried key) is a check line with the 0.1 line, and the exit code stays 0", async () => {
    const r = await run({ layout: { spacing: { base: 4 } }, globals: { elements: { a: { css: { color: "red" }, states: { hover: { css: { color: "blue" } } }, when: [{ if: { aria: "busy" }, css: { color: "green" } }] } } } });
    expect(r.code).toBe(0);
    expect(r.report).toMatch(/- \[ \] check: globals\.elements\.a\.when\[0\] \(t\.json:\d+\) — warning: .*hover wins/);
    expect(r.err).toMatch(/hover wins/);
  });
});

// Random themes, and random brands for them: a brand is a child theme on part of the page, so what it shows is compared with a build of the child theme (brand-random.test.ts and retheme-random.test.ts of the CSS adapter, width-modes-reader.test.ts of the JSON adapter). The same seed gives the same theme.
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- raw themes, read as data

const ref = (path: string, ...modifiers: R[]): R => ({ ref: path, ...(modifiers.length > 0 && { modifiers }) });
const nest = (path: string, v: unknown): R => path.split(".").reduceRight<unknown>((o, k) => ({ [k]: o }), v) as R;
const at = (o: R, path: string): unknown => path.split(".").reduce<unknown>((x, k) => (x as R | undefined)?.[k], o);
const isObj = (v: unknown): v is R => v !== null && typeof v === "object" && !Array.isArray(v);
const merge = (a: R, b: R): R => Object.entries(b).reduce((o, [k, v]) => ({ ...o, [k]: isObj(o[k]) && isObj(v) ? merge(o[k], v) : v }), a);

/** mulberry32: neighbouring seeds give unrelated themes. */
export function randomOf(seed: number): { next: () => number; chance: (p: number) => boolean; pick: <T>(xs: readonly T[]) => T } {
  let state = seed;
  const next = (): number => {
    let t = (state = (state + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, chance: (p) => next() < p, pick: (xs) => xs[Math.floor(next() * xs.length)]! };
}

/** The raw theme of a seed, and its modes with the default first. */
export function randomTheme(seed: number): { theme: R; modes: Record<string, (string | boolean)[]> } {
  const { next, chance, pick } = randomOf(seed);
  const all: Record<string, (string | boolean)[]> = { theme: ["light", "dark"], density: ["roomy", "compact"], tone: chance(0.3) ? ["calm", "loud", "quiet"] : ["calm", "loud"], dim: [false, true] };
  const modes = Object.fromEntries(Object.entries(all).filter(([m]) => chance(m === "dim" ? 0.25 : 0.55)).slice(0, 3));
  const wide = chance(0.6);
  /** A token form: `value` makes a value; every pair of modes with cells has a cell of its own, nested in the first. `entry`: settings a mode's entry may have beside its value. */
  const form = (value: () => unknown, extra: R = {}, entry?: () => R): R => {
    const used = Object.keys(modes).filter(() => chance(0.5)).map((m): [string, (string | boolean)[]] => {
      const values = modes[m]!.filter((v) => v !== false && chance(0.65));
      return [m, values.length > 0 ? values : [modes[m]!.at(-1)!]];
    });
    const widths = (): R => (!wide || chance(0.55) ? {} : chance(0.75) ? { at: Object.fromEntries(["md", "lg"].filter(() => chance(0.6)).map((b) => [b, value()])) } : { when: [{ if: { at: pick([{ max: "md" }, { max: "lg" }, { min: "md", max: "lg" }]) }, value: value() }] });
    const cell = (rest: typeof used, top: boolean): R => {
      const w = widths();
      const has = Object.values(w).some((x) => Object.keys(x as R).length > 0);
      const nested = Object.fromEntries(rest.map(([m, values], i) => [m, Object.fromEntries(values.map((v) => [String(v), cell(rest.slice(i + 1), false)]))]));
      return { ...((top || !has || chance(0.75)) && { base: value() }), ...(top ? extra : entry && chance(0.2) && entry()), ...(has && w), ...(rest.length > 0 && { modes: nested }) };
    };
    return cell(used, true);
  };
  const colour = (): string => `oklch(${pick([32, 48, 56, 70, 84])}% ${pick([0.12, 0.12, 0.08, 0.02])} ${pick([20, 140, 250])})`;
  const size = (): number => pick([4, 8, 10, 12, 16, 22]);
  const before = (group: string, names: string[], i: number, own: () => unknown, change: () => R, p = 0.35) => (): unknown => (i > 0 && chance(p) ? ref(`${group}.${names[Math.floor(next() * i)]}`, ...(chance(0.4) ? [change()] : [])) : own());
  const sizes = ["s0", "s1", "s2"], colours = ["c0", "c1", "c2"];
  const change = (): R => pick<R>([{ alpha: 0.5 }, { shift: 10 }, { adjust: { c: 0.5 } }, { contrast: [ref("colors.paper"), ref("colors.night")] }]);
  const ladder = (): unknown => pick<unknown>([true, true, { anchor: 500 }, { anchor: 700, labels: [100, 300, 500, 700] }, { curve: "linear", labels: [100, 500, 900] }]);
  const own = (extra: R): (() => R) | undefined => (isObj(extra["ladder"]) && extra["ladder"]["curve"] === "linear" ? undefined : () => ({ ladder: pick<R>([{ at: { 100: { l: 96 } } }, { anchor: 300 }]) }));
  const scale = (): R => ({ scale: pick<unknown>([{ ratio: 1.25 }, { ratio: 1.4 }, { xs: 0.5, lg: 2 }]) });
  const reads = (): (() => unknown) => before("layout.sizes", sizes, 3, size, () => ({ multiply: 2 }), chance(0.3) ? 0.6 : 0);
  const l0 = { ladder: ladder() }, l1 = { ladder: ladder() }, sp = scale();
  const theme: R = {
    format: 2,
    ...(Object.keys(modes).length > 0 && { modes: Object.fromEntries(Object.entries(modes).map(([m, v]) => [m, m === "theme" ? { values: v, bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } } : v.filter((x) => x !== false)])) }),
    breakpoints: { md: 768, lg: 1024 },
    layout: { sizes: Object.fromEntries(sizes.map((n, i) => [n, form(before("layout.sizes", sizes, i, size, () => ({ multiply: 2 })))])), spacing: form(reads(), sp, isObj(sp["scale"]) && "ratio" in sp["scale"] ? () => ({ scale: { ratio: 1.6 } }) : undefined) },
    typography: { fontSize: form(() => pick([14, 16, 18, 20]), { scale: { ratio: pick([1.2, 1.25]) } }) },
    animation: { duration: form(() => pick([100, 200, 300]), { scale: { fast: 0.5 } }) },
    colors: {
      paper: "#ffffff",
      night: "#111111",
      ...Object.fromEntries(colours.map((n, i) => [n, form(before("colors", colours, i, colour, change))])),
      l0: form(colour, l0, own(l0)),
      l1: form(before("colors", colours, 3, colour, () => ({ adjust: { c: 0.8 } }), 0.6), l1, own(l1)),
    },
    effects: { shadow: { one: form(() => ({ offsetX: 0, offsetY: 1, blur: 2, color: ref(`colors.${pick([...colours, "l0.500"])}`, ...(chance(0.7) ? [{ alpha: pick([0.2, 0.5]) }] : [])) })) } },
    // a part for each value of a mode, which fixes the mode in it
    ...(chance(0.4) && { components: Object.fromEntries(Object.entries(modes).flatMap(([m, values]) => values.filter((v) => v !== false).map((v) => [`own-${m}-${v}`, { sets: { [m]: v } }]))) }),
  };
  // a live seed is a value, with no table on a mode
  for (const path of ["layout.spacing", "colors.l0"]) {
    const t = at(theme, path) as R;
    if (t["modes"] === undefined && !isObj(t["base"]) && chance(0.4)) t["live"] = true;
  }
  // a brand writes values the theme does not have, so what it writes can be told from what it leaves
  if (chance(0.45)) {
    const apart = randomOf(seed ^ 0x3c6ef372);
    // a length that is a reference, with a value of its own at a breakpoint, which a brand may write over
    const over = wide ? apart.pick([undefined, undefined, "s2", "spacing"]) : undefined;
    const reference = { base: ref("layout.sizes.s0"), at: { md: apart.pick([10, 12]) } };
    if (over === "s2") theme["layout"]["sizes"][over] = reference;
    if (over === "spacing") theme["layout"][over] = { ...sp, ...reference };
    const names = chance(0.4) ? ["acme", "zed"] : ["acme"];
    theme["brands"] = Object.fromEntries(names.map((b, n) => {
      const writes: R[] = [];
      for (const [path, value] of [...sizes.map((s) => [`layout.sizes.${s}`, () => 31 + n] as const), ["layout.spacing", () => 33 + n] as const, ["typography.fontSize", () => 23 + n] as const, ...["c0", "c1", "l0", "l1"].map((c) => [`colors.${c}`, () => `oklch(${41 + n}% ${pick([0.11, 0.02])} 300)`] as const)]) {
        if (!chance(0.3) && path !== `layout.${over === "s2" ? "sizes.s2" : over}`) continue;
        const form = at(theme, path) as R;
        const entries = Object.entries((form["modes"] ?? {}) as R).flatMap(([m, t]) => Object.keys(t as R).map((v) => [m, v] as const));
        const [m, v] = entries.length > 0 ? pick(entries) : ["", ""];
        const other = form["live"] === true ? undefined : path.startsWith("colors.") ? ref("colors.night") : path.startsWith("layout.sizes.") ? undefined : ref("layout.sizes.s0");
        const made = pick([value(), value(), { base: value() }, ...(other === undefined || path.startsWith("typography") ? [] : [other]), ...(m === "" ? [] : [{ modes: { [m]: { [v]: value() } } }]), ...(wide ? [{ at: { md: value() } }] : [])]);
        // (drawn apart, so the other themes stay the ones their seeds gave)
        writes.push(nest(path, wide && apart.chance(0.5) ? { base: value(), at: { md: path === "layout.spacing" ? "1rem" : value() } } : made));
      }
      return [b, writes.reduce(merge, {})];
    }).filter(([, v]) => Object.keys(v as R).length > 0));
    if (Object.keys(theme["brands"] as R).length === 0) delete theme["brands"];
  }
  return { theme, modes };
}


/**
 * A random theme with one or two brands that write every form a brand may: a value, a reference, a value for a width, for a mode, for a width in a mode, a ladder's settings. `brands` is apart from the theme, so the child theme of each can be built.
 */
export function randomBrands(seed: number): { theme: R; brands: Record<string, R>; modes: Record<string, (string | boolean)[]> } {
  const { theme: { brands: _, ...theme }, modes } = randomTheme(seed);
  const { chance, pick } = randomOf(seed ^ 0x2545f491);
  const wide = JSON.stringify(theme).includes('"at"') || chance(0.4);
  const brands: Record<string, R> = {};
  for (const [n, name] of (chance(0.35) ? ["acme", "zed"] : ["acme"]).entries()) {
    const writes: R[] = [];
    const size = (): unknown => pick([31 + n, 37 + n, 45 + n]);
    const colour = (): unknown => (chance(0.2) ? ref(`colors.${pick(["night", "paper"])}`) : `oklch(${pick([41, 62, 77]) + n}% ${pick([0.11, 0.11, 0.02])} ${pick([300, 90])})`);
    /** Now and then another token, one written before it, so no two read each other. */
    const reads = (group: string, names: string[], change: () => R, own: () => unknown) => (): unknown => (names.length > 0 && chance(0.2) ? ref(`${group}.${pick(names)}`, ...(chance(0.4) ? [change()] : [])) : own());
    const shift = (): R => pick<R>([{ alpha: 0.5 }, { shift: 10 }, { adjust: { c: 0.8 } }]);
    const colours = ["c0", "c1", "c2"], sizes = ["s0", "s1", "s2"];
    const paths: [string, () => unknown][] = [
      ...sizes.map((s, i): [string, () => unknown] => [`layout.sizes.${s}`, reads("layout.sizes", sizes.slice(0, i), () => ({ multiply: 3 }), size)]),
      ["layout.spacing", reads("layout.sizes", sizes, () => ({ multiply: 3 }), size)],
      ["typography.fontSize", () => pick([23 + n, 27 + n])],
      ["animation.duration", () => pick([130, 170])],
      ...colours.map((c, i): [string, () => unknown] => [`colors.${c}`, reads("colors", colours.slice(0, i), shift, colour)]),
      ["colors.l0", colour],
      ["colors.l1", reads("colors", colours, () => ({ adjust: { c: 0.8 } }), colour)],
      ["effects.shadow.one", () => ({ offsetX: 0, offsetY: 3, blur: 4, color: ref(`colors.${pick([...colours, "l0.300", "l1"])}`, ...(chance(0.6) ? [{ alpha: 0.4 }] : [])) })],
    ];
    for (const [path, value] of paths) {
      if (!chance(0.25)) continue;
      const form = at(theme, path) as R;
      const live = form["live"] === true;
      const widths = (): R => (chance(0.75) ? { at: { [pick(["md", "lg"])]: value() } } : { when: [{ if: { at: pick([{ max: "md" }, { min: "md", max: "lg" }]) }, value: value() }] });
      /** The modes the theme's own form writes, so the pair rule holds; a mode of its own for a token that has none. */
      const written = Object.entries((form["modes"] ?? {}) as R).flatMap(([m, t]) => Object.keys(t as R).map((v): [string, string] => [m, v]));
      const cells = written.length > 0 ? written : live ? [] : Object.entries(modes).map(([m, vs]): [string, string] => [m, String(vs.filter((v) => v !== false).at(-1))]);
      const ladder = path.startsWith("colors.l") && !(isObj(form["ladder"]) && form["ladder"]["curve"] === "linear");
      const nested = (form["modes"] ?? {}) as R;
      /** An entry of a mode, or of the two that the theme's own nests. */
      const inMode = (v: unknown): R => {
        const [m, k] = pick(cells);
        const second = nested[m]?.[k]?.["modes"] as R | undefined;
        if (second === undefined || chance(0.6)) return { modes: { [m]: { [k]: v } } };
        const o = pick(Object.keys(second));
        return { modes: { [m]: { [k]: { modes: { [o]: { [pick(Object.keys(second[o]))]: v } } } } } };
      };
      const ratio = isObj(form["scale"]) && "ratio" in form["scale"];
      const forms: (() => unknown)[] = [value, value, () => ({ base: value() }), ...(ladder ? [() => ({ base: value(), ladder: pick<R>([{ anchor: 300 }, { at: { 100: { l: 95 } } }]) }), () => ({ ladder: { at: { 300: { l: 71 } } } })] : []),
        ...(ratio ? [() => ({ scale: { ratio: 1.5 } }), ...(cells.length === 0 ? [] : [() => inMode({ base: value(), scale: { ratio: 1.5 } })])] : []),
        ...(cells.length === 0 ? [] : [() => inMode(value()), ...(ladder ? [() => inMode({ base: value(), ladder: { anchor: 300 }, ...(wide && widths()) })] : []), () => ({ base: value(), ...inMode(value()) }), ...(wide ? [() => inMode({ base: value(), ...widths() }), () => inMode(widths())] : [])]),
        ...(wide ? [widths, () => ({ base: value(), ...widths() })] : [])];
      writes.push(nest(path, pick(forms)()));
    }
    if (writes.length > 0) brands[name] = writes.reduce(merge, {});
  }
  return { theme, brands: Object.keys(brands).length > 0 ? brands : { acme: { layout: { sizes: { s0: 31 } } } }, modes };
}

/**
 * A random theme and brands of few colours, so a brand often writes the value the theme has, and a contrast pick made from a changed colour often gives the same one: three breakpoints, two modes and their pairs, a token that reads another.
 */
export function randomAlike(seed: number): { theme: R; brands: Record<string, R>; modes: Record<string, (string | boolean)[]> } {
  const { chance, pick } = randomOf(seed ^ 0x51ed270b);
  const value = (): unknown => pick(["#e0e0e0", "#333333", "#eeeeee", "#202020"]);
  const names = ["sm", "md", "lg"];
  const modes: Record<string, string[]> = { density: ["roomy", "compact"], ...(chance(0.5) && { tone: ["calm", "loud"] }) };
  const widths = (): R => {
    if (chance(0.5)) return {};
    const at = Object.fromEntries(names.filter(() => chance(0.5)).map((b) => [b, value()]));
    return chance(0.7) ? (Object.keys(at).length > 0 ? { at } : {}) : { when: [{ if: { at: pick([{ max: "sm" }, { max: "md" }, { max: "lg" }, { min: "sm", max: "md" }, { min: "sm", max: "lg" }, { min: "md", max: "lg" }]) }, value: value() }] };
  };
  /** `p`: how often an entry has a value without a width. An empty entry is left out. */
  const entry = (p: number): R => {
    const e = { ...(chance(p) && { base: value() }), ...widths() };
    return Object.keys(e).length > 0 ? e : { base: value() };
  };
  /** The entries of the modes; where two modes have some, their pair has one too. */
  const cells = (p: number, use: (m: string) => boolean, pair: boolean): R => {
    const [one, two] = [use("density"), use("tone")];
    return { ...(one && { density: { compact: { ...entry(p), ...(pair && two && { modes: { tone: { loud: entry(p) } } }) } } }), ...(two && { tone: { loud: entry(p) } }) };
  };
  const form = (): R => {
    const m = cells(0.8, (n) => n in modes && chance(0.6), true);
    return { base: value(), ...widths(), ...(Object.keys(m).length > 0 && { modes: m }) };
  };
  const [paper, night] = [ref("colors.paper"), ref("colors.night")];
  const [a, b] = [form(), form()];
  const theme: R = { format: 2, modes, breakpoints: { sm: 480, md: 768, lg: 1024 }, colors: { paper: "#ffffff", night: "#111111", a, b, x: ref("colors.a"), on: ref("colors.x", { contrast: [paper, night] }), on2: ref("colors.b", { contrast: [night, paper] }), soft: ref("colors.x", { alpha: 0.5 }) } };
  const over = (t: R): R => {
    const m = cells(0.6, (n) => (t["modes"] as R | undefined)?.[n] !== undefined && chance(0.5), true);
    const o = { ...(chance(0.5) && { base: value() }), ...widths(), ...(Object.keys(m).length > 0 && { modes: m }) };
    return Object.keys(o).length > 0 ? o : { base: value() };
  };
  const brand = (): R => ({ colors: { a: over(a), ...(chance(0.5) && { b: over(b) }), ...(chance(0.3) && { x: chance(0.5) ? value() : ref("colors.b") }) } });
  return { theme, brands: { acme: brand(), ...(chance(0.4) && { zed: brand() }) }, modes };
}

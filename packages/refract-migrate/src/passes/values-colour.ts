// A 0.1 colour token as 0.2's (step 216a, ADR 0009 decision 5, Q1181): tones and steps, harmony, derived and literal variants, extras, mode arrays and `responsive`, each rewrite counted for the report.
import { parseColour, toHex, toOklch } from "../colour.js";
import { clone, isObj } from "../path.js";
import { Acc, childForm, colourValue, isRef, isTuple, modeTable, modifiers, ownPath, whenList } from "./values-shared.js";
import { FIX as UNMIGRATED_FIX, WHAT as UNMIGRATED_WHAT } from "./carry.js";
import type { Dict } from "../types.js";

/** 0.1's named tones, in the order each compounds from the base: `light` then `lighter`, `dark` then `darker` (`lightenBy` / `darkenBy` OKLCH ΔL points each, 10 by default). */
const UP = ["light", "lighter"] as const;
const DOWN = ["dark", "darker"] as const;
export const TONE_NAMES: readonly string[] = [...UP, ...DOWN];
const DEFAULT_BY = 10;

/** 0.1's harmony schemes: each member's name and hue turn (`HARMONY_SCHEMES` of 0.1's `normalize.ts`). */
const SCHEMES: Readonly<Record<string, readonly string[]>> = {
  complement: ["complement"],
  analogous: ["analogous1", "analogous2"],
  "split-complement": ["split1", "split2"],
  triadic: ["triadic1", "triadic2"],
  tetradic: ["tetradic1", "complement", "tetradic2"],
};

/** The hue turn of each member of a scheme (0.1's `HARMONY_SCHEMES`), in the order of `SCHEMES`. */
const TURNS: Readonly<Record<string, readonly number[]>> = { complement: [180], analogous: [-30, 30], "split-complement": [150, 210], triadic: [120, 240], tetradic: [90, 180, 270] };

/** A palette's harmony as member name to hue turn (the names it has in 0.2, which are the 0.1 ones). Empty for a form 0.1 did not accept. */
export function HARMONY_DEGREES(h: unknown): Map<string, number> {
  const out = new Map<string, number>();
  const names = harmonyMembers(h);
  const scheme = typeof h === "string" ? h : isObj(h) ? Object.keys(h)[0] : undefined;
  const turns = scheme === undefined ? undefined : TURNS[scheme];
  if (names !== undefined && turns !== undefined) names.forEach((n, i) => out.set(n, turns[i]!));
  return out;
}

/** The keys of a 0.1 palette that are settings or lists, not extras (an extra is a child token: `text`, `subtle`). */
const KNOWN = ["base", "variants", "steps", "tones", "lightenBy", "darkenBy", "harmony", "modes", "responsive"];

export interface ColourEnv {
  /** `<palette>.<tone>` of every named tone some 0.1 reference reaches. */
  reached: ReadonlySet<string>;
  /** `colors.lightness` when the theme has a valid one. */
  range?: readonly [number, number];
  /** `shadesFollowModes: true` in the build config. */
  follow: boolean;
  /** `--keep-tones`: every named tone is written. */
  keep?: boolean;
}

/** The members a palette's `harmony` makes (their 0.1 names), or undefined for a form 0.1 did not accept. */
export function harmonyMembers(h: unknown): string[] | undefined {
  let scheme: string | undefined;
  let renames: unknown;
  if (typeof h === "string") scheme = h;
  else if (isObj(h) && Object.keys(h).length === 1) {
    scheme = Object.keys(h)[0];
    renames = h[scheme!];
  }
  const members = scheme === undefined ? undefined : SCHEMES[scheme];
  if (members === undefined) return undefined;
  return members.map((m, i) => (Array.isArray(renames) && typeof renames[i] === "string" ? (renames[i] as string) : m));
}

/** What 0.2 names differently: a harmony member is a palette of its own (`colors.brand.complement` is `colors.brand-complement`, Q266), and a variant's extra is a child of the palette (`colors.brand.hover.text` is `colors.brand.hover-text`). */
export function paletteRenames(name: string, o: unknown): [string, string][] {
  const out: [string, string][] = [];
  if (!isObj(o)) return out;
  for (const m of harmonyMembers(o["harmony"]) ?? []) out.push([`colors.${name}.${m}`, `colors.${name}-${m}`]);
  if (isObj(o["variants"]))
    for (const [k, v] of Object.entries(o["variants"])) {
      if (!isObj(v)) continue;
      for (const e of Object.keys(v)) if (!["base", "ref", "modifiers"].includes(e)) out.push([`colors.${name}.${k}.${e}`, `colors.${name}.${k}-${e}`]);
    }
  // a variant that writes no extra of its own reads the palette's (`colors.brand.hover.text` is `colors.brand.text`)
  for (const e of Object.keys(o)) {
    if (KNOWN.includes(e)) continue;
    const vs = isObj(o["variants"]) ? o["variants"] : {};
    for (const k of Object.keys(vs)) {
      const own = vs[k];
      if (isObj(own) && e in own) continue;
      out.push([`colors.${name}.${k}.${e}`, `colors.${name}.${e}`]);
    }
  }
  return out;
}

/** The 0.1 colour renames of a whole theme: old path to new path, for the references a later step rewrites. */
export function renamesOf(old: Dict): Map<string, string> {
  const out = new Map<string, string>();
  const colors = old["colors"];
  if (isObj(colors)) for (const [name, o] of Object.entries(colors)) for (const [from, to] of paletteRenames(name, o)) out.set(from, to);
  return out;
}

const places2 = (v: number): number => Math.round(v * 100) / 100;
/** 0.1's lightness of a label (`labelToL`): with the theme's range it is linear and unclamped, without it `(1000 - label) / 10` held to 5–98 (0 is white and 1000 black). */
function lightnessOf(label: number, range: readonly [number, number] | undefined): number {
  if (label <= 0) return 100;
  if (label >= 1000) return 0;
  if (range !== undefined) return places2(range[0] - (label / 1000) * (range[0] - range[1]));
  return Math.min(98, Math.max(5, (1000 - label) / 10));
}
/** 0.2's `linear` curve: the same line, unclamped. */
const linearOf = (label: number, range: readonly [number, number] | undefined): number => places2((range?.[0] ?? 100) - (label / 1000) * ((range?.[0] ?? 100) - (range?.[1] ?? 0)));

/** An authored variant that sits on a ladder label as a pin of that label (`ladder.at`): a colour, or a lightness / chroma / hue placement of the palette's own seed. */
function pinOf(v: unknown, name: string, acc: Acc, seed: unknown): unknown {
  if (typeof v === "string") return v;
  if (isTuple(v)) {
    acc.count("tuple");
    return toHex(v);
  }
  if (!isObj(v) || !Array.isArray(v["modifiers"]) || v["modifiers"].length !== 1) return undefined;
  if (Object.keys(v).some((k) => k !== "modifiers" && k !== "ref")) return undefined;
  const r = v["ref"];
  if (r !== undefined && r !== `colors.${name}` && r !== "base") return undefined;
  const m = v["modifiers"][0] as unknown;
  if (!isObj(m)) return undefined;
  if (isObj(m["adjust"]) && Object.keys(m["adjust"]).every((k) => k === "l" || k === "c" || k === "h")) {
    const dials = clone(m["adjust"]) as Dict;
    if (dials["l"] !== undefined) return dials;
    // a pin names its lightness: 0.1's `adjust` keeps the seed's, so that is the pin's
    const c = parseColour(seed);
    return c === undefined ? undefined : { l: Math.round(toOklch(c.rgb).L * 100) / 100, ...dials };
  }
  if (typeof m["setL"] === "number") return { l: m["setL"] };
  return undefined;
}

/** What a token's rewrite hands back: the 0.2 value, the 0.1 keys it leaves as they are (each is listed as not built yet), and what it counted. */
export interface Handled {
  value: unknown;
  left: string[];
  acc: Acc;
}

/** A named tone written literally by the palette (a colour, a tuple, or `{ base }` of one): the only kind 0.1 compounds the next tone from. */
const literalVariant = (v: unknown): boolean => typeof v === "string" || isTuple(v) || (isObj(v) && v["ref"] === undefined && v["modifiers"] === undefined && (typeof v["base"] === "string" || isTuple(v["base"])));

/** 0.1's CSS variable of a token: `--<prefix>-colors-brand-light` (the adapter's prefix, then the path with dashes). */
const varOf = (name: string, tone: string): string => `--<prefix>-colors-${name}-${tone}`;

/**
 * The derived named tones, as 0.2 children: `{ ref: "colors.brand", modifiers: [{ shift: n }] }`, written only where a reference reaches them (Q1181) or with `--keep-tones`; the others are listed as
 * dropped, with the CSS variable 0.1 printed for each (Q1206). 0.1 compounds a tone from the one before it only when the palette wrote that one as a literal; any other tone is the base shifted by the sum.
 */
function namedTones(name: string, o: Dict, variants: Dict, env: ColourEnv, acc: Acc, kids: Dict): void {
  const by = (v: unknown): number => (typeof v === "number" ? v : DEFAULT_BY);
  const chains: [readonly string[], number][] = [
    [UP, by(o["lightenBy"])],
    [DOWN, -by(o["darkenBy"])],
  ];
  const dropped: string[] = [];
  for (const [chain, step] of chains) {
    chain.forEach((tone, i) => {
      if (tone in variants) return;
      if (!env.reached.has(`${name}.${tone}`) && env.keep !== true) {
        dropped.push(`${tone}: ${varOf(name, tone)}`);
        return;
      }
      const prev = i === 0 ? undefined : chain[i - 1]!;
      const fromPrev = prev !== undefined && prev in variants && literalVariant(variants[prev]);
      const shift = fromPrev ? step : step * (i + 1);
      kids[tone] = { ref: `colors.${name}${fromPrev ? `.${prev}` : ""}`, modifiers: [{ shift }] };
      acc.count("variant");
    });
  }
  if (dropped.length > 0) acc.dropped.push({ token: `colors.${name}`, names: dropped });
}

/** A 0.1 colour token as 0.2's, or undefined when it needs no rewrite or has a form this does not read (it is then copied as it is). */
export function colourToken(name: string, v: unknown, env: ColourEnv): Handled | undefined {
  // a plain colour: a tuple is a hex string, and a string needs a palette form only for the named tones some reference reaches
  if (typeof v === "string" || isTuple(v)) return palette(name, { base: v }, env);
  if (!isObj(v)) return undefined;
  // an alias, or a colour derived from another token: its functions are rewritten
  if (typeof v["ref"] === "string") {
    if (v["modifiers"] === undefined) return undefined;
    const acc = new Acc();
    const value = colourValue(v, acc);
    return value === undefined ? undefined : { value, left: [], acc };
  }
  return palette(name, v, env);
}

function palette(name: string, o: Dict, env: ColourEnv): Handled | undefined {
  const acc = new Acc();
  const cv = (x: unknown): unknown => colourValue(x, acc, { domain: "colors", name });
  const out: Dict = {};
  const left = new Set<string>();
  const kids: Dict = {};
  let changed = false;
  const baseIn = o["base"];
  let base: unknown;
  if (baseIn !== undefined) {
    base = cv(baseIn);
    if (base === undefined) return undefined;
    if (isTuple(baseIn)) changed = true;
  } else if (!("variants" in o) && !("modes" in o)) return undefined;
  if (o["variants"] !== undefined && !isObj(o["variants"])) return undefined;
  const variants: Dict = isObj(o["variants"]) ? o["variants"] : {};

  // the ladder: numeric `steps` are 0.1's absolute-lightness ladder, which 0.2's `linear` curve reproduces
  const tonesOff = o["tones"] === false;
  // `steps: []` is no steps to 0.1 (it generates the named tones)
  const steps = Array.isArray(o["steps"]) && o["steps"].length === 0 ? undefined : o["steps"];
  if (steps === undefined && o["steps"] !== undefined) changed = true;
  const stepsOk = Array.isArray(steps) && steps.length > 0 && steps.every((n) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 1000);
  if (steps !== undefined && !stepsOk) left.add("steps");
  let ladder: Dict | undefined;
  const pinned = new Set<number>();
  const labels: number[] = [];
  const consumed = new Set<string>();
  if (stepsOk && !tonesOff) {
    const at: Dict = {};
    for (const label of steps as number[]) {
      const authored = variants[String(label)];
      if (authored !== undefined) {
        // an authored variant wins over the generated rung: it is the label's pin
        const pin = pinOf(authored, name, acc, baseIn);
        if (pin === undefined) continue;
        at[String(label)] = pin;
        consumed.add(String(label));
        pinned.add(label);
        labels.push(label);
        continue;
      }
      labels.push(label);
      const l01 = lightnessOf(label, env.range);
      // 0.1 holds a label's lightness to 5-98 without a range: a pin gives that lightness where the line does not
      if (Math.abs(l01 - linearOf(label, env.range)) > 1e-9) at[String(label)] = { l: l01 };
    }
    if (labels.length > 0) {
      ladder = { curve: "linear", labels, ...(env.range !== undefined && { lightness: [...env.range] }), ...(Object.keys(at).length > 0 && { at }) };
      acc.count("ladder");
    }
    changed = true;
  } else if (tonesOff || o["lightenBy"] !== undefined || o["darkenBy"] !== undefined) {
    changed = true;
  }

  // the named tones
  if (steps === undefined && !tonesOff) {
    namedTones(name, o, variants, env, acc, kids);
    changed = true;
  }

  // the harmony stays (0.2 has it); its members are palettes of their own
  let harmony: unknown;
  if (o["harmony"] !== undefined) {
    if (harmonyMembers(o["harmony"]) === undefined) left.add("harmony");
    else {
      harmony = clone(o["harmony"]);
      acc.count("harmony");
      changed = true;
    }
  }

  // variants beside the base
  const extraKids: Dict = {};
  for (const [k, vv] of Object.entries(variants)) {
    if (consumed.has(k)) continue;
    // `null` removes the variant (a child over a parent): it is `null` on the colour's child of that name
    if (vv === null) {
      kids[k] = null;
      changed = true;
      continue;
    }
    const kid = variantChild(name, k, vv, acc);
    if (kid === undefined) return undefined;
    kids[k] = kid.value;
    for (const [e, ev] of Object.entries(kid.extras)) extraKids[`${k}-${e}`] = ev;
    changed = true;
    acc.count("variant");
  }
  Object.assign(kids, extraKids);

  // extras beside the base (`text`, `subtle`): children already
  for (const [k, x] of Object.entries(o)) {
    if (KNOWN.includes(k)) continue;
    const xv = cv(x);
    if (xv === undefined || k in kids) return undefined;
    kids[k] = xv;
  }

  // a mode's values and a breakpoint's values
  const valueOf = (x: unknown): unknown => cv(x);
  const modes = o["modes"] === undefined ? undefined : modeTable(o["modes"], valueOf, "colors", name, acc, () => true);
  if (o["modes"] !== undefined && modes === undefined) left.add("modes");
  const whens = o["responsive"] === undefined ? undefined : whenList(o["responsive"], valueOf, "colors", name, acc);
  if (o["responsive"] !== undefined && whens === undefined) left.add("responsive");
  // an entry for a ladder step is a pin of that step in the mode's cell (`modes.<mode>.<value>.ladder.at.<label>`); one for a tone this does not write as a child keeps its list
  const labelSet = new Set(labels.map(String));
  const folded = new Map<string, Dict>();
  for (const [t, cells] of modes?.targeted ?? []) {
    if (t in kids) continue;
    const plain = labelSet.has(t) && Object.values(cells).every((vals) => isObj(vals) && Object.values(vals).every((x) => typeof x === "string"));
    if (plain) folded.set(t, cells);
    else left.add("modes");
  }
  for (const t of whens?.targeted.keys() ?? []) if (!(t in kids)) left.add("responsive");
  const useModes = modes !== undefined && !left.has("modes");
  const useWhens = whens !== undefined && !left.has("responsive");
  if (useModes || useWhens) changed = true;

  if (base !== undefined) out["base"] = base;
  if (ladder !== undefined) out["ladder"] = ladder;
  if (harmony !== undefined) out["harmony"] = harmony;
  for (const [k, kid] of Object.entries(kids)) out[k] = childForm(kid, useModes ? modes!.targeted.get(k) : undefined, useWhens ? whens!.targeted.get(k) : undefined);
  if (useModes) {
    const table = clone(modes!.table) as Dict;
    for (const [label, cells] of folded)
      for (const [mode, vals] of Object.entries(cells))
        for (const [val, x] of Object.entries(vals as Dict)) {
          const row = (isObj(table[mode]) ? table[mode] : (table[mode] = {})) as Dict;
          const had = row[val];
          const entry: Dict = isObj(had) && typeof had["ref"] !== "string" ? had : had === undefined ? {} : { base: had };
          const lad = (isObj(entry["ladder"]) ? entry["ladder"] : (entry["ladder"] = {})) as Dict;
          (isObj(lad["at"]) ? lad["at"] : (lad["at"] = {}) as Dict)[label] = x;
          row[val] = entry;
        }
    if (Object.keys(table).length > 0) out["modes"] = table;
  }
  if (useWhens && whens!.when.length > 0) out["when"] = whens!.when;
  for (const k of left) out[k] = clone(o[k]);

  if (harmony !== undefined && ladder !== undefined)
    acc.items.push({ kind: "harmony-ladder", path: ["colors", name, "harmony"], what: "0.2 gives each harmony member the ladder of its source; 0.1 generated no steps for a member, so each member prints extra step variables", fix: "leave them (nothing reads them), or tell me if a member must have none: 0.2 has no form that turns a member's ladder off" , entries: [] });

  // the renames
  const renames = paletteRenames(name, o);
  if (renames.length > 0) {
    acc.items.push({ kind: "rename", path: ["colors", name], what: "some of this palette's 0.1 paths have new names in 0.2", fix: "the references in the theme are already rewritten; write the new names where you name them by hand (markup, CSS, code)", entries: renames.map(([a, b]) => `${a} -> ${b}`) });
    changed = true;
  }
  if (!changed) return undefined;
  for (const k of left) acc.items.push({ kind: "unmigrated", path: ["colors", name, k], what: UNMIGRATED_WHAT, fix: UNMIGRATED_FIX });
  // a token that is only its seed is the seed itself (decision 5's shorthand)
  const keys = Object.keys(out);
  return { value: keys.length === 1 && keys[0] === "base" && typeof out["base"] === "string" ? out["base"] : out, left: [...left], acc };
}

/** A 0.1 variant as a 0.2 child: a colour is itself, a derivation (`{ ref?, modifiers }`) is a reference with its functions, and an extra it carries (`text`) becomes `<variant>-<extra>`. */
function variantChild(name: string, k: string, v: unknown, acc: Acc): { value: unknown; extras: Dict } | undefined {
  const own = { domain: "colors", name };
  if (typeof v === "string" || isTuple(v) || isRef(v)) return { value: colourValue(v, acc, own), extras: {} };
  if (!isObj(v)) return undefined;
  const extras: Dict = {};
  for (const [e, x] of Object.entries(v)) {
    if (["base", "ref", "modifiers"].includes(e)) continue;
    const xv = colourValue(x, acc, own);
    if (xv === undefined) return undefined;
    extras[e] = xv;
  }
  if (Array.isArray(v["modifiers"])) {
    const mods = modifiers(v["modifiers"], acc);
    if (mods === undefined) return undefined;
    const src = v["ref"];
    if (src !== undefined && typeof src !== "string") return undefined;
    return { value: { ref: ownPath("colors", name, src), modifiers: mods }, extras };
  }
  if (v["base"] === undefined) return undefined;
  const base = colourValue(v["base"], acc, own);
  return base === undefined ? undefined : { value: base, extras };
}

/** Every `<palette>.<tone>` a 0.1 theme reaches by name: a path (`colors.brand.dark`), a recipe's `brand.dark`, or a bare tone inside the palette itself (`ref`, `target`, `variant`). */
export function reachedTones(old: Dict): Set<string> {
  const out = new Set<string>();
  const re = /^(?:colors\.)?([^.\s]+)\.(light|lighter|dark|darker)$/;
  const walk = (node: unknown, palette: string | undefined): void => {
    if (typeof node === "string") {
      const m = re.exec(node);
      if (m !== null) out.add(`${m[1]!}.${m[2]!}`);
      return;
    }
    if (Array.isArray(node)) {
      for (const x of node) walk(x, palette);
      return;
    }
    if (!isObj(node)) return;
    for (const [k, x] of Object.entries(node)) {
      if (palette !== undefined && (k === "ref" || k === "target" || k === "variant") && typeof x === "string" && TONE_NAMES.includes(x)) out.add(`${palette}.${x}`);
      walk(x, palette);
    }
  };
  const colors = old["colors"];
  for (const [k, x] of Object.entries(old)) if (k !== "colors") walk(x, undefined);
  if (isObj(colors)) for (const [k, x] of Object.entries(colors)) walk(x, isObj(x) ? k : undefined);
  return out;
}

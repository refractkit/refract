// What the adapter's two forms share (DTCG 2025.10 and the form Figma's variables import takes): the output text, the modes, reading a token's value, and a token's `$extensions`.
import type { Core, EntryValue, Expr, ModeInfo, ThemeModel, ValueEntry } from "@refractkit/core/adapter";

export type Combo = Record<string, string | boolean>;
export type Dict = Record<string, unknown>;
export const PROFILE = "com.refractkit.profile";
export const FIGMA = "com.refractkit.figma";
export const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Map);
export const text = (v: unknown, indent = ""): string => {
  const next = `${indent}  `;
  if (v instanceof Map) {
    if (v.size === 0) return "{}";
    return `{\n${[...v].map(([k, x]) => `${next}${JSON.stringify(k)}: ${text(x, next)}`).join(",\n")}\n${indent}}`;
  }
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x !== "object" || x === null)) return `[${v.map((x) => JSON.stringify(x)).join(", ")}]`; // a list of primitives on one line
    if (v.length === 0) return "[]";
    return `[\n${v.map((x) => `${next}${text(x, next)}`).join(",\n")}\n${indent}]`;
  }
  if (isDict(v)) {
    const keys = Object.keys(v).filter((k) => v[k] !== undefined);
    if (keys.length === 0) return "{}";
    return `{\n${keys.map((k) => `${next}${JSON.stringify(k)}: ${text(v[k], next)}`).join(",\n")}\n${indent}}`;
  }
  return JSON.stringify(v);
};
/** The modes the files are made of, in registry order: the theme's own, then the generated `brand` mode of its brand-mode brands (its contexts are the brands). */
export const modesOf = (model: ThemeModel): [string, ModeInfo][] => Object.entries(model.context.modes).sort(([, a], [, b]) => a.order - b.order);
export const valuesOf = (info: ModeInfo): (string | boolean)[] => (info.kind === "values" ? [...info.values] : [false, true]);
export const defaultOf = (info: ModeInfo): string | boolean => (info.kind === "values" ? info.default : false);
/** Every combination of the modes a token varies with (registry order, first mode slowest): the cells the build can fail to know. */
export const combos = (model: ThemeModel, vary: readonly string[]): Combo[] => {
  let out: Combo[] = [{}];
  for (const mode of vary) {
    const info = model.context.modes[mode];
    if (info === undefined) continue;
    out = out.flatMap((c) => valuesOf(info).map((x) => ({ ...c, [mode]: x })));
  }
  return out;
};
/** A struct's value rebuilt from its expression: a literal as it is, a reference as the token's value under the same modes. `undefined` when a field cannot be known (a derivation, a variable). */
export const rebuild = (model: ThemeModel, core: Core, x: Expr, combo: Combo): EntryValue | undefined => {
  if (x.kind === "literal") return x.value as EntryValue;
  if (x.kind === "ref") return core.valueAt(model, x.path, combo);
  if (x.kind !== "struct") return undefined;
  const layers: Record<string, EntryValue>[] = [];
  for (const l of x.layers) {
    const layer: Record<string, EntryValue> = {};
    for (const [k, f] of Object.entries(l)) {
      const v = rebuild(model, core, f, combo);
      if (v === undefined) return undefined;
      layer[k] = v;
    }
    layers.push(layer);
  }
  return { kind: x.valueKind, value: layers } as unknown as EntryValue;
};
/** A transition or a gradient whose value core did not compute (a field that reads a `cubic-bezier()` easing is CSS text to a token adapter): the entry with its value rebuilt from the tokens it reads. */
export const filled = (model: ThemeModel, core: Core, e: ValueEntry, combo: Combo): ValueEntry => {
  if (e.value !== undefined || e.derivation === undefined || (e.kind !== "transition" && e.kind !== "gradient")) return e;
  if (e.derivation.kind === "ref") { // an alias of one: the value of the token it reads
    const target = core.entryAt(model, e.derivation.path, combo);
    const value = target === undefined ? undefined : filled(model, core, target, combo).value;
    return value === undefined ? e : { ...e, value };
  }
  const value = rebuild(model, core, e.derivation, combo);
  return value === undefined ? e : { ...e, value };
};
/** What makes a value-less token unprintable, found on its own (before what it reads): `external`, `var`, or `no $type` (a keyword colour). */
export const unknownReason = (core: Core, e: ValueEntry): string | undefined => {
  if (e.value !== undefined) return undefined;
  let why = "no $type";
  if (e.derivation !== undefined) core.walk(e.derivation, (n) => { if (n.kind === "external" || n.kind === "var") why = n.kind; });
  // a transition or a gradient whose fields read a value the build cannot compute (core gave none, and rebuilding it from what it reads failed)
  if (why === "no $type" && (e.kind === "transition" || e.kind === "gradient") && e.derivation?.kind === "struct") why = "value not computed";
  return why;
};
/** A mode or value name safe in a file name: anything outside `[a-z0-9-]` as `_<hex>`. */
export const fileSafe = (s: string): string => s.replace(/[^a-z0-9-]/g, (c) => `_${c.codePointAt(0)!.toString(16)}`);
export const nestedAt = (root: Map<string, unknown>, segments: readonly string[], leaf: unknown): void => {
  let at = root;
  for (const s of segments.slice(0, -1)) {
    let g = at.get(s);
    if (!(g instanceof Map)) { g = new Map<string, unknown>(); at.set(s, g); }
    at = g as Map<string, unknown>;
  }
  at.set(segments[segments.length - 1]!, leaf);
};
/**
 * The token's `$extensions`: the ones as written, the Figma id under its own key when the token carries one and the theme wrote none, and, with the profile on, the profile key (`source` first, only when it is not the token's own path;
 * then the kind's own fields: a transition's `property`; name and ids as written). `undefined` when there is nothing to write.
 */
export const extensionsOf = (e: ValueEntry, withProfile: boolean, kindFields?: Dict, made?: Dict): Dict | undefined => {
  const written = e.extensions ?? {};
  const mine = isDict(written[PROFILE]) ? written[PROFILE] : {};
  const { source: _source, ...rest } = mine;
  const { [PROFILE]: _profile, ...author } = written;
  const out: Dict = withProfile ? { ...written } : author;
  if (withProfile) {
    const profile: Dict = { ...(e.source !== e.path && { source: e.source }), ...kindFields, ...rest, ...made };
    if (Object.keys(profile).length > 0) out[PROFILE] = profile;
    else delete out[PROFILE];
  }
  const ids = rest["ids"];
  if (isDict(ids) && ids["figma"] !== undefined && out[FIGMA] === undefined) out[FIGMA] = { id: ids["figma"] };
  return Object.keys(out).length === 0 ? undefined : out;
};
/** A colour object with its `alpha` left out when it is 1 (DTCG's default), anywhere in a value. */
export const noAlpha = (v: unknown): unknown => (Array.isArray(v) ? v.map(noAlpha) : isDict(v) ? Object.fromEntries(Object.entries(v).filter(([k, x]) => !(k === "alpha" && x === 1 && "colorSpace" in v)).map(([k, x]) => [k, noAlpha(x)])) : v);

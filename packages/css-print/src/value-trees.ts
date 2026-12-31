// The theme's tokens as value trees, shared by the outputs that hand them to code (SCSS's `$tokens`, `$tokens-static` and `$scopes-static`; styled-components' `vars` and `theme`): which tokens have a variable, the
// islands' added ones too, the literal text of each at the default modes, and what each brand and island changes of it. A language's own spelling (quotes, `null`, `undefined`) stays in its adapter.
import type { Core, ThemeModel, ValueEntry } from "@refractkit/core/adapter";
import { oneLine } from "./emit.js";
import { declarationValue, nameFormOf, resolvedText, seedUnitOf, tokenBlock } from "./tokens.js";
import type { Names } from "./expression.js";

/** A tree by a token path's steps: a leaf, or a tree of its own. */
export type ValueTree<T> = Map<string, ValueTree<T> | T>;

/** Set `path`'s value; a token that is also a parent (`parents`) keeps its value under `base` (core refuses a child written `base`), so every tree has the same shape. */
export function putPath<T>(tree: ValueTree<T>, path: string, value: T, parents: ReadonlySet<string>): void {
  const keys = path.split(".");
  if (parents.has(path)) keys.push("base");
  const last = keys.pop()!;
  let at = tree;
  for (const k of keys) {
    if (!at.has(k)) at.set(k, new Map());
    at = at.get(k) as ValueTree<T>;
  }
  at.set(last, value);
}

/** Core with colours spelled as hex, or `rgb()` with alpha (ADR 0008 decision 3): Sass can't calculate with `oklch()`. The shared value code asks for `oklch`, also inside a shadow or a gradient. */
const valueColours = (core: Core): Core => ({
  ...core,
  spell: (value) => {
    const rgb = core.spell(value, "rgb");
    return rgb.includes("/") ? rgb : core.spell(value, "hex");
  },
});

type Layers = Extract<NonNullable<ValueEntry["derivation"]>, { kind: "struct" }>["layers"];
type Field = Layers[number][string];
type Value = NonNullable<ValueEntry["value"]>;

/** The tokens where an animation is printed: the theme, a brand or an island. */
interface Where {
  entry(path: string): ValueEntry | undefined;
  value(path: string): Value | undefined;
}

/** A time as the resolved values hold it, a number of ms: from what a reference reads (`time`), or a literal written as text (`"0.3s"`). Any other value as it is. */
function inMs(name: string, value: Value): unknown {
  const v = value as { kind: string; value?: unknown; unit?: string };
  if (v.kind === "time") return { kind: "number", value: (v.value as number) * (v.unit === "s" ? 1000 : 1) };
  const written = (name === "duration" || name === "delay") && v.kind === "string" ? /^(-?(?:\d+(?:\.\d+)?|\.\d+))(ms|s)$/.exec(v.value as string) : null;
  return written === null ? value : { kind: "number", value: Number(written[1]) * (written[2] === "s" ? 1000 : 1) };
}

/** The fields of an animation that has no value, each at the defaults: a literal as written, a reference as what it holds there. Undefined when one of them is anything else, or core can't know it. */
function fieldsOf(layers: Layers, at: Where): Layers | undefined {
  let known = true;
  const read = (name: string, f: Field): Field => {
    // the name is all the shorthand takes of the keyframes
    if (name === "keyframes") return f;
    const value = f.kind === "literal" ? (f.value as Value) : f.kind === "ref" ? at.value(f.path) : undefined;
    if (value === undefined) {
      known = false;
      return f;
    }
    return { kind: "literal", value: inMs(name, value) } as Field;
  };
  const out = layers.map((l) => Object.fromEntries(Object.entries(l).map(([name, f]) => [name, read(name, f)])));
  return known ? out : undefined;
}

/**
 * An animation's text at the defaults. Its resolved value holds the keyframes' frames and not their name, so the shared code can't print it alone: the name is read from what the theme wrote (of the token an
 * alias ends at), every other field from the resolved value. Keyframes that read a token leave the animation with no value at all: then every field is read from what was written.
 */
function animationText(e: ValueEntry, n: Names, byPath: ReadonlyMap<string, ValueEntry>, at: Where): string | undefined {
  const lookup = e.value === undefined ? at.entry : (path: string): ValueEntry | undefined => byPath.get(path);
  let written: ValueEntry | undefined = e;
  for (let i = 0; written?.alias !== undefined && written.derivation?.kind !== "struct" && i < 32; i++) written = lookup(written.alias);
  const own = written?.derivation;
  if (own?.kind !== "struct") return undefined;
  const resolved = (e.value as { value: readonly Record<string, unknown>[] } | undefined)?.value;
  const layers =
    resolved === undefined
      ? fieldsOf(own.layers, at)
      : (resolved.map((l, i) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, k === "keyframes" ? own.layers[i]![k]! : { kind: "literal", value: v }]))) as unknown as Layers);
  if (layers === undefined) return undefined;
  return oneLine(declarationValue({ ...e, kind: "animation", print: "resolved", derivation: { kind: "struct", valueKind: "animation", layers }, fields: undefined }, n));
}

/** By value kind (the token's kind where it has no value): the kinds whose static text is not the printer's. */
const OWN_TEXT: Readonly<Record<string, typeof animationText | undefined>> = { animation: animationText };

/** A value's literal text; undefined when core can't know the value (also a colour written as CSS text, which is no colour). */
function staticText(e: ValueEntry, n: Names, byPath: ReadonlyMap<string, ValueEntry>, at: Where): string | undefined {
  if (e.kind === "color" && e.value?.kind === "css") return undefined;
  return (OWN_TEXT[e.value?.kind ?? e.kind] ?? resolvedText)(e, n, byPath, at);
}

export interface TokenValues {
  /** The tokens with a variable, in the theme's order, then those only an island has. */
  entries: readonly ValueEntry[];
  /** The paths of those only an island has: their variable says nothing outside it, and they have no value in `theme`. */
  added: ReadonlySet<string>;
  /** The paths that are a token and a parent of others. */
  parents: ReadonlySet<string>;
  /** Path to the value at the default modes, in the theme's order; a value core can't know is not in it. */
  theme: ReadonlyMap<string, string>;
  /** Each generated brand, then each island: what differs there, `value` undefined where the theme knows a value and the scope doesn't. */
  scopes: readonly { name: string; changes: readonly { entry: ValueEntry; value: string | undefined }[] }[];
  /** The tokens left out: the shared printer can't print them. */
  notPrinted: { entry: ValueEntry; why: string }[];
  /** The values core can't know: each once, with the scope it is unknown in. */
  unknown: { entry: ValueEntry; scope?: string }[];
}

/** `spell` writes a literal as a leaf of the adapter's language. */
export function tokenValues(model: ThemeModel, core: Core, prefix: string, rootSize: number, spell: (text: string, entry: ValueEntry) => string): TokenValues {
  const block = tokenBlock(model, core, prefix, rootSize);
  const colours = valueColours(core);
  const namesOf = (m: ThemeModel): Names => ({ core: colours, prefix, rootSize, seedUnit: (p) => seedUnitOf(m, core, p), nameForm: nameFormOf(core.values(m)) });
  const names = namesOf(model);
  const all = core.values(model);
  const byPath = new Map(all.map((e) => [e.path, e] as const));
  // a token only an island has (a font family it adds) is declared in the island's file: it has a variable too, which says nothing outside the island
  const islands = (model.scopes ?? []).flatMap((s) => (s.model === undefined ? [] : [{ name: s.name, model: s.model, own: core.values(s.model).filter((e) => e.kind !== "keyframes") }]));
  const added = new Map(islands.flatMap((s) => s.own.filter((e) => !byPath.has(e.path)).map((e) => [e.path, e] as const)));
  const entries = [...all.filter((e) => block.decls.has(e.path)), ...added.values()];
  const parents = new Set(entries.flatMap((e) => e.path.split(".").slice(1).map((_, i) => e.path.split(".").slice(0, i + 1).join("."))));

  const where = (m: ThemeModel, combo?: Readonly<Record<string, string>>): Where => ({ entry: (path) => core.entryAt(m, path, combo), value: (path) => core.valueAt(m, path, combo) });
  const leaf = (e: ValueEntry | undefined, n: Names, of: ReadonlyMap<string, ValueEntry>, at: Where): string | undefined => {
    const text = e === undefined ? undefined : staticText(e, n, of, at);
    return text === undefined ? undefined : spell(text, e!);
  };
  const theme = new Map<string, string>();
  const unknown: TokenValues["unknown"] = [];
  for (const e of entries) {
    if (added.has(e.path)) continue;
    const value = leaf(e, names, byPath, where(model));
    if (value === undefined) unknown.push({ entry: e });
    else theme.set(e.path, value);
  }

  const scopes: TokenValues["scopes"][number][] = [];
  const scope = (name: string, list: readonly (ValueEntry | undefined)[], n: Names, of: ReadonlyMap<string, ValueEntry>, at: Where): void => {
    const changes: { entry: ValueEntry; value: string | undefined }[] = [];
    for (const e of list) {
      if (e === undefined) continue;
      const value = leaf(e, n, of, at);
      if (value === undefined) {
        // unknown in the theme too: said once. Else a key with no value, since a missing one means the theme's
        if (theme.has(e.path) || added.has(e.path)) {
          unknown.push({ entry: e, scope: name });
          changes.push({ entry: e, value });
        }
      } else if (value !== theme.get(e.path)) changes.push({ entry: e, value });
    }
    scopes.push({ name, changes });
  };
  // the brand-mode brands are values of the generated mode, the default being the theme itself
  for (const [mode, info] of Object.entries(model.context.modes))
    if (info.generated === true && info.kind === "values")
      for (const value of info.values) if (value !== info.default) scope(value, entries.filter((e) => !added.has(e.path)).map((e) => core.entryAt(model, e.path, { [mode]: value })), names, byPath, where(model, { [mode]: value }));
  for (const s of islands) scope(s.name, s.own, namesOf(s.model), new Map(core.values(s.model).map((e) => [e.path, e] as const)), where(s.model));

  return { entries, added: new Set(added.keys()), parents, theme, scopes, notPrinted: block.notYet, unknown };
}

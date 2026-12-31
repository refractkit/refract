// `scss/_tokens.scss` (ADR 0010 decision 4): a variable per token, `$tokens` (the same as a map by the raw theme's path), `$tokens-static` (the values at the defaults, for Sass maths) and
// `$scopes-static` (scope -> the values that differ there). The variables are the tokens the shared printer declares a custom property for; the static values come from its value code.
import type { Core, ThemeModel, ValueEntry } from "@refractkit/core/adapter";
import { declarationValue, nameFormOf, oneLine, resolvedText, seedUnitOf, tokenBlock } from "@refractkit/css-print";
import type { Names } from "@refractkit/css-print";

/** A map's entries: a value's Sass text, or a map of its own. */
type Tree = Map<string, Tree | string>;

/** Set `path`'s value; a token that is also a parent (`parents`) keeps its value under `base` (core refuses a child written `base`), so every map has the same shape. */
function put(tree: Tree, path: string, value: string, parents: ReadonlySet<string>): void {
  const keys = path.split(".");
  if (parents.has(path)) keys.push("base");
  const last = keys.pop()!;
  let at = tree;
  for (const k of keys) {
    if (!at.has(k)) at.set(k, new Map());
    at = at.get(k) as Tree;
  }
  at.set(last, value);
}

/** A quoted Sass string: the quote, the backslash and `#{` escaped. */
const quoted = (s: string): string => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/#\{/g, "\\#{").replace(/\r\n|[\n\r\f]/g, "\\a ")}"`;

const map = (tree: Tree, depth: number): string => {
  if (tree.size === 0) return "()";
  const pad = "  ".repeat(depth);
  return `(\n${[...tree].map(([k, v]) => `${pad}  ${quoted(k)}: ${typeof v === "string" ? v : map(v, depth + 1)}`).join(",\n")}\n${pad})`;
};

/** A plain number or length: Sass calculates with all its decimals, and prints ten. */
const NUMBER = /^-?(\d+(\.\d+)?|\.\d+)([a-zA-Z]+|%)?$/;

/** Core with colours spelled for Sass, which can't calculate with `oklch()`: hex, or `rgb()` with alpha (ADR 0008 decision 3). The shared value code asks for `oklch`, also inside a shadow or a gradient. */
const sassColours = (core: Core): Core => ({
  ...core,
  spell: (value) => {
    const rgb = core.spell(value, "rgb");
    return rgb.includes("/") ? rgb : core.spell(value, "hex");
  },
});

type Layers = Extract<NonNullable<ValueEntry["derivation"]>, { kind: "struct" }>["layers"];

/**
 * An animation's text at the defaults. Its resolved value holds the keyframes' frames and not their name, so the shared code can't print it alone: the name is read from what the theme wrote (of the token an
 * alias ends at), every other field from the resolved value.
 */
function animationText(e: ValueEntry, n: Names, byPath: ReadonlyMap<string, ValueEntry>): string | undefined {
  let written: ValueEntry | undefined = e;
  for (let i = 0; written?.alias !== undefined && written.derivation?.kind !== "struct" && i < 32; i++) written = byPath.get(written.alias);
  const own = written?.derivation;
  if (own?.kind !== "struct") return undefined;
  const resolved = (e.value as { value: readonly Record<string, unknown>[] }).value;
  const layers = resolved.map((l, i) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, k === "keyframes" ? own.layers[i]![k]! : { kind: "literal", value: v }]))) as unknown as Layers;
  return oneLine(declarationValue({ ...e, print: "resolved", derivation: { ...own, layers }, fields: undefined }, n));
}

/**
 * A value as a map value: a colour and a plain number are written bare, so Sass can calculate with them; anything else is an interpolated string, which Sass neither evaluates nor splits and prints as written.
 * Undefined when core can't know the value (also a colour written as CSS text, which is no colour to Sass).
 */
function staticText(e: ValueEntry | undefined, n: Names, byPath: ReadonlyMap<string, ValueEntry>): string | undefined {
  if (e === undefined || (e.kind === "color" && e.value?.kind === "css")) return undefined;
  const text = e.value?.kind === "animation" ? animationText(e, n, byPath) : resolvedText(e, n);
  if (text === undefined) return undefined;
  return e.value!.kind === "color" || NUMBER.test(text) ? text : `#{${quoted(text)}}`;
}

/** The header's example: how the theme's first nested token is read from the map. */
function example(entries: readonly ValueEntry[], parents: ReadonlySet<string>): string {
  const e = entries.find((x) => x.path.split(".").length > 2) ?? entries[0];
  const keys = e === undefined ? ["colors"] : [...e.path.split("."), ...(parents.has(e.path) ? ["base"] : [])];
  return `map.get($tokens, ${keys.map(quoted).join(", ")})`;
}

export interface TokensFile {
  text: string;
  /** The tokens left out of the file: core can't print them. */
  notPrinted: { entry: ValueEntry; why: string }[];
  /** The tokens left out of the static maps because core can't know their value: each once, with the scope it is unknown in. */
  unknown: { entry: ValueEntry; scope?: string }[];
}

export function tokensFile(model: ThemeModel, core: Core, prefix: string, rootSize: number): TokensFile {
  const block = tokenBlock(model, core, prefix, rootSize);
  const sass = sassColours(core);
  const namesOf = (m: ThemeModel): Names => ({ core: sass, prefix, rootSize, seedUnit: (p) => seedUnitOf(m, core, p), nameForm: nameFormOf(core.values(m)) });
  const names = namesOf(model);
  const all = core.values(model);
  const byPath = new Map(all.map((e) => [e.path, e] as const));
  // a token only an island has (a font family it adds) is declared in the island's file: it has a variable too, which says nothing outside the island
  const islands = (model.scopes ?? []).flatMap((s) => (s.model === undefined ? [] : [{ name: s.name, model: s.model, own: core.values(s.model).filter((e) => e.kind !== "keyframes") }]));
  const added = new Map(islands.flatMap((s) => s.own.filter((e) => !byPath.has(e.path)).map((e) => [e.path, e] as const)));
  const entries = [...all.filter((e) => block.decls.has(e.path)), ...added.values()];
  const parents = new Set(entries.flatMap((e) => e.path.split(".").slice(1).map((_, i) => e.path.split(".").slice(0, i + 1).join("."))));

  const variables: string[] = [];
  const tokens: Tree = new Map();
  const statics: Tree = new Map();
  const theme = new Map<string, string>(); // path -> its static value
  const unknown: TokensFile["unknown"] = [];
  for (const e of entries) {
    // the custom property's name without a prefix, past its `--`
    const name = core.variableName(e.path, { prefix: "" }).slice(2);
    const ref = `var(${core.variableName(e.path, { prefix })})`;
    variables.push(`$${name}: ${ref};`);
    put(tokens, e.path, ref, parents);
    if (added.has(e.path)) continue;
    const value = staticText(e, names, byPath);
    if (value === undefined) unknown.push({ entry: e });
    else {
      theme.set(e.path, value);
      put(statics, e.path, value, parents);
    }
  }

  const scopes: Tree = new Map();
  const scope = (name: string, list: readonly (ValueEntry | undefined)[], n: Names, of: ReadonlyMap<string, ValueEntry>): void => {
    const tree: Tree = new Map();
    for (const e of list) {
      if (e === undefined) continue;
      const value = staticText(e, n, of);
      if (value === undefined) {
        // unknown in the theme too: said once. Else a key with no value, since a missing one means the theme's
        if (theme.has(e.path) || added.has(e.path)) {
          unknown.push({ entry: e, scope: name });
          put(tree, e.path, "null", parents);
        }
      } else if (value !== theme.get(e.path)) put(tree, e.path, value, parents);
    }
    scopes.set(name, tree);
  };
  // the brand-mode brands are values of the generated mode, the default being the theme itself
  for (const [mode, info] of Object.entries(model.context.modes))
    if (info.generated === true && info.kind === "values")
      for (const value of info.values) if (value !== info.default) scope(value, entries.filter((e) => !added.has(e.path)).map((e) => core.entryAt(model, e.path, { [mode]: value })), names, byPath);
  for (const s of islands) scope(s.name, s.own, namesOf(s.model), new Map(core.values(s.model).map((e) => [e.path, e] as const)));

  const text = [
    "// The theme's tokens.",
    "// - A variable per token, always `var(--…)`: it follows modes, scopes and `retheme`. Use these first.",
    "// - $tokens: the same by the theme's own paths, to loop over.",
    "// - $tokens-static: the literal values at the default modes, for Sass's colour and number functions. They follow nothing. A token whose value the build can't know is left out.",
    "// - $scopes-static: what each island and brand changes of them; `null` is a value the build can't know.",
    "// Map keys are quoted strings, one for each step of the path; a token that is also a group has its own value under \"base\":",
    `//   ${example(entries, parents)}`,
    "",
    ...variables,
    "",
    `$tokens: ${map(tokens, 0)};`,
    "",
    `$tokens-static: ${map(statics, 0)};`,
    "",
    `$scopes-static: ${map(scopes, 0)};`,
    "",
  ].join("\n");
  return { text, notPrinted: block.notYet, unknown };
}

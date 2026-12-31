// `scss/_tokens.scss` (ADR 0010 decision 4): a variable per token, `$tokens` (the same as a map by the raw theme's path), `$tokens-static` (the values at the defaults, for Sass maths) and
// `$scopes-static` (scope -> the values that differ there). The variables are the tokens the shared printer declares a custom property for; the static values come from its value code.
import type { Core, ThemeModel, ValueEntry } from "@refractkit/core/adapter";
import { putPath, tokenValues } from "@refractkit/css-print";
import type { ValueTree } from "@refractkit/css-print";
import { quoted, sassValue } from "./sass.js";

/** A map's entries: a value's Sass text, or a map of its own. */
type Tree = ValueTree<string>;

/** A plain number or length: Sass calculates with all its decimals, and prints ten. */
const NUMBER = /^-?(\d+(\.\d+)?|\.\d+)([a-zA-Z]+|%)?$/;

/** A value as a map value: a colour and a plain number are written bare, so Sass can calculate with them; anything else is an interpolated string, which Sass neither evaluates nor splits and prints as written. */
const sassText = (text: string, e: ValueEntry): string => (e.value!.kind === "color" || NUMBER.test(text) ? text : `#{${quoted(text)}}`);

/** The header's example: how the theme's first nested token is read from the map. */
function example(entries: readonly ValueEntry[], parents: ReadonlySet<string>): string {
  const e = entries.find((x) => x.path.split(".").length > 2) ?? entries[0];
  const keys = e === undefined ? "colors.brand".split(".") : [...e.path.split("."), ...(parents.has(e.path) ? ["base"] : [])];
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
  const { entries, added, parents, theme, scopes: changed, notPrinted, unknown } = tokenValues(model, core, prefix, rootSize, sassText);

  const variables: string[] = [];
  const tokens: Tree = new Map();
  const statics: Tree = new Map();
  for (const e of entries) {
    // the custom property's name without a prefix, past its `--`
    const name = core.variableName(e.path, { prefix: "" }).slice(2);
    const ref = `var(${core.variableName(e.path, { prefix })})`;
    variables.push(`$${name}: ${ref};`);
    putPath(tokens, e.path, ref, parents);
    const value = added.has(e.path) ? undefined : theme.get(e.path);
    if (value !== undefined) putPath(statics, e.path, value, parents);
  }

  const scopes: Tree = new Map();
  for (const { name, changes } of changed) {
    const tree: Tree = new Map();
    for (const { entry, value } of changes) putPath(tree, entry.path, value ?? "null", parents);
    scopes.set(name, tree);
  }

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
    `$tokens: ${sassValue(tokens)};`,
    "",
    `$tokens-static: ${sassValue(statics)};`,
    "",
    `$scopes-static: ${sassValue(scopes)};`,
    "",
  ].join("\n");
  return { text, notPrinted, unknown };
}

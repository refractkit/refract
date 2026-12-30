// The parts of the derivation data that `derivations.js` holds once: a token's texts (`textOf`), the names of the variables (`names`), and a colour's value only where its token's text does not say it (`printedData`).
import type { DerivationResolved } from "@refractkit/core/adapter";

type Json = Record<string, unknown>;
type Entries = Record<string, Json>;
type Combo = Readonly<Record<string, string | boolean>>;
/** A declaration of the sheet: the root's, or one in the block of a mode's value (`""`: the text where no mode has a value). */
export interface Decl { value: string; mode?: string; modeValue?: string | boolean }
interface ModeInfo { values: (string | boolean)[]; default: string | boolean; toggles: [string | boolean, string][] }
export type Modes = Readonly<Record<string, ModeInfo>>;
/** One text for every combination, or one level for each mode the token depends on: by value, `""` for the default and for a value that is not named. */
export type Text = string | { [value: string]: Text };
interface Cell { modes?: Combo; value?: string; own?: Way }
type Resolved = Record<string, Json & { cells: Cell[] }>;
interface Part extends Json { tokens?: Entries; resolved?: Resolved }

/** A step no function can compute again: a ladder step pinned to a plain colour, or a chain with an argument the data cannot hold. Its printed value is data; any other derived value follows from the seeds. */
export type Way = DerivationResolved | NonNullable<DerivationResolved["cells"][number]["own"]>;
export const isFixed = (r: Way): boolean => ("pin" in r && typeof r.pin === "string") || ("steps" in r ? r.steps : "args" in r ? [r] : []).some((s) => s.args.includes(null));

/** The leg of a toggle expression that a toggle's name opens; the text itself where it has none. */
function legOf(text: string, name: string | undefined): string {
  const at = name === undefined ? -1 : text.indexOf(`var(${name}, `);
  if (at < 0) return text;
  const from = at + name!.length + 6;
  let depth = 1, i = from;
  for (; i < text.length && depth > 0; i++) depth += text[i] === "(" ? 1 : text[i] === ")" ? -1 : 0;
  return text.slice(from, i - 1);
}
/** A token's text in one combination of the modes it depends on (`""`: no value of a mode): the declaration of the first mode that has one, with the other modes' toggles resolved. */
function declaredAt(dep: readonly string[], decls: readonly Decl[], modes: Modes, at: Combo): string {
  const declOf = (m: string): Decl | undefined => decls.find((d) => d.mode === m && d.modeValue === at[m]);
  const first = dep.find((m) => declOf(m) !== undefined);
  const d = first === undefined ? decls.find((x) => x.mode === undefined)! : declOf(first)!;
  return dep.reduce((text, m) => (m === first ? text : legOf(text, modes[m]!.toggles.find((x) => x[0] === at[m])?.[1])), d.value);
}
/** A token's declarations as its `Text`. A declaration for `""` is the text where no mode has a value, another than the default's: there `""` is that text, and every value is named. */
export function textOf(dep: readonly string[], decls: readonly Decl[], modes: Modes): Text {
  const base = decls.find((d) => d.modeValue === "");
  const level = ([m, ...rest]: readonly string[], at: Combo): Text => {
    if (m === undefined) return declaredAt(dep, decls, modes, at);
    const { values, default: first } = modes[m]!;
    const usual = level(rest, { ...at, [m]: first });
    const others = values.filter((v) => v !== first).map((v) => [String(v), level(rest, { ...at, [m]: v })] as const);
    if (m === base?.mode) return Object.fromEntries([["", base.value], [String(first), usual], ...others]);
    const named = others.filter(([, t]) => JSON.stringify(t) !== JSON.stringify(usual));
    return named.length === 0 && typeof usual === "string" ? usual : Object.fromEntries([["", usual], ...named]);
  };
  return level(dep, {});
}
/** The text in one combination, as `retheme` reads it (its `textAt`; a test holds the two together). */
export const textIn = (dep: readonly string[], text: Text, at: Combo): Text => dep.reduce((t, m) => (typeof t === "string" ? t : (t[String(at[m])] ?? t[""]!)), text);

/** The cell a colour is read from in one combination: the first whose modes all fit, else the one of the modes' defaults (`usual`); `retheme`'s `cellFor`, held together by the same test. */
export const cellIn = <C extends Cell>(cells: readonly C[], at: Combo, usual: Combo): C | undefined => {
  const first = (x: Combo): C | undefined => cells.find((c) => Object.entries(c.modes ?? {}).every(([m, v]) => x[m] === v));
  return first(at) ?? first(usual);
};

/** The cells of a colour whose value the data must say: no function computes it again, or its token's text is another in a combination the cell is read in. */
function toldCells(r: Json & { cells: Cell[] }, token: Json | undefined, modes: Modes): Cell[] {
  const { cells } = r;
  if (token === undefined) return cells;
  const dep = token["dep"] as string[];
  const by = [...new Set([...dep, ...cells.flatMap((c) => Object.keys(c.modes ?? {}))])];
  const each = (valueOf: (m: string) => string | boolean): Combo => Object.fromEntries(by.map((m) => [m, valueOf(m)]));
  const usual = each((m) => modes[m]!.default);
  // every combination, and the one where no mode has a value
  const combos = [...by.reduce<Combo[]>((list, m) => list.flatMap((c) => modes[m]!.values.map((v) => ({ ...c, [m]: v }))), [{}]), each(() => "")];
  const differs = combos.map((at) => [cellIn(cells, at, usual), textIn(dep, token["text"] as Text, at)] as const).filter(([c, text]) => c !== undefined && c.value !== text);
  return [...cells.filter((c) => isFixed(c.own ?? (r as unknown as Way))), ...differs.map(([c]) => c!)];
}

/**
 * How a variable begins, by how its token's path does (`typography.fontSize`: `--df-text`), the longer paths first: the first one that fits is the one read. A part the variable spells another way (`brandBlue`) has an entry of
 * its own, so every variable is given.
 */
function namesOf(tokens: Entries): Record<string, string> {
  const found = new Map<string, string>();
  const rest = (path: string, start: string): string => path.slice(start.length).replace(/\./g, "-");
  for (const [path, t] of Object.entries(tokens)) {
    const variable = t["variable"] as string;
    const parts = path.split(".");
    for (const start of parts.map((_, i) => parts.slice(0, i + 1).join("."))) {
      const end = rest(path, start);
      const begin = variable.slice(0, variable.length - end.length);
      if (begin + end !== variable || (found.get(start) ?? begin) !== begin) continue;
      found.set(start, begin);
      break;
    }
  }
  return Object.fromEntries([...found].sort((a, b) => b[0].length - a[0].length));
}
/** The module's line that gives each token the `variable` its path says. */
export const NAMES_SOURCE = String.raw`for(const s in data.names)for(const p in data.tokens)(p+".").startsWith(s+".")&&(data.tokens[p].variable??=data.names[s]+p.slice(s.length).replace(/\./g,"-"));`;


/** The data as the module prints it, from the data of every width in full: `variable` (read here for `names`) and `value` on every cell (read here against the texts) are the two things the full data has and this has not. */
export function printedData({ widths, ...data }: Json): Json {
  const modes = data["modes"] as Modes;
  const base = data as Part & { tokens: Entries };
  const overs = (widths ?? []) as [string, Part][];
  // what holds at the base or from a width on: an entry a width does not change is read with the texts there too
  const views = [base, ...overs.map(([, over]) => ({ tokens: { ...base.tokens, ...over.tokens }, resolved: { ...base.resolved, ...over.resolved } }))];
  const told = new Set(views.flatMap((v) => Object.entries(v.resolved ?? {}).flatMap(([p, r]) => toldCells(r, v.tokens[p], modes))));
  const cellsOf = ({ resolved, ...x }: Part): Json => ({
    ...x,
    ...(resolved !== undefined && { resolved: Object.fromEntries(Object.entries(resolved).map(([p, r]) => [p, { ...r, cells: r.cells.map((c) => (told.has(c) ? c : (({ value: _value, ...rest }) => rest)(c))) }])) }),
  });
  const tokens = Object.fromEntries(Object.entries(base.tokens).map(([p, { variable: _variable, ...t }]) => [p, t]));
  const { resolved, ...rest } = cellsOf(base);
  return {
    ...Object.fromEntries(Object.entries(rest).flatMap(([k, v]) => (k === "tokens" ? [["names", namesOf(base.tokens)], [k, tokens], ["resolved", resolved]] : [[k, v]]))),
    ...(widths !== undefined && { widths: overs.map(([media, over]) => [media, cellsOf(over)]) }),
  };
}

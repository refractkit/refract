// The derivation data as `derivations.js` prints it: the full data (`derivationData`) without what `retheme` never reads, or can read from another entry. Each text of a token is there once (`text`), a variable follows from its token's path (`names`),
// and a colour's value is its token's text. Left out: a mode's block that repeats a value, the names a text reads, an island's values, the chain a colour comes through, and of a ladder what its steps say.
import type { DerivationResolved } from "@refractkit/core/adapter";

type Json = Record<string, unknown>;
type Entries = Record<string, Json>;
type Combo = Readonly<Record<string, string | boolean>>;
interface Decl { text?: string; value?: string; mode?: string; modeValue?: string | boolean; bind?: true; scope?: string }
interface ModeInfo { values: (string | boolean)[]; default: string | boolean; toggles: [string | boolean, string][] }
type Modes = Readonly<Record<string, ModeInfo>>;
/** One text for every combination, or one level for each mode the token depends on: by value, `""` for the default and for a value that is not named. */
type Text = string | { [value: string]: Text };
interface Cell { scope?: string; modes?: Combo; value?: string; own?: Way }
interface Part extends Json { tokens?: Entries; resolved?: Record<string, (Json & { cells: Cell[] }) | null>; brands?: Record<string, Part> }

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
  return dep.reduce((text, m) => (m === first ? text : legOf(text, modes[m]!.toggles.find((x) => x[0] === at[m])?.[1])), (d.text ?? d.value)!);
}
/** A token's declarations as its `Text`. A declaration for `""` is the text where no mode has a value, another than the default's: there `""` is that text, and every value is named. */
function textOf(dep: readonly string[], all: readonly Decl[], modes: Modes): Text {
  const decls = all.filter((d) => d.scope === undefined && d.bind !== true);
  const base = decls.find((d) => d.modeValue === "");
  const level = ([m, ...rest]: readonly string[], at: Combo): Text => {
    if (m === undefined) return declaredAt(dep, decls, modes, at);
    const { values, default: first } = modes[m]!;
    const usual = level(rest, { ...at, [m]: first });
    const others = values.filter((v) => v !== first).map((v) => [String(v), level(rest, { ...at, [m]: v })] as const);
    if (m === base?.mode) return Object.fromEntries([["", (base.text ?? base.value)!], [String(first), usual], ...others]);
    const named = others.filter(([, t]) => JSON.stringify(t) !== JSON.stringify(usual));
    return named.length === 0 && typeof usual === "string" ? usual : Object.fromEntries([["", usual], ...named]);
  };
  return level(dep, {});
}
/** The text in one combination, as `retheme` reads it. */
const readAt = (dep: readonly string[], text: Text, at: Combo): Text => dep.reduce((t, m) => (typeof t === "string" ? t : (t[String(at[m])] ?? t[""]!)), text);

/** The cells of a colour whose value the data must say: no function computes it again, or its token's text is another in a combination the cell is read in. */
function toldCells(r: Json & { cells: Cell[] }, token: Json | undefined, modes: Modes): Cell[] {
  const cells = r.cells.filter((c) => c.scope === undefined);
  if (token === undefined) return cells;
  const dep = token["dep"] as string[];
  const by = [...new Set([...dep, ...cells.flatMap((c) => Object.keys(c.modes ?? {}))])];
  const each = (valueOf: (m: string) => string | boolean): Combo => Object.fromEntries(by.map((m) => [m, valueOf(m)]));
  const usual = each((m) => modes[m]!.default);
  const cellAt = (at: Combo): Cell | undefined => cells.find((c) => Object.entries(c.modes ?? {}).every(([m, v]) => at[m] === v));
  // every combination, and the one where no mode has a value
  const combos = [...by.reduce<Combo[]>((list, m) => list.flatMap((c) => modes[m]!.values.map((v) => ({ ...c, [m]: v }))), [{}]), each(() => "")];
  const differs = combos.map((at) => [cellAt(at) ?? cellAt(usual), readAt(dep, token["text"] as Text, at)] as const).filter(([c, text]) => c !== undefined && c.value !== text);
  return [...cells.filter((c) => isFixed(c.own ?? (r as unknown as Way))), ...differs.map(([c]) => c!)];
}

/**
 * How a variable begins, by how its token's path does (`typography.fontSize`: `--df-text`), the longer paths first: the first one that fits is the one read. `apart`: the tokens whose variable it does not give (a name the
 * variable spells another way), which keep their own.
 */
function namesOf(tokens: Entries): { names: Record<string, string>; apart: ReadonlySet<string> } {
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
  const names = [...found].sort((a, b) => b[0].length - a[0].length);
  const given = (path: string): string | undefined => names.filter(([start]) => `${path}.`.startsWith(`${start}.`)).map(([start, begin]) => begin + rest(path, start))[0];
  return { names: Object.fromEntries(names), apart: new Set(Object.keys(tokens).filter((p) => given(p) !== tokens[p]!["variable"])) };
}
/** The module's line that gives each token without a `variable` the one its path says. */
export const NAMES_SOURCE = String.raw`for(const s in data.names)for(const p in data.tokens)(p+".").startsWith(s+".")&&(data.tokens[p].variable??=data.names[s]+p.slice(s.length).replace(/\./g,"-"));`;

export function printedData({ widths, ...data }: Json): Json {
  const modes = data["modes"] as Modes;
  const base = data as Part;
  const parts: Part[] = [base, ...((widths ?? []) as [string, Part][]).map(([, over]) => over)];
  const textsOf = (tokens: Entries = {}, under: Entries = {}): Entries =>
    Object.fromEntries(Object.entries(tokens).map(([p, { decls, seed, ...t }]) => [p, { ...t, ...(seed !== undefined && { seed: true }), text: textOf((t["dep"] ?? under[p]!["dep"]) as string[], decls as Decl[], modes) }]));
  const cellsOf = (resolved: Part["resolved"], told: (c: Cell) => boolean): Json =>
    Object.fromEntries(
      Object.entries(resolved ?? {}).map(([p, r]) => [
        p,
        r && { ...r, cells: r.cells.filter((c) => c.scope === undefined).map((c) => ({ ...(c.modes !== undefined && { modes: c.modes }), ...(c.value !== undefined && told(c) && { value: c.value }), ...(c.own !== undefined && { own: c.own }) })) },
      ]),
    );
  const texts = parts.map((x) => textsOf(x.tokens));
  // what holds at the base or from a width on: an entry a width does not change is read with the texts there too
  const views = parts.map((x, i) => ({ tokens: { ...texts[0], ...texts[i] }, resolved: { ...base.resolved, ...x.resolved } }));
  const told = new Set(views.flatMap((v) => Object.entries(v.resolved).flatMap(([p, r]) => (r === null ? [] : toldCells(r, v.tokens[p], modes)))));
  const { names, apart } = namesOf(texts[0]!);
  const printed = parts.map((x, i): Json => ({
    ...x,
    ...(x.tokens !== undefined && { tokens: i > 0 ? texts[i] : Object.fromEntries(Object.entries(texts[0]!).map(([p, { variable, ...t }]) => [p, { ...(apart.has(p) && { variable }), ...t }])) }),
    ...(x.resolved !== undefined && { resolved: cellsOf(x.resolved, (c) => told.has(c)) }),
    ...(x.brands !== undefined && {
      // a brand's data holds a value only where no function computes it
      brands: Object.fromEntries(Object.entries(x.brands).map(([name, b]) => [name, { ...b, ...(b.tokens !== undefined && { tokens: textsOf(b.tokens, views[i]!.tokens) }), ...(b.resolved !== undefined && { resolved: cellsOf(b.resolved, () => true) }) }])),
    }),
  }));
  return {
    ...Object.fromEntries(Object.entries(printed[0]!).flatMap(([k, v]) => (k === "tokens" ? [["names", names], [k, v]] : [[k, v]]))),
    ladders: Object.fromEntries(Object.entries(data["ladders"] as Entries).map(([p, { labels: _labels, at: _at, ...l }]) => [p, l])),
    ...(widths !== undefined && { widths: (widths as [string, Part][]).map(([media], i) => [media, printed[i + 1]]) }),
  };
}

// list: `refract check --list` (step 193c; ADR 0011 decision 8 "`--list`: tokens with values per mode, the seeds, the registry modes with their values and the mapped colours", decision 10's
// "mapped colours" bullet, Q267: it replaces a separate `refract tokens`; decision 1: it reads the model of the in-memory build and the manifest the build would write, never an adapter's output).
//
// Decided here:
//  - `--list` prints every section; `--list=tokens,mapped` (a comma list) picks them. Sections, in this order, per theme (each header is prefixed `<theme>:` when the run builds several themes):
//      `modes`   each registry mode, its values with the default first and `(default)` after it, `flips` when users may flip it; the generated `brand` mode of a theme with brand-mode brands
//                is listed too, marked `(brands)`;
//      `seeds`   the generator inputs only (Q1080): a ladder's seed, a scale's base and ratio. Hand steps beside a scale and plain literal tokens are not seeds. A seed written as a theme pair
//                prints both values (`colors.a  #111111 / #eeeeee`), other modes as `[mode=value]` lines; a live seed is marked `live`;
//      `tokens`  every token path in model order, one self-contained line each (Q1081): `colors.fill  #2563eb  --st-color-fill`, then a line for every mode combination whose value differs
//                from the default's, naming every mode the token varies by: `colors.fill[theme=dark]  #60a5fa`, `[tone=default,theme=dark]`. A value that depends on a width or a container
//                (`when: [{ if: { at: "md" } }]`) is its own line: `layout.gutters[at=md]  24px`. The CSS variable name follows the default line (the manifest's `tokens.<path>.variable`, none for a
//                kind that prints no variable). A token in a live tree is marked `live`. A path prefix (`refract check --list=tokens colors.accent`) keeps whole segments (`colors.a` is `colors.a`
//                and `colors.a.x`, not `colors.accent`); one that matches nothing says so, with the nearest path;
//      `mapped`  each colour cell where a colour was lowered into sRGB, its own or a source it reads (`mappedTokens`): `colors.hot[theme=dark]  #00bf34  from colors.hot`. The tokens are the ones the
//                colours' `value.mapped-count` note counts; a brand-mode brand's cells are `[brand=<name>]`, the ones the brand's own note counts.
//  - Values print as the model holds them: a colour is `#rrggbb` (`#rrggbbaa` when translucent; every colour in the model is inside sRGB); a length in the token's print unit with the px it is in
//    parentheses when that unit is not px (`1.25rem (20px)`); a number or string as is; `css` text as written; a structured value (shadow, transition) as `field: value` pairs, layers joined by `, `.
//    A value the build does not know (an `{ external }`, a `{ var }`, a function over them) prints what is known, in its written form: `external colors.surface`, `var(--x, #fff)`, `alpha(var(--x), 0.5)`.
//      `variables` (step 201, Q1110) every variable name an app may read, the names `check.unknown-variable` suggests: `--app-color-ink  token  colors.ink`, component and mixin variables (`component`), the private
//                padding variables (`private  mode size`). Mode toggles and generated part variables are printed but not listed. The path prefix keeps a token or component path under it, or a name that holds it (`spacing`).
//      `trimmed`  (R13, asked for by name: a bare `--list` leaves it out) the tokens a `tokens: "used"` instance left out of its sheet, one per line: `colors.unused  css`. `--json`: `trimmed: [{ instance, path }]`.
//      `breakpoints`, `containers`  (asked for by name, like `trimmed`) the theme's widths, one per line: `md  48em (768px)`, `card.md  384px` (a container's size is `<container>.<size>`, in px: the model keeps it so, a rem size by the theme's root size; narrowest first; a breakpoint written in rem or em shows its px beside it).
//                `--json`: `breakpoints: [{ name, width }]`, `containers: [{ name, width }]`.
//  - `--json`: `result.list = { themes: [{ theme, modes?, seeds?, tokens?, mapped?, variables?, breakpoints?, containers?, trimmed? }] }` (`variables: [{ name, kind, source }]`) (the picked sections). `modes: [{ name, values, default, flip, generated? }]`; `seeds: [{ path, value, kind, step?, modes?, live? }]` (`step`: the palette step a ladder's seed lands on, also on each mode cell);
//    `tokens: [{ path, name, value, kind, live?, modes?: [{ when, value, kind }], at?: [{ when, value, kind }] }]` (`name` is the variable, null when none; an `at` entry's `when` holds the width range
//    as text under `at` (`container.<name>` for a container) and the modes of its cell); `mapped: [{ path, when, value, kind, sources: [] }]`. A prefix that matches nothing adds `unmatched: { prefix, nearest? }`.
//    `kind` is the model's kind of the value (`color`, `length`, `number`, `string`, `shadow`, ...); `value` is its display text.
//      `utilities`  (asked for by name) the utility classes the theme makes (those `utilities` lists and `keep` names): a line a family (count, `used` and `bytes` of the printed CSS when the build scanned the files), under it
//                a line a property (values, the prefixes they stand under). The path argument is the start of a class (`p-`): those classes are listed one by one, each with its declaration (a mixin's class with all of the mixin's).
//                `--json`: `utilities: [{ family, classes: [{ name, css, used? }], used?, bytes? }]`.
//      `strategies`  (asked for by name) the CSS and the class strings as `composed` and as `atomic`, the config's marked `(yours)`. The sizes are one CSS instance's `summary.css`; the class strings are every part's
//                string once, in bytes. The other form is a second build (`otherStrategy` of `loadThemes`); one with an error says so in place of its sizes. `--json`: `strategies: { config, composed, atomic }`, each
//                `{ raw, gzip, classStrings: { bytes, median, max } }` (`median`, `max`: shared classes a part) or `{ error }`; `{ config, error }` with no CSS output.
// The cli reaches core only through the public entries (import-direction C34): `./query` gives `mappedTokens` and `colourHex`. A theme whose build stopped has no model and no entry here; nothing is written.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { byStep } from "./unknown.js";
import { kB } from "./pretty.js";
import type { Compared } from "./project.js";
import type { BuildResult } from "../build.js";
import type { CatalogueData } from "../query.js";
import { colourHex, mappedTokens, tokenCells, valueAt } from "../query.js";
import { readableOf } from "./nearest.js";
import type { VarKind } from "./nearest.js";

type Model = NonNullable<BuildResult["model"]>;
type ModelToken = Model["tokens"][number];
type Computed = NonNullable<ModelToken["computed"]>;
type Expr = ModelToken["value"];
type Mode = string | boolean;
type When = Record<string, Mode>;

export const SECTIONS = ["modes", "seeds", "tokens", "mapped", "variables", "breakpoints", "containers", "trimmed", "utilities", "strategies"] as const;
/** What a bare `--list` prints: every section but `breakpoints`, `containers`, `trimmed`, `utilities` and `strategies`, which are asked for by name. */
export const DEFAULT_SECTIONS: readonly Section[] = SECTIONS.filter((x) => x !== "breakpoints" && x !== "containers" && x !== "trimmed" && x !== "utilities" && x !== "strategies");
export type Section = (typeof SECTIONS)[number];

export interface ListedMode {
  name: string;
  values: Mode[];
  default: Mode;
  flip: boolean;
  generated?: true;
}
interface Val {
  value: string;
  kind: string;
}
type Cells = ({ when: When } & Val)[];
export interface ListedToken extends Val {
  path: string;
  name: string | null;
  live?: true;
  modes?: Cells;
  at?: Cells;
}
export interface ListedSeed extends Val {
  path: string;
  /** The palette step the seed lands on (a ladder's anchor): kept in every mode cell and brand re-seed. */
  step?: number;
  live?: true;
  modes?: (Cells[number] & { step?: number })[];
}
export interface ListedMapped extends Val {
  path: string;
  when: When;
  sources: string[];
}
export interface ListedVariable {
  name: string;
  kind: VarKind;
  /** What made it: the token path, the component path, `mode <name>`. */
  source: string;
}
export interface ListedTrim {
  /** The CSS instance whose `tokens: "used"` left it out. */
  instance: string;
  path: string;
}
/** A breakpoint, or a container's size (`card.md`), with its width: a breakpoint as written with its px (`48em (768px)`; `640px`), a container size in px. */
export interface ListedWidth {
  name: string;
  width: string;
}
export interface ListedFamily {
  family: string;
  /** Each class with its declarations. A mixin's class has those under a condition in `when`, in the order they print, the condition in the words of the text list (`hover`, `within(root:hover)`); `css` is empty when every one has a condition. */
  classes: { name: string; css: string; when?: { condition: string; css: string }[]; used?: boolean }[];
  /** How many printed; absent without a scan. */
  used?: number;
  /** The bytes of the family's printed CSS; absent when no CSS instance prints it. */
  bytes?: number;
  /** A line a property: what its classes start with, the values, the prefixes they stand under and how many printed. Not in `--json`, which has the classes. */
  lines: { head: string; values: string[]; also: string[]; under: string[]; used?: number }[];
}
export type ListedForm = { raw: number; gzip: number; classStrings: { bytes: number; median: number; max: number } } | { error: string };
export type ListedStrategies = { config: "composed" | "atomic" } & ({ composed: ListedForm; atomic: ListedForm } | { error: string });
export interface ThemeList {
  theme: string;
  modes?: ListedMode[];
  seeds?: ListedSeed[];
  tokens?: ListedToken[];
  mapped?: ListedMapped[];
  variables?: ListedVariable[];
  breakpoints?: ListedWidth[];
  containers?: ListedWidth[];
  trimmed?: ListedTrim[];
  utilities?: ListedFamily[];
  strategies?: ListedStrategies;
  unmatched?: { prefix: string; nearest?: string };
}

/** The shadow fields that are lengths in px, held as bare numbers. */
const PX_FIELDS = new Set(["offsetX", "offsetY", "blur", "spread"]);
const round = (n: number): number => Math.round(n * 10000) / 10000;
const record = (c: unknown): c is Record<string, unknown> => typeof c === "object" && c !== null;

/** A computed value as text (see the header). `unit` is the token's print unit (`rem`), `rootSize` the px of a rem. */
export function formatValue(c: Computed | undefined, unit?: string, rootSize = 16): string | null {
  if (!record(c)) return null;
  const v = c as { kind?: string; value?: unknown; unit?: string; text?: unknown; from?: string };
  if (v.kind === "color") {
    if (typeof v.value === "string") return v.value;
    return record(v.value) ? colourHex(v.value as unknown as Parameters<typeof colourHex>[0]) : null;
  }
  if (v.kind === "length" && typeof v.value === "number") {
    const own = v.unit ?? "px";
    const f = (v as { fluid?: { max: number; from: number; to: number; follow?: string } }).fluid;
    if (f !== undefined) return `${formatValue({ ...c, fluid: undefined } as Computed, unit, rootSize)!} to ${formatValue({ ...c, value: f.max, fluid: undefined } as Computed, unit, rootSize)!}, ${f.follow ?? "viewport"} ${round(f.from)}px to ${round(f.to)}px`;
    if (own === "px" && unit === "rem" && v.from !== "string") return `${round(v.value / rootSize)}rem (${round(v.value)}px)`;
    return `${round(v.value)}${own}`;
  }
  if (v.kind === "css" && typeof v.text === "string") return v.text;
  if (Array.isArray(v.value)) return v.value.map((layer) => Object.entries(layer as Record<string, unknown>).map(([k, x]) => `${k}: ${PX_FIELDS.has(k) && record(x) && x["kind"] === "number" ? `${String(x["value"])}px` : formatValue(x as Computed, undefined, rootSize) ?? "?"}`).join(" ")).join(", ");
  if (typeof v.value === "string" || typeof v.value === "number" || typeof v.value === "boolean") return String(v.value);
  return v.value === undefined ? null : JSON.stringify(v.value);
}

/** What is known of an expression the build cannot resolve, in its written form. */
export function exprText(e: Expr | undefined): string {
  if (e === undefined) return "(unknown)";
  switch (e.kind) {
    case "literal":
      return formatValue(e.value as Computed) ?? JSON.stringify((e.value as { value?: unknown }).value);
    case "ref":
      return `ref(${JSON.stringify(e.path)})`;
    case "local":
      return `local(${JSON.stringify(e.path)})`;
    case "external":
      return `external ${e.name}`;
    case "var":
      return `var(${e.name.startsWith("--") ? e.name : `--${e.name}`}${e.fallback === undefined ? "" : `, ${exprText(e.fallback)}`})`;
    case "derive":
      return `${e.fn}(${[...e.args.map(exprText), ...(e.params === undefined ? [] : [JSON.stringify(e.params)])].join(", ")})`;
    case "fluid":
      return `${exprText(e.small)} to ${exprText(e.large)}, ${e.follow ?? "viewport"} ${round(e.from)}px to ${round(e.to)}px`;
    default:
      return "(structured value)";
  }
}

/** The variable names the build would write, by token path, from the manifest of the build's files. */
function variablesOf(files: BuildResult["files"]): Map<string, string> {
  const out = new Map<string, string>();
  const text = files["manifest.json"];
  if (typeof text !== "string") return out;
  try {
    const tokens = (JSON.parse(text) as { tokens?: Record<string, { variable?: string | null }> }).tokens ?? {};
    for (const [path, t] of Object.entries(tokens)) if (typeof t.variable === "string") out.set(path, t.variable);
  } catch {
    // no manifest, no names
  }
  return out;
}

function modesOf(model: Model): ListedMode[] {
  const out: ListedMode[] = [];
  for (const [name, m] of Object.entries(model.context.modes).sort((a, b) => a[1].order - b[1].order)) {
    const flip = m.flip !== false;
    const generated = m.generated === true ? { generated: true as const } : {};
    if (m.kind === "onOff") out.push({ name, values: [false, true], default: false, flip, ...generated });
    else out.push({ name, values: [m.default, ...m.values.filter((v) => v !== m.default)], default: m.default, flip, ...generated });
  }
  return out;
}

const rangeText = (r: { min?: string; max?: string; only?: string }): string => (r.only !== undefined ? `only ${r.only}` : r.min !== undefined && r.max !== undefined ? `${r.min}..${r.max}` : r.min !== undefined ? r.min : `..${r.max}`);

const edit = (a: string, b: string): number => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length]![b.length]!;
};
/** The nearest existing path to a prefix that matches none: the deepest shared segments, then the closest next segment. */
function nearestPath(paths: readonly string[], prefix: string): string | undefined {
  const want = prefix.split(".");
  let best: { path: string; k: number; dist: number } | undefined;
  for (const p of new Set(paths)) {
    const have = p.split(".");
    let k = 0;
    while (k < want.length && k < have.length && have[k] === want[k]) k++;
    const seg = have[k];
    if (k >= want.length || seg === undefined) continue;
    const dist = edit(seg, want[k]!);
    if (dist > Math.max(2, Math.floor(want[k]!.length / 2))) continue;
    const cand = { path: have.slice(0, k + 1).join("."), k, dist };
    if (best === undefined || cand.k > best.k || (cand.k === best.k && cand.dist < best.dist)) best = cand;
  }
  return best?.path;
}

const keepPath = (path: string, prefix: string | undefined): boolean => prefix === undefined || path === prefix || path.startsWith(`${prefix}.`);

/** The bytes of every part's class string in the manifest. */
function classBytes(result: BuildResult): number {
  const text = result.files["manifest.json"];
  if (typeof text !== "string") return 0;
  const { components = {} } = JSON.parse(text) as { components?: Record<string, { parts: Record<string, { className: string }> }> };
  return Object.values(components).reduce((n, c) => n + Object.values(c.parts).reduce((m, p) => m + Buffer.byteLength(p.className), 0), 0);
}

/** One strategy's sizes, from its build. Only an atomic build counts shared classes: a composed part has its own class alone. */
function formOf(result: BuildResult, instance: string): ListedForm {
  const error = result.messages.find((m) => m.level === "error");
  const css = result.summary?.css?.find((c) => c.instance === instance);
  if (css === undefined) return { error: error?.problem ?? "the css adapter printed no CSS" };
  const shared = result.summary?.classStrings;
  return { raw: css.raw, gzip: css.gzip!, classStrings: { bytes: shared?.bytes.total ?? classBytes(result), median: shared?.perPart.median ?? 0, max: shared?.perPart.max ?? 0 } };
}

function strategiesOf(result: BuildResult, { config, instance, other }: Compared): ListedStrategies {
  if (instance === undefined || other === undefined) return { config, error: "nothing to compare: the CSS adapter (@refractkit/css) is not in this build" };
  // the other build's errors are why it has no form; the config's own build has said its errors already, and is listed with what it printed
  const failed = other.messages.find((m) => m.level === "error");
  const mine = formOf(result, instance);
  const theirs: ListedForm = failed === undefined ? formOf(other, instance) : { error: failed.problem };
  return config === "composed" ? { config, composed: mine, atomic: theirs } : { config, composed: theirs, atomic: mine };
}

function strategyLines(s: ListedStrategies): string[] {
  if ("error" in s) return [`  ${s.error}`];
  const weight = (n: number): string => (n < 1000 ? `${n} B` : kB(n));
  const rows = (["composed", "atomic"] as const).map((name) => {
    const form = s[name];
    return { name, form, size: "error" in form ? "" : `${weight(form.raw)}, ${weight(form.gzip)} gzip` };
  });
  const width = Math.max(...rows.map((r) => r.size.length));
  const lines = rows.map(({ name, form, size }) => {
    if ("error" in form) return `  ${name === s.config ? `${name} (yours)` : name}: not available: ${form.error}`;
    const c = form.classStrings;
    const per = name === "composed" ? "1 class per part" : `1 class and ${c.median} shared per part (median), ${c.max} shared at most`;
    return `  ${(name === s.config ? `${name} (yours)` : name).padEnd(16)}  ${size.padEnd(width)}  class strings ${weight(c.bytes)}: ${per}`;
  });
  const { composed, atomic } = s;
  if ("error" in composed || "error" in atomic) return lines;
  // a small theme can print more CSS as atomic, so the line says which it is; two sizes within 2 % are the same, and compressed is what a page loads
  const by = atomic.gzip / composed.gzip;
  const css = by < 0.98 ? "while the CSS file shrinks" : by > 1.02 ? "and here the CSS file grows too" : "and here the CSS file stays about the same";
  return [...lines, `  an element repeats its part's class string, so HTML grows with atomic ${css}`];
}

/** The list of one theme's model, or undefined when the build stopped before one. `prefix` keeps the tokens and mapped entries at or under it (whole segments). */
/** `themePrefix`: what the classes start with, before the dash. */
export function listTheme(theme: string, result: BuildResult, sections: readonly Section[], prefix?: string, themePrefix = "", compare?: Compared): ThemeList | undefined {
  const model = result.model;
  const want = new Set(sections);
  if (model === undefined) return want.has("strategies") && compare !== undefined ? { theme, strategies: strategiesOf(result, compare) } : undefined;
  const vars = variablesOf(result.files);
  const rootSize = model.context.rootSize;
  const out: ThemeList = { theme };
  const byPath = new Map(model.tokens.map((t) => [t.path, t] as const));
  const modeDefault = (m: string): Mode => {
    const info = model.context.modes[m];
    return info === undefined || info.kind === "onOff" ? false : info.default;
  };
  /** What a cell holds: its computed value, else what is known of the expression the cell picks (an override whose modes hold, else the token's value). */
  const cellVal = (t: ModelToken, cell: { modes: Readonly<Record<string, Mode>>; computed?: Computed }, written = false): Val => {
    const picked = [...t.overrides].reverse().find((o) => o.condition.at === undefined && o.condition.container === undefined && Object.entries(o.condition.mode ?? {}).every(([m, v]) => (cell.modes[m] ?? modeDefault(m)) === v));
    // a seed prints as it was written (the colour before the map), when the cell's entry is a literal
    const lit = written ? (picked?.value ?? t.value) : undefined;
    if (lit?.kind === "literal" && lit.value.kind === "color" && typeof lit.value.value === "string") return { value: lit.value.value, kind: "color" };
    const text = formatValue(cell.computed, t.unit, rootSize);
    if (text !== null) return { value: text, kind: cell.computed!.kind };
    return { value: exprText(picked?.value ?? t.value), kind: t.kind };
  };
  const differing = (t: ModelToken, written = false): Cells => {
    const base = cellVal(t, { modes: {}, computed: t.computed }, written);
    return tokenCells(model, t.path).flatMap((c) => {
      const v = cellVal(t, c, written);
      return v.value === base.value ? [] : [{ when: { ...c.modes } as When, ...v }];
    });
  };
  // a token in a live tree: a live seed, or one that reads one
  const live = new Set<string>();
  {
    const reads = new Map(model.tokens.map((t) => [t.path, (t.reads ?? []).map((r) => r.path)] as const));
    const memo = new Map<string, boolean>();
    const isLive = (p: string, seen: Set<string>): boolean => {
      const known = memo.get(p);
      if (known !== undefined) return known;
      if (seen.has(p)) return false;
      seen.add(p);
      const r = byPath.get(p)?.live === true || (reads.get(p) ?? []).some((q) => isLive(q, seen));
      memo.set(p, r);
      return r;
    };
    for (const t of model.tokens) if (isLive(t.path, new Set())) live.add(t.path);
  }

  if (want.has("modes")) out.modes = modesOf(model);

  if (want.has("seeds")) {
    const d = model.derivations;
    const inputs = new Set<string>();
    for (const l of Object.keys(d?.ladders ?? {})) inputs.add(l);
    for (const s of Object.values(d?.scales ?? {})) {
      inputs.add(s.base);
      if (s.ratio !== undefined) inputs.add(s.ratio);
    }
    out.seeds = [];
    for (const [key, s] of Object.entries(d?.seeds ?? {})) {
      if (!(inputs.has(key) || (s.token !== null && inputs.has(s.token)))) continue;
      const t = s.token === null ? undefined : byPath.get(s.token);
      let seed: Val;
      if (typeof s.px === "number" && s.unit !== undefined && s.unit !== null) seed = { value: formatValue({ kind: "length", value: s.px, unit: "px" }, s.unit, rootSize)!, kind: "length" };
      else seed = { value: String(s.value ?? ""), kind: t?.kind ?? (typeof s.value === "number" ? "number" : "string") };
      const entry: ListedSeed = { path: s.token ?? key, ...seed, ...((s.live === true || t?.live === true) && { live: true as const }) };
      const ladderPath = s.token ?? key;
      const step = (d?.ladders[ladderPath] ?? d?.ladders[key])?.anchor;
      if (step !== undefined) entry.step = step;
      const modes = t === undefined ? [] : differing(t, true);
      if (modes.length > 0) {
        // a cell's own `ladder.anchor` moves the step its seed lands on: the step of the ladder whose value in that cell is the seed's
        const steps = model.tokens.filter((x) => x.path.startsWith(`${ladderPath}.`) && /^\d+$/.test(x.path.slice(ladderPath.length + 1)));
        const textOf = (path: string, m: Readonly<Record<string, Mode>>, unit: string | null | undefined): string | null => formatValue(valueAt(model, path, m), unit ?? undefined, rootSize);
        const effective = (m: When): number | undefined => {
          const seedText = textOf(ladderPath, m as Record<string, Mode>, t?.unit);
          if (seedText === null) return undefined;
          const hits = steps.filter((x) => textOf(x.path, m as Record<string, Mode>, x.unit) === seedText).map((x) => Number(x.path.slice(ladderPath.length + 1)));
          return hits.length === 1 ? hits[0] : hits.length > 1 && step !== undefined && hits.includes(step) ? step : undefined;
        };
        entry.modes = step === undefined ? modes : modes.map((m) => {
          const at = effective(m.when);
          return at === undefined ? m : { ...m, step: at };
        });
      }
      out.seeds.push(entry);
    }
  }

  const tokens = model.tokens.filter((t) => keepPath(t.path, prefix));
  if (prefix !== undefined && tokens.length === 0 && (want.has("tokens") || want.has("mapped"))) {
    const nearest = nearestPath(model.tokens.map((t) => t.path), prefix);
    out.unmatched = { prefix, ...(nearest !== undefined && { nearest }) };
  }

  if (want.has("tokens")) {
    out.tokens = [];
    for (const t of tokens) {
      const entry: ListedToken = { path: t.path, name: vars.get(t.path) ?? null, ...cellVal(t, { modes: {}, computed: t.computed }), ...(live.has(t.path) && { live: true as const }) };
      const modes = differing(t);
      if (modes.length > 0) entry.modes = modes;
      const at: Cells = [];
      for (const o of t.overrides) {
        if (o.condition.at === undefined && o.condition.container === undefined) continue;
        const when: When = {};
        if (o.condition.at !== undefined) when["at"] = rangeText(o.condition.at);
        for (const [name, r] of Object.entries(o.condition.container ?? {})) when[`container.${name}`] = rangeText(r);
        const cells = o.cells !== undefined && o.cells.length > 0 ? o.cells : [{ modes: {}, computed: o.computed }];
        for (const c of cells) {
          const text = formatValue(c.computed, t.unit, rootSize);
          at.push({ when: { ...when, ...c.modes }, value: text ?? exprText(o.value), kind: c.computed?.kind ?? t.kind });
        }
      }
      if (at.length > 0) entry.at = at;
      out.tokens.push(entry);
    }
  }

  if (want.has("mapped")) out.mapped = mappedTokens(model).filter((m) => keepPath(m.path, prefix)).map((m) => ({ path: m.path, when: { ...m.when }, value: m.value, kind: "color", sources: [...m.sources] }));
  // every name an app may read (the names `check.unknown-variable` suggests): token variables, component and mixin variables, private padding variables. The filter keeps a token or component path under it (whole segments)
  // or a name that holds it (`spacing`, `colors.accent`, `pad`), ignoring case and `-`, `_`, `.`.
  if (want.has("variables")) {
    const flat = (t: string): string => t.replace(/[-_.]/g, "").toLowerCase();
    out.variables = [...readableOf(result.files)]
      .filter(([name, r]) => prefix === undefined || (r.path !== undefined && keepPath(r.path, prefix)) || flat(name).includes(flat(prefix)))
      .map(([name, r]) => ({ name, kind: r.kind, source: r.source }));
  }
  // the widths of the theme: its breakpoints (the model keeps them narrowest first) and each container's sizes, narrowest first (a container size is kept in px, a rem size by the theme's root size)
  const round4 = (n: number): string => `${round(n)}px`;
  if (want.has("breakpoints")) out.breakpoints = model.context.breakpoints.map((b) => ({ name: b.name, width: (b.min.unit ?? "px") === "px" ? round4(b.min.value) : `${round(b.min.value)}${b.min.unit} (${round4(b.px)})` }));
  if (want.has("containers")) out.containers = model.context.containers.flatMap((c) => Object.entries(c.sizes).map(([size, l]) => ({ name: `${c.name}.${size}`, width: round4(l.value) })));
  // the tokens a `tokens: "used"` instance left out of its sheet (the build summary's `trimmed`)
  if (want.has("trimmed")) out.trimmed = (result.summary?.trimmed ?? []).flatMap((r) => r.tokens.filter((p) => keepPath(p, prefix)).map((path) => ({ instance: r.instance, path })));
  if (want.has("utilities")) {
    out.utilities = utilitiesOf(model, result, vars, prefix, themePrefix === "" ? "" : `${themePrefix}-`);
    if (prefix !== undefined && out.utilities.length === 0) out.unmatched ??= { prefix };
  }
  if (want.has("strategies") && compare !== undefined) out.strategies = strategiesOf(result, compare);
  return out;
}

/** A class in a selector, escapes kept. */
const CLASS = /\.(?:\\.|[^\s.,:()[\\{}>+~;])+/g;
/** A declaration's value as CSS writes it, as far as the model knows it. */
function cssText(e: Expr, vars: ReadonlyMap<string, string>): string {
  if (e.kind === "ref" || e.kind === "local") return vars.has(e.path) ? `var(${vars.get(e.path)!})` : e.path;
  if (e.kind === "derive" && e.fn === "join") return e.args.map((x) => cssText(x, vars)).join("");
  return exprText(e);
}
const kebabCase = (s: string): string => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
/** A rule's condition in the words of a prefix (`md:hover`, `within(card.root:hover)`, `hover::before`). */
function conditionWords(c: Model["rules"][number]["condition"]): string {
  const attributes = (kind: string, m: Readonly<Record<string, string>> | undefined, bare: string): string[] => Object.entries(m ?? {}).map(([k, v]) => `${kind}-${k}${v === bare ? "" : `=${v}`}`);
  const read = (r: Pick<typeof c, "data" | "aria" | "axis" | "state" | "has"> & { part?: string }): string[] => [
    ...(r.part === undefined ? [] : [r.part]),
    ...attributes("data", r.data, ""),
    ...attributes("aria", r.aria, "true"),
    ...Object.entries(r.axis ?? {}).map(([k, v]) => `${k}=${v}`),
    ...(r.state?.all ?? []).map(kebabCase),
    ...(r.state?.any === undefined ? [] : [`any(${r.state.any.map(kebabCase).join(",")})`]),
    ...(r.state?.not ?? []).map((s) => `not(${kebabCase(s)})`),
    ...(r.has === undefined ? [] : [`has(${read(r.has).join(":")})`]),
  ];
  const words = [
    ...(c.at === undefined ? [] : [rangeText(c.at)]),
    ...Object.entries(c.container ?? {}).map(([name, r]) => `@${name}/${rangeText(r)}`),
    ...Object.entries(c.mode ?? {}).map(([name, v]) => (v === true ? name : `${name}=${v}`)),
    ...read(c),
    ...(c.env ?? []).map((e) => (typeof e === "string" ? e : e.dir)),
    ...(c.within === undefined ? [] : [`within(${read(c.within).join(":")})`]),
  ];
  return `${words.join(":")}${c.pseudo === undefined ? "" : `::${c.pseudo}`}`;
}
/** What a class starts with (`p-`, `bg-`, `-mt-`) and the value after it, by what it sets; a keyword class with no short is its own value. */
function headOf(name: string, property: string): [head: string, value: string] {
  const dash = name.startsWith("-") ? 1 : 0;
  const bare = name.slice(dash);
  const shorts = (shortsOf ??= catalogueShorts())[property] ?? [];
  if (shorts.includes(bare)) return [kebabCase(property), name];
  const head = shorts.find((s) => bare.startsWith(`${s}-`)) ?? /^[a-z]+(?=-)/.exec(bare)?.[0];
  return head === undefined ? [kebabCase(property), name] : [name.slice(0, dash + head.length + 1), bare.slice(head.length + 1)];
}
/** The shorts of each property, the longest first (`border-t` before `border`), read off the catalogue this package publishes. */
let shortsOf: Record<string, string[]> | undefined;
function catalogueShorts(): Record<string, string[]> {
  const { properties } = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "schema", "catalogue.v1.json"), "utf8")) as CatalogueData;
  return Object.fromEntries(Object.entries(properties).map(([p, e]) => [p, e.shorts.map((s) => s.short).sort((a, b) => b.length - a.length)]));
}

interface Line {
  values: Set<string>;
  also: Set<string>;
  under: Set<string>;
  used: number;
}
/** The class a short makes alone (`p`, `-m`) and the negatives (`-m-`) go on the short's own line. */
function merge(heads: Map<string, Line>): void {
  const into = (from: Line, to: Line, also: readonly string[]): void => {
    for (const x of also) to.also.add(x);
    for (const x of from.under) to.under.add(x);
  };
  for (const [head, line] of heads) {
    if (head.endsWith("-")) continue;
    for (const v of line.values) {
      const to = heads.get(`${v.replace(/^-/, "")}-`);
      if (to === undefined) continue;
      into(line, to, [v]);
      line.values.delete(v);
    }
    // the printed ones of a moved class are counted with the line it left, when all of them moved
    if (line.values.size === 0) heads.delete(head);
  }
  for (const [head, line] of heads) {
    const to = head.startsWith("-") ? heads.get(head.slice(1)) : undefined;
    if (to === undefined) continue;
    into(line, to, [`${head}…`, ...line.also]);
    to.used += line.used;
    heads.delete(head);
  }
}
/** `filter`: only the classes whose name starts with it (`p-`), with the theme prefix or without, under any prefix. */
function utilitiesOf(model: Model, result: BuildResult, vars: ReadonlyMap<string, string>, filter: string | undefined, lead: string): ListedFamily[] {
  const sheet = result.summary?.css?.find((x) => x.utilities !== undefined);
  // the scan chose the classes of an instance that trims: what its sheet has is what is used
  const scan = result.summary?.classes?.find((x) => x.noneIn === undefined);
  const text = scan === undefined ? undefined : result.outputs[scan.instance]?.["theme.css"];
  const printed = typeof text === "string" ? new Set(text.match(CLASS) ?? []) : undefined;
  const families = new Map<string, Map<string, Model["rules"][number]>>();
  // a mixin's class has all of the mixin's rules: the declarations on the element first, then each condition's (`hover { … }`)
  const names = new Map([...vars, ...[...readableOf(result.files)].flatMap(([name, r]) => (r.kind === "component" && r.path !== undefined ? [[r.path, name] as const] : []))]);
  const declared = (r: Model["rules"][number]): string => r.declarations.map((d) => `${names.get(d.property.slice(2)) ?? kebabCase(d.property)}: ${cssText(d.value, names)}`).join("; ");
  const more = new Map<string, Pick<ListedFamily["classes"][number], "css" | "when">>();
  for (const r of model.rules) {
    if (r.owner.kind !== "utility") continue;
    const family = r.owner.path.slice("utilities.".length) || "utilities";
    let classesOf = families.get(family);
    if (classesOf === undefined) families.set(family, (classesOf = new Map()));
    if (family === "mixins") {
      const { css, when = [] } = more.get(r.owner.name!) ?? { css: "" };
      const plain = Object.keys(r.condition).length === 0;
      more.set(r.owner.name!, plain ? { css: declared(r), ...(when.length > 0 && { when }) } : { css, when: [...when, { condition: conditionWords(r.condition), css: declared(r) }] });
    }
    if (!classesOf.has(r.owner.name!)) classesOf.set(r.owner.name!, r);
  }
  // a stack a file writes (`md:hover:p-sm`) is in the sheet and has no rule of the model: it is listed with the class of its value
  const known = new Set([...families.values()].flatMap((rules) => [...rules.values()].map((r) => r.owner.selector!)));
  for (const selector of printed ?? []) {
    const name = selector.slice(1).replace(/\\(.)/g, "$1");
    if (known.has(selector) || !name.startsWith(lead) || !name.includes(":")) continue;
    const base = lead + name.slice(name.lastIndexOf(":") + 1);
    for (const rules of families.values()) {
      const r = rules.get(base);
      if (r !== undefined) rules.set(name, { ...r, owner: { ...r.owner, name, selector } });
    }
  }
  return [...families].flatMap(([family, rules]) => {
    // a mixin's line is its domain's (`colors-`), whatever the mixin sets
    const mixins = family === "mixins";
    const split = (value: string, r: Model["rules"][number]): [head: string, value: string] => {
      const i = value.indexOf("-") + 1;
      return mixins ? [value.slice(0, i), value.slice(i)] : headOf(value, r.declarations[0]!.property);
    };
    const heads = new Map<string, Line>();
    const classes = [...rules].flatMap(([name, r]) => {
      // `df-md:p-lg`: the theme prefix, the conditions, the value
      const selector = r.owner.selector!;
      const parts = name.slice(lead.length).split(":");
      const value = parts.pop()!;
      // `m-` picks `-m-` too; `-m-` the negatives only
      const bare = value.startsWith("-") && filter?.startsWith("-") === false ? value.slice(1) : value;
      if (filter !== undefined && ![bare, value, name, name.slice(lead.length), ...(mixins ? [value.slice(value.indexOf("-") + 1)] : [])].some((x) => x.startsWith(filter))) return [];
      const used = printed?.has(selector);
      const [head, rest] = split(value, r);
      let line = heads.get(head);
      if (line === undefined) heads.set(head, (line = { values: new Set(), also: new Set(), under: new Set(), used: 0 }));
      line.values.add(rest);
      if (parts.length > 0) line.under.add(parts.join(":"));
      if (used === true) line.used++;
      return [{ name, ...(more.get(name) ?? { css: declared(r) }), ...(used !== undefined && { used }) }];
    });
    if (classes.length === 0) return [];
    // by property, then up the scale, then by prefix
    const order = [...heads.keys()];
    const key = (name: string): [number, string, string] => {
      const parts = name.slice(lead.length).split(":");
      const [head, rest] = split(parts.pop()!, rules.get(name)!);
      return [order.indexOf(head), rest, parts.join(":")];
    };
    classes.sort((a, b) => {
      const x = key(a.name);
      const y = key(b.name);
      return x[0] - y[0] || byStep(x[1], y[1]) || x[2].localeCompare(y[2], "en");
    });
    if (!mixins) merge(heads);
    const size = sheet?.utilities?.families[family];
    return [{
      family,
      classes,
      ...(printed !== undefined && { used: classes.filter((c) => c.used === true).length }),
      ...(sheet !== undefined && filter === undefined && { bytes: size === undefined ? 0 : size.plain.raw + size.prefixed.raw }),
      lines: [...heads].map(([head, x]) => ({ head, values: [...x.values].sort(byStep), also: [...x.also], under: [...x.under], ...(printed !== undefined && { used: x.used }) })),
    }];
  });
}

/** The values of a line, a ladder's steps as one (`brand-{50,100,200}`), each with how many values it stands for. */
function valueWords(values: readonly string[]): [string, number][] {
  const steps = new Map<string, string[]>();
  for (const v of values) {
    const m = /^(.+-)(\d+)$/.exec(v);
    const key = m === null ? v : m[1]!;
    if (!steps.has(key)) steps.set(key, []);
    if (m !== null) steps.get(key)!.push(m[2]!);
  }
  return [...steps].map(([k, n]) => (n.length === 0 ? [k, 1] : n.length === 1 ? [`${k}${n[0]!}`, 1] : [`${k}{${n.sort((a, b) => Number(a) - Number(b)).join(",")}}`, n.length]));
}
/** About how long a line of the list may be. */
const LINE = 160;
/** The words that fit in `room`, and how many are left out. */
function fit(words: readonly [string, number][], room: number, join: string): string {
  const shown: string[] = [];
  let left = 0;
  for (const [word, n] of words) {
    if (left === 0 && (shown.length === 0 || [...shown, word].join(join).length <= room)) shown.push(word);
    else left += n;
  }
  return `${shown.join(join)}${left === 0 ? "" : ` and ${left} more`}`;
}
const cut = (s: string): string => (s.length <= LINE ? s : `${s.slice(0, LINE - 1)}…`);

const tag = (path: string, when: When): string => (Object.keys(when).length === 0 ? path : `${path}[${Object.entries(when).map(([k, v]) => `${k}=${String(v)}`).join(",")}]`);

/** The text of the lists: one block per theme, headers prefixed with the theme's name when there are several. */
export function listLines(lists: readonly ThemeList[], filter?: string): string[] {
  const lines: string[] = [];
  for (const l of lists) {
    const head = (section: string): string => (lists.length > 1 ? `${l.theme}: ${section}` : section);
    const none = l.unmatched === undefined ? [] : [`  no token starts with ${l.unmatched.prefix}${l.unmatched.nearest === undefined ? "" : ` (nearest: ${l.unmatched.nearest})`}`];
    if (l.modes !== undefined) {
      lines.push(head("modes"));
      for (const m of l.modes) lines.push(`  ${m.name}  ${m.values.map((v) => (v === m.default ? `${String(v)} (default)` : String(v))).join(", ")}${m.flip ? "  flips" : ""}${m.generated === true ? "  (brands)" : ""}`);
    }
    if (l.seeds !== undefined) {
      lines.push(head("seeds"));
      for (const s of l.seeds) {
        const pair = s.modes?.length === 1 && Object.keys(s.modes[0]!.when).join() === "theme" ? s.modes[0] : undefined;
        const at = (n: number | undefined): string => (n === undefined ? "" : `  seed → ${n}`);
        lines.push(`  ${s.path}  ${s.value}${pair === undefined ? "" : ` / ${pair.value}`}${at(s.step)}${s.live === true ? "  live" : ""}`);
        if (pair === undefined) for (const c of s.modes ?? []) lines.push(`  ${tag(s.path, c.when)}  ${c.value}${at(c.step)}`);
      }
    }
    if (l.tokens !== undefined) {
      lines.push(head("tokens"), ...none);
      for (const t of l.tokens) {
        lines.push(`  ${t.path}  ${t.value}${t.name === null ? "" : `  ${t.name}`}${t.live === true ? "  live" : ""}`);
        for (const c of [...(t.modes ?? []), ...(t.at ?? [])]) lines.push(`  ${tag(t.path, c.when)}  ${c.value}`);
      }
    }
    if (l.mapped !== undefined) {
      lines.push(head("mapped"), ...(l.tokens === undefined ? none : []));
      for (const m of l.mapped) lines.push(`  ${tag(m.path, m.when)}  ${m.value}  from ${m.sources.join(", ")}`);
    }
    if (l.variables !== undefined) {
      lines.push(head("variables"));
      for (const v of l.variables) lines.push(`  ${v.name}  ${v.kind}${v.source === "" ? "" : `  ${v.source}`}`);
    }
    for (const key of ["breakpoints", "containers"] as const) {
      const w = l[key];
      if (w === undefined) continue;
      lines.push(head(key));
      for (const x of w) lines.push(`  ${x.name}  ${x.width}`);
      if (w.length === 0) lines.push(key === "containers" ? "  none: no container has a size" : "  none: the theme declares no breakpoints");
    }
    if (l.trimmed !== undefined) {
      lines.push(head("trimmed"));
      for (const t of l.trimmed) lines.push(`  ${t.path}  ${t.instance}`);
      if (l.trimmed.length === 0) lines.push("  none: every token is printed");
    }
    if (l.utilities !== undefined) {
      lines.push(head("utilities"));
      for (const f of l.utilities) {
        lines.push(`  ${f.family}  ${f.classes.length} class${f.classes.length === 1 ? "" : "es"}${f.used === undefined ? "" : `, ${f.used} used`}${f.bytes === undefined ? "" : `, ${(f.bytes / 1000).toFixed(1)} kB${f.used === undefined ? "" : " printed"}`}`);
        // one by one only when asked for some of them
        if (filter !== undefined) for (const c of f.classes) lines.push(`${f.family === "mixins" ? `    ${c.name}  ${[...(c.css === "" ? [] : [c.css]), ...(c.when ?? []).map((w) => `${w.condition} { ${w.css} }`)].join("; ")}` : cut(`    ${c.name}  ${c.css}`)}${c.used === true ? "  used" : ""}`);
        else
          for (const x of f.lines) {
            const under = x.under.length === 0 ? "" : `   under: ${fit(x.under.map((u) => [u, 1]), 50, ", ")}`;
            const rest = `${x.also.length === 0 ? "" : `   also: ${x.also.join(" ")}`}${under}${x.used === undefined || x.used === 0 ? "" : `   ${x.used} used`}`;
            lines.push(`    ${x.head}  ${fit(valueWords(x.values), LINE - 18 - x.head.length - rest.length, " ")}${rest}`);
          }
      }
      if (l.utilities.length === 0) lines.push(filter === undefined ? "  none: the theme lists no utilities" : `  no class starts with ${filter}`);
      else if (filter === undefined) lines.push("  names one by one: refract check --list=utilities <start>, such as p-");
    }
    if (l.strategies !== undefined) lines.push(head("strategies"), ...strategyLines(l.strategies));
  }
  return lines;
}

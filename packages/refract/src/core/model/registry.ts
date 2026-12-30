// The implied registry (ADR 0001 decision 1; ADR 0002 decision 13; ADR 0003 decision 1; plan M1.T2.S10; Q595, Q596): what the theme uses and
// does not declare. Modes come from the tokens' `modes` tables (values `default` + the names, in first-seen order; `[true]` for an on/off
// table; light and dark for the `theme` mode, which a light/dark pair, a table, a condition, a `sets` or a utility's `theme=dark` uses), the
// standard breakpoints from any use of a breakpoint when none are written (a name in `at`, or every breakpoint: a utility's `at: true`, a
// container's `base: "fixed"`, a responsive axis, Q596), and containers are never implied (a container has no size without a declaration).
// Every use is found by the reference walk (`referencesOf`: the grammar's `reads` marks), never by key names. The same pass checks the uses
// against the final registry (written over implied): a mode, value, breakpoint or container nothing declares is an error naming where it is
// declared.
// Rules recorded here:
//   - Tables declare, conditions do not: only a token's own table adds a value to an implied mode. A brand's tables, pairs and `at` are
//     checked against the theme's registry and imply nothing (a brand declares nothing, ADR 0003 decision 7).
//   - Order: written modes keep their written order (`buildContext` puts them first); the implied ones follow in first-use order across
//     tables, pairs, conditions and utilities, in document order; a written theme entry with no values comes last.
//   - Mixed on/off: `true` beside value names in the tables of one mode is an error (and the mode is not noted).
//   - A utility's `theme=dark` implies the theme mode like a condition does; a bare utility value names one mode, or is an error naming the
//     modes that have it (write `name=value`, Q417).
//   - The note: one `build.implied` note per build, naming every implied entry (Q595); `sources` hold at most three uses per entry, and
//     the whole list stays on `implied.uses` for the manifest.
// `buildRegistry` is the one call later steps make: `impliedRegistry` then `buildContext`.
import type { Message } from "../messages/index.js";
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import { px } from "../grammar/context.js";
import { isPlain, nearest } from "../schema/builder.js";
import type { AnyNode } from "../schema/index.js";
import type { RawThemeInput } from "../types/index.js";
import { buildContext, componentContainers, STANDARD_BREAKPOINTS } from "./context.js";
import type { BuiltContext, ImpliedRegistry } from "./context.js";
import { BRAND_MODE } from "./brand-name.js";
import { splitPrefixes } from "../apply.js";
import { referencesOf } from "./refs.js";
import type { Reference } from "./refs.js";

type Raw = RawThemeInput;
type ModeValue = string | true;
type Seg = string | number;

export interface RegistryOptions {
  /** The full raw-theme grammar (`RawTheme` or `RawThemeJson`): the uses are found in it. */
  grammar: AnyNode;
  /** The theme's brands, those of the config included: a mode value that names one is told so. */
  brands?: readonly string[];
}
export interface ImpliedResult {
  implied: ImpliedRegistry;
  messages: Message[];
}
export interface BuiltRegistry extends BuiltContext {
  implied: ImpliedRegistry;
}

function msg(code: Code, path: string, problem: string, fix?: string, sources?: { path: string }[]): Message {
  return { code, level: CODES[code].level, path, problem, ...(fix !== undefined && { fix }), ...(sources && sources.length > 0 && { sources }) };
}
const text = (p: readonly Seg[]): string => p.reduce<string>((a, s) => (typeof s === "number" ? `${a}[${s}]` : a === "" ? s : `${a}.${s}`), "");
const quote = (xs: readonly ModeValue[]): string => xs.map((x) => JSON.stringify(x)).join(", ");
const unique = <T>(xs: readonly T[]): T[] => [...new Set(xs)];
const MAX_SOURCES = 3;

interface LongEntry {
  values?: readonly ModeValue[];
  scheme?: Record<string, string>;
}
const longOf = (e: unknown): LongEntry => (Array.isArray(e) ? { values: e as readonly ModeValue[] } : isPlain(e) ? (e as LongEntry) : {});

/**
 * The token a table sits on, for a note: the path before the table's `modes` key. A table nested in a cell (`…modes.theme.dark.modes.tone.x`)
 * is the same token's, so the owner is the first `modes` segment from which the rest is `mode, value` and further `modes, mode, value`
 * groups; a token or group that is itself called `modes` is passed over.
 */
function tableOwner(r: Reference): string {
  for (let i = 0; i < r.path.length; i++) {
    if (r.path[i] !== "modes") continue;
    const rest = r.path.length - i - 1;
    if (rest < 2 || (rest - 2) % 3 !== 0) continue;
    let ok = true;
    for (let j = i + 3; j < r.path.length; j += 3) if (r.path[j] !== "modes") ok = false;
    if (ok) return text(r.path.slice(0, i));
  }
  return text(r.path);
}

/** The breakpoints the `md:` and `max-md:` prefixes of an `apply` string use, as uses at the string's path: `apply` reads the implied standard set as `at` does. */
function applyBreakpointUses(raw: Raw): Reference[] {
  const walk = (v: unknown, path: Seg[]): Reference[] =>
    typeof v !== "object" || v === null
      ? []
      : Object.entries(v).flatMap(([k, x]) =>
          k === "apply" && typeof x === "string"
            ? x.split(/\s+/).flatMap((u) => splitPrefixes(u).slice(0, -1).map((p) => p.replace(/^max-/, "")).filter((p) => p in STANDARD_BREAKPOINTS).map((target) => ({ kind: "breakpoint" as const, target, path: [...path, k] })))
            : k === "css" || k === "vars" ? [] : walk(x, [...path, k]),
        );
  return walk(raw, []);
}

export function impliedRegistry(raw: Raw, options: RegistryOptions): ImpliedResult {
  const refs = referencesOf(raw, options.grammar);
  const messages: Message[] = [];
  const implied: ImpliedRegistry = {};
  const inBrand = (r: Reference): boolean => r.path[0] === "brands";

  // ---- modes
  const writtenModes = Object.fromEntries(Object.entries((raw.modes ?? {}) as Record<string, unknown>).filter(([k, v]) => k !== "nesting" && v !== undefined));
  /** Only a token's own table declares a value: a brand's tables, like conditions, are checked. */
  const declares = (r: Reference): boolean => r.table === true && !inBrand(r);
  const tables = new Map<string, { values: ModeValue[]; uses: Reference[] }>();
  for (const r of refs)
    if (r.kind === "mode" && r.target !== "*" && declares(r)) {
      if (r.part === "default") {
        messages.push(msg("name.reserved", text(r.path), `"default" is a reserved value name: in a table the base is the token's own value`, "remove it, or write the value as the token's base (base: …)"));
        continue;
      }
      const t = tables.get(r.target) ?? { values: [], uses: [] };
      const v: ModeValue = r.part === "true" ? true : r.part!;
      if (!t.values.includes(v)) t.values.push(v);
      t.uses.push(r);
      tables.set(r.target, t);
    }
  const checks = refs.filter((r) => r.kind === "mode" && !declares(r));
  const pairs = refs.filter((r) => r.kind === "pair" && !inBrand(r));
  const brandPairs = refs.filter((r) => r.kind === "pair" && inBrand(r));

  // the mode that declares `scheme` is the theme mode; else the mode named `theme`
  const schemeMode = Object.entries(writtenModes).find(([, e]) => longOf(e).scheme !== undefined && !(longOf(e).values ?? []).includes(true as never))?.[0];
  const themeName = schemeMode ?? "theme";
  const writtenWithoutValues = (n: string): boolean => writtenModes[n] !== undefined && longOf(writtenModes[n]).values === undefined;

  // first-use order: tables, pairs and conditions in document order (a use of the theme mode is a pair, a table or a condition on it)
  const order: string[] = [];
  for (const r of refs) {
    if (r.kind === "pair" && !inBrand(r)) order.push(themeName);
    else if (r.kind === "mode" && r.target !== "*" && (declares(r) ? r.part !== "default" : !inBrand(r) && r.target === themeName)) order.push(r.target);
  }
  // a written theme entry with no values stands for the theme's light and dark, used or not
  if (themeName === "theme" && writtenWithoutValues("theme")) order.push("theme");
  const names = unique(order).filter((n) => n === themeName || tables.has(n));

  const impliedModes: Record<string, ModeValue[]> = {};
  const usesOf = (n: string): Reference[] =>
    refs.filter((r) => (r.kind === "pair" && !inBrand(r) && n === themeName) || (r.kind === "mode" && r.target === n && !inBrand(r) && (declares(r) ? r.part !== "default" : n === themeName)));
  const mixed = new Set<string>();
  for (const n of names) {
    const w = longOf(writtenModes[n]);
    if (w.values !== undefined) continue; // a written list is the mode's values: the tables are checked against it
    const t = tables.get(n)?.values ?? [];
    let values: ModeValue[];
    if (t.includes(true)) {
      if (t.some((v) => v !== true)) {
        const first = tables.get(n)!.uses[0]!;
        mixed.add(n);
        messages.push(msg("build.mode-on-off-mixed", text(first.path), `the tables on ${JSON.stringify(n)} write true and value names`, "an on/off mode is keyed by true alone: write one or the other", tables.get(n)!.uses.map((u) => ({ path: text(u.path) }))));
      }
      values = [true];
    } else if (n === "theme" && themeName === "theme") values = unique(["light", "dark", ...Object.keys(w.scheme ?? {}), ...t]); // Q435, Q594
    else if (w.scheme) values = unique([...Object.keys(w.scheme), ...t]);
    else values = ["default", ...t];
    impliedModes[n] = values;
  }
  if (Object.keys(impliedModes).length > 0) implied.modes = impliedModes;

  // the final values of a mode: the written list over the implied one
  const finalValues = (n: string): readonly ModeValue[] | undefined => longOf(writtenModes[n]).values ?? impliedModes[n];
  const allNames = unique([...Object.keys(writtenModes), ...Object.keys(impliedModes)]);
  const stringValues = (n: string): string[] => (finalValues(n) ?? []).filter((x): x is string => typeof x === "string");
  /** Where a mode's values are declared, for an error: the registry entry, or the tables that imply it. */
  const declaredBy = (n: string): { text: string; sources: { path: string }[] } => {
    if (longOf(writtenModes[n]).values !== undefined) return { text: `modes.${n}`, sources: [{ path: `modes.${n}` }] };
    const uses = (tables.get(n)?.uses ?? []).concat(n === themeName ? pairs : []);
    const owners = unique(uses.map((u) => (u.table ? tableOwner(u) : text(u.path))));
    return { text: owners.length > 0 ? `the table${owners.length > 1 ? "s" : ""} on ${owners.join(", ")}` : `the implied modes.${n}`, sources: uses.slice(0, MAX_SOURCES).map((u) => ({ path: text(u.path) })) };
  };
  /** A fix that adds `value` to `n`: each form passes the build (tested). */
  const addValueFix = (n: string, value: string): string => {
    if (longOf(writtenModes[n]).values !== undefined) return `add it to modes.${n}${n === themeName ? ` (values, and scheme: { ${value}: "light" | "dark" })` : ""}`;
    if (n === themeName) return `write the theme entry: modes: { ${n}: { values: ["light", "dark", ${JSON.stringify(value)}], scheme: { ${value}: "dark" } } }`;
    return `write a table on a token (modes: { ${n}: { ${value}: … } }), or list every value (modes: { ${n}: [${["normal", ...stringValues(n).filter((v) => v !== "default"), value].map((v) => JSON.stringify(v)).join(", ")}] })`;
  };

  /** A brand changes tokens only: what a condition or a prefix on it asks for is a token of the brand. */
  const brandFix = (b: string | undefined): string => `give the value a token and change it in the brand (brands: { ${b === undefined || b === "true" || b === "default" ? "<name>" : /^[A-Za-z_]\w*$/.test(b) ? b : JSON.stringify(b)}: { colors: { … } } })`;
  // every mode reference that does not declare: conditions, `sets`, utilities, and a brand's tables
  const holders = (v: string): string[] => allNames.filter((n) => finalValues(n)?.includes(v) || (n === v && finalValues(n)?.includes(true)));
  for (const r of checks) {
    if (r.kind !== "mode") continue;
    const path = text(r.path);
    const what = r.table ? "a brand's table" : "a condition";
    if (r.target === "*") {
      const v = r.part!;
      // a bare value is a value of one mode, or the name of an on/off mode (`dense:`, ADR 0003 decision 3, Q437); two modes need `name=value`
      const h = holders(v);
      if (h.length === 0 && options.brands?.includes(v)) messages.push(msg("build.mode-value-unknown", path, `${JSON.stringify(v)} is a brand, not a value of a mode`, brandFix(v)));
      else if (h.length === 0) {
        const near = nearest(v, allNames.flatMap(stringValues));
        messages.push(msg("build.mode-value-unknown", path, `${JSON.stringify(v)} is not a value of any mode`, near ? `did you mean ${JSON.stringify(near)}? Or declare the value in a token's modes table, or list it in a modes entry` : "declare the value in a token's modes table, or list it in a modes entry"));
      } else if (h.length > 1) messages.push(msg("build.mode-value-unknown", path, `${JSON.stringify(v)} is a value of more than one mode (${h.join(", ")})`, `write which: ${h.map((n) => `"${n}=${v}"`).join(" or ")}`));
      continue;
    }
    const values = finalValues(r.target);
    if (values === undefined && r.target === BRAND_MODE) {
      messages.push(msg("build.mode-unknown", path, `${what} names "${BRAND_MODE}", the mode the build makes from the theme's brands: nothing in a theme reads it`, brandFix(r.part)));
      continue;
    }
    if (values === undefined) {
      const near = nearest(r.target, allNames);
      const key = r.part === undefined || r.part === "true" ? "true" : r.part;
      messages.push(
        msg(
          "build.mode-unknown",
          path,
          `${what} names the mode ${JSON.stringify(r.target)}, which no token's modes table and no modes entry declares`,
          near ? `did you mean ${JSON.stringify(near)}? Or declare it` : `declare it: write a table on a token (modes: { ${r.target}: { ${key}: … } }), or list its values (modes: { ${r.target}: ${key === "true" ? "[true]" : `["normal", ${JSON.stringify(key)}]`} })`,
        ),
      );
      continue;
    }
    const by = declaredBy(r.target);
    const onOff = values.includes(true);
    if (r.part === undefined) {
      if (!onOff) messages.push(msg("build.mode-value-unknown", path, `${what} uses ${JSON.stringify(r.target)} as an on/off mode, and ${by.text} declares the values ${quote(values)}`, `write one of ${quote(values)}, or declare an on/off mode (modes: { ${r.target}: [true] })`, by.sources));
      continue;
    }
    if (onOff ? r.part === "true" : values.includes(r.part)) continue;
    const near = onOff ? undefined : nearest(r.part, stringValues(r.target));
    messages.push(
      msg(
        "build.mode-value-unknown",
        path,
        `${JSON.stringify(r.part)} in ${what} is not a value of the mode ${JSON.stringify(r.target)} (${quote(values)}), which ${by.text} declares`,
        onOff ? "write true" : near ? `did you mean ${JSON.stringify(near)}? Or add the value: ${addValueFix(r.target, r.part)}` : `write one of ${quote(values)}, or ${addValueFix(r.target, r.part)}`,
        by.sources,
      ),
    );
  }
  // a token's own table against a written list: the list is the mode's values, so a name outside it is an error
  for (const [n, t] of tables) {
    const listed = longOf(writtenModes[n]).values;
    if (listed === undefined) continue;
    for (const u of t.uses) {
      const v: ModeValue = u.part === "true" ? true : u.part!;
      if (listed.includes(v)) continue;
      const near = typeof v === "string" ? nearest(v, listed.filter((x): x is string => typeof x === "string")) : undefined;
      messages.push(
        msg(
          "build.mode-value-unknown",
          text(u.path),
          `${JSON.stringify(u.part)} in the table on ${tableOwner(u)} is not a value of the mode ${JSON.stringify(n)} (${quote(listed)}), which modes.${n} declares`,
          near ? `did you mean ${JSON.stringify(near)}? Or add the value to modes.${n}` : `write one of ${quote(listed)}, or add the value to modes.${n}`,
          [{ path: `modes.${n}` }],
        ),
      );
    }
  }
  // a brand's pair needs the theme mode of the theme: a brand declares nothing
  for (const r of brandPairs)
    if (finalValues(themeName) === undefined)
      messages.push(msg("build.mode-unknown", text(r.path), `a brand's light/dark pair needs the theme mode (${JSON.stringify(themeName)}), and the theme uses none`, "write a pair or a theme table on a token of the theme, or declare the theme mode in modes"));

  // ---- breakpoints
  const wb = raw.breakpoints;
  const bpUses = [...refs.filter((r) => r.kind === "breakpoint" && !inBrand(r)), ...(wb === undefined ? applyBreakpointUses(raw) : [])];
  const widths: Record<string, unknown> = wb === undefined || wb === true ? STANDARD_BREAKPOINTS : wb;
  const known = Object.keys(widths).sort((a, b) => px(widths[a]) - px(widths[b]));
  if (wb === undefined && bpUses.length > 0) implied.breakpoints = true;
  const unknownBreakpoint = (r: Reference, why: string): Message => {
    const bad = (problem: string, fix: string): Message => msg("build.breakpoint-unknown", text(r.path), problem, fix, wb === undefined ? undefined : [{ path: "breakpoints" }]);
    const t = JSON.stringify(r.target);
    if (/^\d*\.?\d+[A-Za-z%]+$/i.test(r.target) && !/^\d*\.?\d+(?:px|rem|em)$/.test(r.target)) return bad(`${t} is not a width a range can read, and not a breakpoint of the theme (${known.join(", ")})`, `write a width in px, rem or em ("700px"), or a breakpoint name`);
    if (/^\d*\.?\d+$/.test(r.target)) return bad(`${t} is a width with no unit, and not a breakpoint of the theme (${known.join(", ")})`, `write ${JSON.stringify(`${r.target}px`)} (px, rem or em), or a breakpoint name`);
    const up = r.path[0] === "utilities" && known.find((k) => r.target === `max-${k}` || r.target === `only-${k}`);
    if (up) return bad(why, `write ${JSON.stringify(up)}: a utility class holds from a width up`);
    const near = nearest(r.target, known);
    return bad(why, near ? `did you mean ${JSON.stringify(near)}? Or add ${t} to breakpoints` : `use a breakpoint (${known.join(", ")}) or a width ("700px"), or add it: breakpoints: { ${r.target}: <min width in px>, … }`);
  };
  for (const r of bpUses)
    if (r.target !== "*" && !known.includes(r.target))
      messages.push(unknownBreakpoint(r, wb === undefined ? `the breakpoint ${JSON.stringify(r.target)} is not in the standard set (${known.join(", ")}), and the theme writes no breakpoints` : `the breakpoint ${JSON.stringify(r.target)} is not one of the theme's breakpoints (${known.join(", ")})`));
  // a brand's `at` is checked against the theme's breakpoints, written or implied by the theme's own uses
  for (const r of refs)
    if (r.kind === "breakpoint" && inBrand(r) && r.target !== "*") {
      if (wb === undefined && bpUses.length === 0) messages.push(msg("build.breakpoint-unknown", text(r.path), `a brand's at names the breakpoint ${JSON.stringify(r.target)}, and the theme has no breakpoints (a brand declares none)`, "write breakpoints in the theme (breakpoints: true is the standard set)"));
      else if (!known.includes(r.target)) messages.push(unknownBreakpoint(r, `the breakpoint ${JSON.stringify(r.target)} is not one of the theme's breakpoints (${known.join(", ")})`));
    }

  // ---- containers: never implied; a read names a declared container and one of its sizes
  const cs = raw.containers as Record<string, unknown> | undefined;
  const declared = new Map<string, string[]>();
  if (isPlain(cs)) {
    const shared = isPlain(cs["$sizes"]) ? Object.keys(cs["$sizes"]) : [];
    for (const [name, c] of Object.entries(cs)) if (name !== "$sizes") declared.set(name, isPlain(c) && isPlain(c["sizes"]) ? Object.keys(c["sizes"]) : shared);
  }
  // a component's `container: true` declares a container named after it, on the shared sizes
  const sharedSizes = isPlain(cs?.["$sizes"]) ? Object.keys(cs!["$sizes"] as object) : [];
  for (const n of componentContainers(raw)) if (!declared.has(n)) declared.set(n, sharedSizes);
  for (const r of refs) {
    if (r.kind !== "container") continue;
    const sizes = declared.get(r.target);
    if (sizes === undefined) {
      const near = nearest(r.target, [...declared.keys()]);
      messages.push(msg("build.container-unknown", text(r.path), `the container ${JSON.stringify(r.target)} is not declared: a container is never implied, its sizes would be unknown`, near ? `did you mean ${JSON.stringify(near)}? Or declare it (containers: { ${r.target}: { sizes: { sm: 280, md: 440 } } })` : `declare it: containers: { ${r.target}: { sizes: { sm: 280, md: 440 } } }, or a shared $sizes and ${r.target}: {}`));
    } else if (r.part !== undefined && !sizes.includes(r.part)) {
      const near = nearest(r.part, sizes);
      const own = isPlain(cs?.[r.target]) && isPlain((cs![r.target] as Record<string, unknown>)["sizes"]);
      messages.push(msg("build.container-unknown", text(r.path), `the container ${JSON.stringify(r.target)} has no size ${JSON.stringify(r.part)} (${sizes.map((s) => JSON.stringify(s)).join(", ")})`, near ? `did you mean ${JSON.stringify(near)}? Or add the size to ${own ? `containers.${r.target}.sizes` : "containers.$sizes"}` : `use one of its sizes, or add ${JSON.stringify(r.part)} to ${own ? `containers.${r.target}.sizes` : "containers.$sizes"}`, [{ path: `containers.${r.target}` }]));
    }
  }

  // ---- the note: one per build, every implied entry (Q595)
  const cap = (uses: string[]): { path: string }[] => uses.slice(0, MAX_SOURCES).map((path) => ({ path }));
  const more = (uses: string[]): string => (uses.length > MAX_SOURCES ? `; and ${uses.length - MAX_SOURCES} more uses` : "");
  const modeUses: Record<string, string[]> = {};
  const labels: string[] = [];
  const sources: { path: string }[] = [];
  for (const n of Object.keys(impliedModes)) {
    if (writtenModes[n] !== undefined || mixed.has(n)) continue; // a written entry is declared: nothing is implied to note
    const uses = unique(usesOf(n).map((u) => text(u.path)));
    modeUses[n] = uses;
    const vs = impliedModes[n]!;
    labels.push(`${n} (${vs.includes(true) ? "on/off" : vs.join(", ")}${more(uses)})`);
    sources.push(...cap(uses));
  }
  const bpUseText = implied.breakpoints ? unique(bpUses.map((u) => text(u.path))) : undefined;
  if (labels.length > 0 || bpUseText) {
    implied.uses = { modes: modeUses, ...(bpUseText && { breakpoints: bpUseText }) };
    const both = labels.length > 0 && bpUseText !== undefined;
    const parts = [
      ...(labels.length > 0 ? [`modes ${labels.join(", ")}`] : []),
      ...(bpUseText ? [`breakpoints: standard set (${Object.entries(STANDARD_BREAKPOINTS).map(([k, v]) => `${k} ${v}`).join(", ")})${more(bpUseText)}`] : []),
    ];
    messages.push(msg("build.implied", "", `implied: ${parts.join("; ")}`, `declare ${both ? "them in modes / breakpoints" : labels.length > 0 ? "them in modes" : "it in breakpoints"} to change ${both || labels.length > 1 ? "them" : "it"}`, [...sources, ...cap(bpUseText ?? [])]));
  }

  return { implied, messages };
}

/** The registry in full: the implied entries under the written ones, built into the `Context`. Every message of both passes, in order. */
export function buildRegistry(raw: Raw, options: RegistryOptions): BuiltRegistry {
  const { implied, messages } = impliedRegistry(raw, options);
  const built = buildContext(raw, implied);
  return { ...built, implied, messages: [...messages, ...built.messages] };
}

// report: what a build or check run tells the pretty printer (`pretty.ts`): the rows per theme from the summaries the line form prints too (`index.ts`). No new facts: a row is
// a line of the line form with a label in front. The labels are the instance's (`CSS`, `JSON`) or the file's own name (`Derivations`), never one without a source.
import { basename } from "node:path";
import type { BuildSummary, ClassReport, CssSummary, TrimReport } from "../build.js";
import type { ResolvedConfig, ResolvedTheme } from "../config.js";
import { kB, plural } from "./pretty.js";
import type { Group, Row } from "./pretty.js";
import type { HelperOverrides } from "./project.js";

/** What one theme built: its summary, the files each output produced, and the token types files. */
export interface ThemeFacts {
  theme: ResolvedTheme;
  summary?: BuildSummary;
  /** Every file the theme's folder would hold, by the output that prints it (an adapter instance's name, or `core`). */
  byLabel: Record<string, string[]>;
  /** The token types files of the theme (their names). */
  types: string[];
  /** The text lines of the line form for this theme (padded modes, live trees, brands, islands), as `index.ts` makes them. */
  extra: { padded: string[]; live: string[]; brand: string[]; scope: string[] };
}

const LABELS: Record<string, string> = { css: "CSS", json: "JSON", dtcg: "DTCG", scss: "SCSS", manifest: "Manifest" };
const labelOf = (instance: string): string => LABELS[instance] ?? instance;

/** `theme.css  2.3 kB · 0.6 kB gzip · 0.5 kB brotli · 4 rules` */
function cssText(c: CssSummary, files: string[]): string {
  const sheet = files.filter((f) => f.endsWith(".css")).sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b))[0];
  const parts = [kB(c.raw), ...(c.gzip !== undefined ? [`${kB(c.gzip)} gzip`] : []), ...(c.brotli !== undefined ? [`${kB(c.brotli)} brotli`] : []), plural(c.rules, "rule")];
  return `${sheet === undefined ? "css" : basename(sheet)}  ${parts.join(" · ")}`;
}

/** The text form of an instance's utility classes, with what to cut: the family with the most bytes and how many of its classes carry a prefix. `843 classes, 71.4 kB, 5.7 kB gzip, largest family colors (52.8 kB, 396 of 594 classes prefixed)` */
export function utilitiesText(u: NonNullable<CssSummary["utilities"]>): string {
  const weight = (f: NonNullable<CssSummary["utilities"]>["families"][string]): number => f.plain.raw + f.prefixed.raw;
  const [name, f] = Object.entries(u.families).sort(([a, x], [b, y]) => weight(y) - weight(x) || (a < b ? -1 : 1))[0]!;
  return `${plural(u.classes, "class", "classes")}, ${kB(u.raw)}${u.gzip !== undefined ? `, ${kB(u.gzip)} gzip` : ""}, largest family ${name} (${kB(weight(f))}, ${f.prefixed.classes} of ${plural(f.plain.classes + f.prefixed.classes, "class", "classes")} prefixed)`;
}

/** The floor in the line form's words, as a sentence a newcomer reads: `works in Chrome 111 · Safari 15.4 (range media) · Firefox 113`. */
function floorText(f: NonNullable<BuildSummary["floor"]>): string {
  const one = (name: string, b: "chrome" | "safari" | "firefox"): string => `${name} ${f[b]}${f.by[b] === "base" ? "" : ` (${f.by[b]})`}`;
  return `works in ${one("Chrome", "chrome")} · ${one("Safari", "safari")} · ${one("Firefox", "firefox")}`;
}

/** The rows of one theme: its outputs (a size line for a CSS sheet, a file count for the others), the browser floor, the token types, the derivations module, then the extra facts. */
export function themeRows(rc: ResolvedConfig, f: ThemeFacts): Row[] {
  const rows: Row[] = [];
  const s = f.summary;
  const css = s?.css ?? [];
  let floored = false;
  for (const a of rc.adapters) {
    const files = f.byLabel[a.name];
    if (files === undefined || files.length === 0 || !a.themes.includes(f.theme.name)) continue;
    const c = css.find((x) => x.instance === a.name);
    rows.push({ mark: "ok", label: labelOf(a.name), text: c !== undefined ? cssText(c, files) : plural(files.length, "file") });
    if (c?.utilities !== undefined) rows.push({ label: "Utilities", text: utilitiesText(c.utilities) });
    if (c !== undefined && !floored && s?.floor !== undefined) {
      rows.push({ label: "Browsers", text: floorText(s.floor), dim: true });
      floored = true;
    }
    const cut = s?.trimmed?.find((x) => x.instance === a.name && x.tokens.length > 0);
    const some = s?.classes?.find((x) => x.instance === a.name && countsClasses(x));
    if (some !== undefined) rows.push({ label: "Classes", text: classText(some).replace(/^.*?utility classes: /, ""), dim: true });
    if (cut !== undefined) rows.push({ label: "Tokens", text: trimText(cut).replace(/^(?:\S+ )?tokens: /, ""), dim: true });
  }
  if (f.types.length > 0) rows.push({ mark: "ok", label: "Types", text: f.types.join(", ") });
  const d = s?.derivations;
  if (d !== undefined) rows.push({ mark: "ok", label: "Derivations", text: `${d.file.replace(/^[^/]+\//, "")}  ${kB(d.raw)}${d.gzip === undefined ? "" : ` · ${kB(d.gzip)} gzip`}` });
  const add = (label: string, lines: string[]): void => void rows.push(...lines.map((text) => ({ label, text })));
  add("Padded", f.extra.padded);
  add("Live", f.extra.live);
  add("Brand", f.extra.brand);
  add("Island", f.extra.scope);
  return rows;
}

/** Where a theme's output is read from and goes to, for a heading: `theme.ts → ./refract`. */
export function whereOf(t: ResolvedTheme, arrow: string): string {
  const source = typeof t.theme === "string" ? t.theme.replace(/^\.\//, "") : "(object)";
  const out = t.packageDir ?? t.out;
  return out === undefined ? source : `${source} ${arrow} ${out}`;
}

/** One group per theme with something to show; a single theme has no heading (the header carries its folder). */
export function groupsOf(rc: ResolvedConfig, facts: ThemeFacts[], arrow: string): { headline: string; groups: Group[]; multiTheme: boolean } {
  const multiTheme = facts.length > 1;
  const groups = facts.map((f) => ({ ...(multiTheme && { title: f.theme.name, where: whereOf(f.theme, arrow) }), rows: themeRows(rc, f) }));
  return { headline: multiTheme ? `${facts.length} themes` : facts[0] === undefined ? "" : whereOf(facts[0].theme, arrow), groups, multiTheme };
}

/** `check --list=utilities`: which families the component helpers carry override code for, each with one place that caused it. */
export const overridesText = (o: HelperOverrides): string =>
  `override code in the component helpers: ${"all" in o ? "every family, since every class prints" : o.families.length === 0 ? "none, since no file overrides a property of a listed family" : o.families.map((x) => `${x.family} (${x.cause})`).join(", ")}`;

/** Whether an instance's classes have a line: some print and others don't, or all print and the line says why. Who uses none is told nothing. */
export const countsClasses = (c: ClassReport): boolean => (c.kept > 0 && c.kept < c.total) || c.noneIn !== undefined;

/** The one line of an instance's utility classes: `utility classes: 12 of 843 printed (831 in no scanned file; tokens: "all" prints them, utilities.keep names some)`, or that all printed because no file uses the theme. */
export const classText = (c: ClassReport): string =>
  `${c.instance === "css" ? "" : `${c.instance} `}utility classes: ${c.noneIn === undefined ? `${c.kept} of ${c.total} printed (${c.total - c.kept} in no scanned file; tokens: "all" prints them, utilities.keep names some)` : `all ${c.total} printed (no class, variable or import of the theme in the ${c.noneIn === 1 ? "one file" : `${c.noneIn} files`} read; if the app is in another folder, name its files in content)`}`;

/** The one line for an instance that left tokens out: `tokens: 2 of 5 printed (3 unread; content scan: walk, 3 files; tokens: "all" keeps them, tokens: { keep } keeps some; refract check --list=trimmed names them)`. The instance is named when it is not `css`; `scan` is where the scan read from, when the caller has it. */
export const trimText = (t: TrimReport, scan = ""): string =>
  `${t.instance === "css" ? "" : `${t.instance} `}tokens: ${t.kept} of ${t.total} printed (${t.tokens.length} unread; ${scan === "" ? "" : `${scan}; `}tokens: "all" keeps them, tokens: { keep } keeps some; refract check --list=trimmed names them)`;

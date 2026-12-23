// `migrate-report.md` (step 203 §3, Q1113; step 215a): the summary line, then the sections in order, an empty one left out. Items sort by 0.2 path, then kind, then text; the table rows by their own
// keys. The same input gives the same bytes (no date, no machine path, no locale).
import { byText } from "./path.js";
import type { ColourChange, Dropped, ItemKind, ReportItem } from "./types.js";

type Section = "decisions" | "guesses" | "renames" | "calls" | "unbuilt" | "done";
const SECTION_OF: Record<ItemKind, Section> = {
  overlap: "decisions",
  "changed-winner": "decisions",
  "two-parts": "decisions",
  "two-ancestors": "decisions",
  "ambiguous-ref": "decisions",
  "moded-no-base": "decisions",
  "no-curve": "decisions",
  utility: "decisions",
  adapter: "decisions",
  "scoped-rules": "unbuilt",
  check: "decisions",
  "axis-guess": "guesses",
  rename: "renames",
  "call-site": "calls",
  unmigrated: "unbuilt",
  dropped: "decisions",
  "colour-unmeasured": "decisions",
  "harmony-ladder": "decisions",
  config: "decisions",
  done: "done",
};
export const sectionOf = (kind: ItemKind): Section => SECTION_OF[kind];

export interface ReportInput {
  /** The 0.1 theme's file, as the author named it. */
  file?: string;
  items: readonly ReportItem[];
  colours?: readonly ColourChange[];
  /** Mechanical rewrites by kind. */
  rewrites?: Readonly<Record<string, number>>;
  deltaE: number;
  /** The 0.1 named tones nothing reads. */
  dropped?: readonly Dropped[];
  /** Whether 0.1's generated shades followed a mode's seed, and why that was assumed. */
  shades?: string;
  /** The lines of "Next steps" (a migrated build config): plain lines, no checkboxes. */
  next?: readonly string[];
  /** The line that leads a theme with utilities: 0.2.0 prints none of its classes yet (step 222b). */
  headline?: string;
  /** The theme's 0.1 colour utility classes read the dropped tones (they are listed under utilities.colors). */
  tonesReadByUtilities?: boolean;
}

/** The text without its final full stop (the line adds its own); a `?` or `!` stays and takes none. */
const stop = (s: string): string => s.replace(/[.\s]+$/, "");
const end = (s: string): string => (/[?!]$/.test(s) ? s : `${s}.`);
const sorted = (items: readonly ReportItem[]): ReportItem[] => [...items].sort((a, b) => byText(a.path, b.path) || byText(a.kind, b.kind) || byText(a.what, b.what));
const under = (path: string, base: string): boolean => path === base || path.startsWith(`${base}.`) || path.startsWith(`${base}[`);

/** The section of an item. A `check` error at or under a path that still holds 0.1 grammar (an `unmigrated` key) is "not built yet", not a decision (Q1197). */
function sectionFor(i: ReportItem, unbuilt: readonly string[]): Section {
  const s = SECTION_OF[i.kind];
  if (s === undefined) throw new Error(`unknown report item kind ${JSON.stringify(i.kind)}`);
  // an item whose fix is "none" asks nothing of the author: it is information, not a decision
  if (/^none\b/i.test(i.fix.trim()) && s === "decisions") return "done";
  return i.kind === "check" && unbuilt.some((b) => under(i.path, b)) ? "unbuilt" : s;
}
const ORDER: readonly Section[] = ["decisions", "guesses", "done", "renames", "calls", "unbuilt"];
const unbuiltPaths = (items: readonly ReportItem[]): string[] => items.filter((i) => i.kind === "unmigrated").map((i) => i.path);

/** The items in the order the report prints them (and `--json` lists them): by section, then 0.2 path, kind and text. */
export function orderItems(items: readonly ReportItem[]): ReportItem[] {
  const unbuilt = unbuiltPaths(items);
  const by = (s: Section): ReportItem[] => sorted(items.filter((i) => sectionFor(i, unbuilt) === s));
  return ORDER.flatMap(by);
}
const where = (i: ReportItem): string => (i.source.file === undefined ? "" : ` (${i.source.file}${i.source.line === undefined ? "" : `:${i.source.line}`})`);
/** The item as a task line the author ticks, its entries indented under it. */
export function itemLines(i: ReportItem): string[] {
  return [`- [ ] ${i.kind}: ${i.path}${where(i)} — ${end(stop(i.what))} Fix: ${end(stop(i.fix))}`, ...i.entries.map((e) => `  - ${e}`)];
}
const threshold = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
const cell = (s: string): string => s.replace(/\|/g, "\\|");

export function renderReport(r: ReportInput): string {
  const unbuiltAt = unbuiltPaths(r.items);
  const by = (s: Section): ReportItem[] => sorted(r.items.filter((i) => sectionFor(i, unbuiltAt) === s));
  const colours = [...(r.colours ?? [])].sort((a, b) => b.deltaE - a.deltaE || byText(a.token, b.token) || byText(a.cell, b.cell));
  const rewrites = Object.entries(r.rewrites ?? {})
    .filter(([, n]) => n > 0)
    .sort(([a], [b]) => byText(a, b));
  const total = rewrites.reduce((n, [, c]) => n + c, 0);
  const decisions = by("decisions");
  const guesses = by("guesses");
  const renames = by("renames");
  const calls = by("calls");
  const unbuilt = by("unbuilt");
  const done = by("done");

  const out: string[] = [`# migrate report: ${r.file ?? "theme"} (0.1 → 0.2)`, ""];
  const summary = [`${decisions.length} decisions to make`, `${guesses.length} guesses to review`, `${colours.length} colour changes`, `${renames.length} renames`, `${calls.length} call sites`];
  if (done.length > 0) summary.push(`${done.length} done`);
  if (unbuilt.length > 0) summary.push(`${unbuilt.length} not built yet`);
  summary.push(`mechanical: ${total} rewrites`);
  if (r.headline !== undefined) out.push(r.headline, "");
  out.push(summary.join(" · "), "");
  if (r.shades !== undefined) out.push(`shades follow modes: ${r.shades}`, "");
  const list = (title: string, items: ReportItem[]): void => {
    if (items.length === 0) return;
    out.push(`## ${title}`, "", ...items.flatMap(itemLines), "");
  };
  list("Decisions to make", decisions);
  list("Guesses to review (drafted axis map)", guesses);
  if (colours.length > 0) {
    out.push(`## Colour changes (ΔE > ${threshold(r.deltaE)})`, "", "0.1 kept each of these colours at its default-mode value when a mode changed its seed; 0.2 derives it from the mode's seed.", "");
    out.push("| token | cell | 0.1 | 0.2 | ΔE | pin the 0.1 colour at |", "| --- | --- | --- | --- | --- | --- |");
    for (const c of colours) out.push(`| ${cell(c.token)} | ${cell(c.cell)} | ${cell(c.from)} | ${cell(c.to)} | ${c.deltaE.toFixed(2)} | ${cell(c.pin ?? "")} |`);
    out.push("", "Fix: to keep the 0.1 colour, write it at the cell named in the last column (a literal there stays as written).", "");
  }
  if (done.length > 0) {
    out.push("## Done, nothing to do", "");
    for (const i of done) out.push(`- ${end(stop(i.what))}${i.fix === "" ? "" : ` ${end(stop(i.fix))}`}`, ...i.entries.map((e) => `  - ${e}`));
    out.push("");
  }
  list("Renames", renames);
  list("Call sites to update by hand", calls);
  list("Not built yet", unbuilt);
  const dropped = [...(r.dropped ?? [])].sort((a, b) => byText(a.token, b.token));
  if (dropped.length > 0) {
    out.push("## Dropped", "", `0.2 generates nothing unless asked: these 0.1 named tones are not written because nothing in the theme's tokens, parts or elements reads them${r.tonesReadByUtilities === true ? ", only 0.1's colour utility classes did (they are listed under utilities.colors, and 0.2 has no class for them)" : ""}. Anything outside the theme that reads their CSS variable loses it; write them again with --keep-tones, or by hand.`, "");
    for (const d of dropped) out.push(`- ${d.token}: ${d.names.join(", ")}`);
    out.push("");
  }
  if (rewrites.length > 0) {
    out.push("## Mechanical rewrites", "", "| rewrite | count |", "| --- | --- |");
    for (const [kind, n] of rewrites) out.push(`| ${cell(kind)} | ${n} |`);
    out.push("");
  }
  if (r.next !== undefined && r.next.length > 0) out.push("## Next steps", "", ...r.next.map((l) => `- ${l}`), "");
  while (out[out.length - 1] === "") out.pop();
  return `${out.join("\n")}\n`;
}

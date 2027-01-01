// `migrate-report.md` (step 203 §3, Q1113; step 215a): the summary line, then the sections in order, an empty one left out. Items sort by 0.2 path, then kind, then text; the table rows by their own
// keys. The same input gives the same bytes (no date, no machine path, no locale).
import { byText } from "./path.js";
import type { CoverageRow } from "./coverage.js";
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
  "scoped-rules": "decisions",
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
  /** The line that leads a theme with utilities: how many of 0.1's classes it has, and what the markup needs. */
  headline?: string;
  /** The theme's 0.1 colour utility classes read the dropped tones (they are listed under utilities.colors). */
  tonesReadByUtilities?: boolean;
  /** The command that scans a Sass project's stylesheets: said when nothing was scanned. */
  sassScan?: string;
  /** A styled-components project: the scanned files are read as text, and the report says so. */
  readAsText?: boolean;
  /** What the call-site scan read (`--scan`, or the targets' `content`); `undefined` says nothing, and `false` is a run that scanned nothing: the report says to pass `--scan`. */
  scan?: { files: number; hits: number; empty?: readonly string[] } | false;
  /** The closing table of the 0.1 abilities the input used. */
  coverage?: readonly CoverageRow[];
}

/** The text without its final full stop (the line adds its own); a `?` or `!` stays and takes none. */
const stop = (s: string): string => s.replace(/[.\s]+$/, "");
const end = (s: string): string => (/[?!]$/.test(s) ? s : `${s}.`);
/** By 0.2 path, kind and text; the matches of a scan by row, then by file and line (numerically), so the list reads in the order of the files. */
const sorted = (items: readonly ReportItem[]): ReportItem[] =>
  [...items].sort((a, b) => byText(a.path, b.path) || byText(a.kind, b.kind) || (a.path.startsWith("calls.") ? byText(a.what, b.what) || byText(a.source.file ?? "", b.source.file ?? "") || (a.source.line ?? 0) - (b.source.line ?? 0) : byText(a.what, b.what)));
const under = (path: string, base: string): boolean => path === base || path.startsWith(`${base}.`) || path.startsWith(`${base}[`);

/** The section of an item. A `check` error at or under a path that still holds 0.1 grammar (an `unmigrated` key) is "not built yet", not a decision. */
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
  return renderReportParts(r).text;
}

/** The report and its summary line (the one the CLI prints under `wrote ...`), so no caller finds the line by its position in the text. */
export function renderReportParts(r: ReportInput): { text: string; summary: string } {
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
  const summaryLine = summary.join(" · ");
  out.push(summaryLine, "");
  if (r.scan === false) out.push(r.sassScan === undefined ? "call sites not scanned: pass --scan" : `call sites not scanned: run \`${r.sassScan}\` for the line of each Sass variable, import, @extend and media query (--force replaces the files this run wrote)`, "");
  else if (r.scan !== undefined) {
    const others = calls.length - r.scan.hits;
    out.push(`call sites scanned: ${r.scan.files} ${r.scan.files === 1 ? "file" : "files"}, ${r.scan.hits} ${r.scan.hits === 1 ? "match" : "matches"}${(r.scan.empty ?? []).length > 0 ? `; no file matched ${(r.scan.empty ?? []).map((g) => JSON.stringify(g)).join(", ")}` : ""}`);
    if (calls.length > 0) out.push(`(the ${calls.length} call sites counted above are those ${r.scan.hits} matches${others > 0 ? ` and ${others} more in the same section (each distinct class found in the files is one item, listed with its places; the config and package.json raise their own)` : ""})`);
    if (r.readAsText === true) out.push("The files are read as text, so a usage can be missed: type-check the app after the move (in a JavaScript project: open each file listed).");
    out.push("");
  }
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
  if (calls.length > 0) {
    out.push("## Call sites to update by hand", "");
    // a match of the scan is printed under its row's words, which are printed once; each line has the file and line, the code, and what this match says when it differs from the row's words
    const groups = new Map<string, ReportItem[]>();
    for (const i of calls) if (i.snippet !== undefined && i.group !== undefined) groups.set(i.path, [...(groups.get(i.path) ?? []), i]);
    for (const [, g] of [...groups].sort((x, y) => byText(x[0], y[0]))) {
      const row = g[0]!.group!;
      out.push(`### ${row.was}`, "", `In 0.2: ${end(stop(row.now))} Fix: ${end(stop(g[0]!.fix))}`, "");
      for (const i of [...g].sort((x, y) => byText(x.source.file ?? "", y.source.file ?? "") || (x.source.line ?? 0) - (y.source.line ?? 0))) out.push(`- [ ] ${i.source.file ?? ""}${i.source.line === undefined ? "" : `:${i.source.line}`} — \`${i.snippet}\`${i.detail === undefined ? "" : ` — ${i.detail}`}`);
      out.push("");
    }
    const rest = calls.filter((i) => !(i.snippet !== undefined && i.group !== undefined));
    // the items of no file of their own, under a heading each, so none reads as part of the group above it
    const heading = (i: ReportItem): string => (/^(?:classes|markers)(?:\.|$)/.test(i.path) ? "0.1 classes" : /^variables(?:\.|$)/.test(i.path) ? "0.1 variables" : i.path === "sass.old-names" ? "Keeping the old Sass names" : "Other call sites");
    for (const title of ["0.1 classes", "0.1 variables", "Keeping the old Sass names", "Other call sites"]) {
      const of = rest.filter((i) => heading(i) === title);
      if (of.length === 0) continue;
      out.push(`### ${title}`, "");
      const ns = title === "0.1 variables" ? of.map((i) => /`([\w-]+)\.value\("/.exec(i.what)?.[1]).find((x) => x !== undefined) : undefined;
      if (ns !== undefined) out.push(`\`value()\` does not follow modes; use \`${ns}.$x\` where the value should. A value() in rem (a font size) does not add to px in Sass: it stops with "incompatible units", and calc() takes it; compared with a px value (\`==\`) it is never equal, with no error.`, "");
      out.push(...of.flatMap(itemLines), "");
    }
  }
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
  if (r.coverage !== undefined && r.coverage.length > 0) {
    const paths = (p: readonly string[]): string => `${p.length}): ${p.slice(0, 4).join(", ")}${p.length > 4 ? ` and ${p.length - 4} more` : ""}`;
    out.push("## What was converted", "", "What the run did, by what the input used. Each row names its unit; a count is of what was written, not of what the input held. Cut means 0.2 has no form for it; not built yet means migrate copies the key as it was (or the config entry is written commented out) and lists it.", "", "| what | unit | result |", "| --- | --- | --- |");
    for (const c of r.coverage) out.push(`| ${cell(c.ability)} | ${cell(c.unit)} | ${cell([...(c.converted > 0 ? [`${c.verb} (${c.converted})`] : []), ...(c.cut.length > 0 ? [`cut (${paths(c.cut)}`] : []), ...(c.unbuilt.length > 0 ? [`not built yet (${paths(c.unbuilt)}`] : []), ...(c.note === undefined ? [] : [c.note])].join("; "))} |`);
    out.push("");
  }
  while (out[out.length - 1] === "") out.pop();
  return { text: `${out.join("\n")}\n`, summary: summaryLine };
}

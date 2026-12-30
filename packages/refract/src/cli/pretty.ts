// pretty: the terminal form of `build`, `check` and `watch` output (step 277, review R30). A second rendering of the same messages and the same summary the line form prints
// (`index.ts`, `formatMessage`): nothing here changes what a diagnostic says, only how a terminal shows it. Pure functions: the clock, the width, the colour and the symbol set come in
// as arguments (`Style`), so a test snapshots every case without a terminal.
//
// Rules decided here (the spec's "Review changes", the review `2026-12-26-277-cli-output-design.md`):
//  - two forms. The line form is today's text, byte for byte, when stdout or stderr is not a TTY (and `--json` is off); the pretty form is this module. `detectStyle` is the one switch.
//  - colour is a second switch inside the pretty form: `NO_COLOR` (non-empty) > `FORCE_COLOR` (not `0` / `false`) > `TERM=dumb` > a TTY. `FORCE_COLOR` also turns the pretty form on without a TTY.
//  - every state has a symbol AND a word; colour is never the only signal. Dim is SGR 2; only the 16 colours are used (`util.styleText`, no colour library). Unicode symbols have an ASCII set
//    (`✓`→`ok`, `✗`→`x`, `▲`→`!`, `●`→`i`, `→`→`->`), picked once, for `TERM=linux` and the legacy Windows console.
//  - a locator is `file[:line[:col]]` where the message carries them; a path of "" prints no path (the code takes its place); nothing is guessed. The full code, problem and fix are printed, wrapped.
//  - order on a run: warnings, notes, errors, then the closing line: the errors and the verdict sit next to the prompt. Errors are never capped; notes are (a run's `refract check` lists all).
//  - width: wrap at min(columns, 100), never under 40 (fallback 100); hanging indent; a path, a `file:line:col`, a code and a backticked command are never broken (a long one overflows).
import { styleText } from "node:util";
import type { Message } from "../config.js";

/** How a run prints: set once from the environment. */
export interface Style {
  color: boolean;
  unicode: boolean;
  /** The wrap width (already clamped). */
  width: number;
}

/** What the form depends on: the bin passes the process's, a test passes its own. */
export interface Detect {
  /** Both stdout and stderr are terminals. */
  isTTY?: boolean;
  env?: Record<string, string | undefined>;
  columns?: number;
  platform?: string;
}

/** `undefined` is the line form. Colour: NO_COLOR > FORCE_COLOR (`0` and `false` turn it off, as in Node) > TERM=dumb > TTY. `FORCE_COLOR` other than `0`/`false` also asks for the pretty form without a terminal. */
export function detectStyle(d: Detect): Style | undefined {
  const env = d.env ?? {};
  const force = env["FORCE_COLOR"];
  const forceOff = force === "0" || force === "false";
  const forced = force !== undefined && !forceOff;
  if (d.isTTY !== true && !forced) return undefined;
  const color = (env["NO_COLOR"] ?? "") !== "" ? false : force !== undefined ? !forceOff : env["TERM"] === "dumb" ? false : d.isTTY === true;
  const term = env["TERM"] ?? "";
  const legacyWindows = d.platform === "win32" && env["WT_SESSION"] === undefined && env["TERM_PROGRAM"] !== "vscode" && env["ConEmuTask"] === undefined && !term.startsWith("xterm");
  const unicode = !(term === "linux" || legacyWindows);
  const cols = d.columns !== undefined && d.columns > 0 ? d.columns : Number(env["COLUMNS"]) > 0 ? Number(env["COLUMNS"]) : 100;
  return { color, unicode, width: Math.max(40, Math.min(cols, 100)) };
}

type Paint = "dim" | "bold" | "red" | "yellow" | "green" | "cyan";
const paint = (s: Style, kind: Paint | Paint[], text: string): string => (s.color && text !== "" ? styleText(kind, text, { validateStream: false }) : text);

// the symbols with an ASCII form: the marks and the arrow. `·` and `…` are Latin-1 and Unicode punctuation every console shows, so they stay as they are.
const SYMBOLS = {
  ok: ["✓", "ok"],
  fail: ["✗", "x"],
  warn: ["▲", "!"],
  note: ["●", "i"],
  arrow: ["→", "->"],
} as const;
type Symbol = keyof typeof SYMBOLS;
const sym = (s: Style, k: Symbol): string => SYMBOLS[k][s.unicode ? 0 : 1];
const DOT = " · ";
const MARK_COLOUR: Record<"ok" | "fail" | "warn" | "note", Paint> = { ok: "green", fail: "red", warn: "yellow", note: "cyan" };
const markWidth = (s: Style): number => (s.unicode ? 1 : 2);
/** A mark, padded to the widest the symbol set has, so the columns after it line up. */
const mark = (s: Style, k: keyof typeof MARK_COLOUR | undefined): string => {
  if (k === undefined) return " ".repeat(markWidth(s));
  const t = sym(s, k);
  return paint(s, MARK_COLOUR[k], t) + " ".repeat(markWidth(s) - t.length);
};

export const plural = (n: number, w: string, many = `${w}s`): string => `${n} ${n === 1 ? w : many}`;
export const kB = (n: number): string => `${(n / 1000).toFixed(1)} kB`;

/** Splits on spaces, but a backticked span stays one word. */
function words(text: string): string[] {
  const out: string[] = [];
  let cur = "";
  let tick = false;
  for (const ch of text) {
    if (ch === "`") tick = !tick;
    if (ch === " " && !tick) {
      if (cur !== "") out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur !== "") out.push(cur);
  return out;
}
/** Wraps plain text at `width` columns (a word longer than the width overflows). */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const w of words(text)) {
    if (cur === "") cur = w;
    else if (cur.length + 1 + w.length <= width) cur += ` ${w}`;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines.length === 0 ? [""] : lines;
}

/** A part of a line: its plain text (the width is measured on it), how it is painted, and what joins it to the part before (default ` · `). */
interface Part {
  t: string;
  p?: Paint | Paint[];
  glue?: string;
}
/**
 * Joins parts into lines no wider than `width`. The first line starts after a prefix of `prefixLen` visible columns (the caller adds the prefix); a line that would overflow starts a new one
 * indented by `indent` spaces. A part is never split, so a path or a command stays whole (and overflows when it is wider than the line).
 */
function fit(s: Style, parts: Part[], prefixLen: number, indent: number, width: number): string[] {
  const lines: string[] = [];
  let cur = "";
  let len = prefixLen;
  let fresh = true;
  for (const part of parts) {
    const glue = fresh ? "" : (part.glue ?? DOT);
    if (!fresh && len + glue.length + part.t.length > width) {
      lines.push(cur);
      cur = " ".repeat(indent) + (part.p === undefined ? part.t : paint(s, part.p, part.t));
      len = indent + part.t.length;
      continue;
    }
    cur += glue + (part.p === undefined ? part.t : paint(s, part.p, part.t));
    len += glue.length + part.t.length;
    fresh = false;
  }
  lines.push(cur);
  return lines;
}

/** One chunk of output and the stream it belongs to (diagnostics to stderr, the rest to stdout; one terminal, so the order holds). */
export interface Chunk {
  to: "out" | "err";
  text: string;
}

/** The counts the closing line and the headings show. `config.no-config` is not counted (it is a fact of the header). */
export interface Counts {
  error: number;
  warning: number;
  note: number;
}
export const countMessages = (ms: readonly Message[]): Counts => ({
  error: ms.filter((m) => m.level === "error").length,
  warning: ms.filter((m) => m.level === "warning").length,
  note: ms.filter((m) => m.level === "note").length,
});

/** `line` or `line:col`, as far as the message has them. */
const position = (m: Message): string => (m.line === undefined ? "" : `${m.line}${m.col !== undefined ? `:${m.col}` : ""}`);
/** The file line of a diagnostic: `file`, `file:line` or `file:line:col`. */
const where = (m: Message): string => (m.file === undefined ? "" : `${m.file}${position(m) === "" ? "" : `:${position(m)}`}`);

interface BlockOpts {
  /** The file is a heading above: the block shows only the position. */
  headed: boolean;
  /** The block names its theme. */
  theme: boolean;
}
/** At most three `also` sources, then `and N more`. */
const fromLine = (m: Message): string | undefined => {
  const all = (m.sources ?? []).map((x) => (x.path === "" ? "(root)" : x.path) + (x.theme !== undefined ? ` in ${x.theme}` : ""));
  // a problem that already names the first source (the mapped colours) needs no list of them again
  if (all.length === 0 || (m.sources?.[0]?.path !== undefined && m.sources[0].path !== "" && m.problem.includes(m.sources[0].path))) return undefined;
  return all.slice(0, 3).join(", ") + (all.length > 3 ? ` and ${all.length - 3} more` : "");
};
/** The problem, the `from` line and the fix, wrapped under `body`; `from` and `fix` share one label width. */
function textLines(s: Style, m: Message, body: string): string[] {
  const out: string[] = [];
  for (const l of wrap(m.problem, s.width - body.length)) out.push(body + l);
  const labelled = (label: string, text: string): void => {
    for (const [i, l] of wrap(text, s.width - body.length - 6).entries()) out.push(`${body}${i === 0 ? paint(s, "dim", label.padEnd(6)) : "      "}${l}`);
  };
  const from = fromLine(m);
  if (from !== undefined) labelled("from", from);
  if (m.fix !== undefined) labelled("fix", m.fix);
  return out;
}

/** An error or a warning: the mark, the bold path and the dim code; the file line; the problem; the fix. */
function problemBlock(s: Style, m: Message, o: BlockOpts, indent: number): string[] {
  const pad = " ".repeat(indent);
  const kind = m.level === "error" ? "fail" : "warn";
  const head = `${pad}${mark(s, kind)} ${m.path === "" ? paint(s, "bold", m.code) : `${paint(s, "bold", m.path)}   ${paint(s, "dim", m.code)}`}`;
  const body = " ".repeat(indent + markWidth(s) + 1);
  const out = [head];
  const place = o.headed ? position(m) : where(m);
  const theme = o.theme && m.theme !== undefined ? paint(s, "dim", `${place === "" ? "" : `${DOT.trim()} `}theme ${m.theme}`) : "";
  if (place !== "" || theme !== "") out.push(`${body}${paint(s, "cyan", place)}${place !== "" && theme !== "" ? "  " : ""}${theme}`);
  out.push(...textLines(s, m, body));
  return out;
}
/** A note: the dim code, then the path and file; the problem and the fix, wrapped. */
function noteBlock(s: Style, m: Message, o: BlockOpts, indent: number): string[] {
  const pad = " ".repeat(indent);
  const place = o.headed ? position(m) : where(m);
  const theme = o.theme && m.theme !== undefined ? `theme ${m.theme}` : "";
  const tail = [m.path, place, theme].filter((x) => x !== "").join(DOT);
  return [`${pad}${paint(s, "dim", m.code)}${tail === "" ? "" : `   ${tail}`}`, ...textLines(s, m, `${pad}  `)];
}

/** How many notes a build lists before `N more`; `check` lists every one. */
export const NOTE_CAP = 5;

/**
 * The messages as blocks: warnings, notes, errors; under a file heading when there is more than one file (in the order the files first appear). Warnings and errors are blocks at `indent`; the notes
 * come with their `● N notes` heading and sit one step further. A theme is named in a block when the run has several and the file heading does not already say it.
 */
export function messageBlocks(s: Style, messages: readonly Message[], o: { multiTheme?: boolean; noteCap?: number | undefined; indent?: number; moreCommand?: string }): { warnings: string[]; notes: string[]; errors: string[] } {
  const indent = o.indent ?? 2;
  const order: string[] = [];
  const themesOf = new Map<string, Set<string>>();
  for (const m of messages) {
    const f = m.file ?? "";
    if (!order.includes(f)) order.push(f);
    if (m.theme !== undefined) themesOf.set(f, (themesOf.get(f) ?? new Set()).add(m.theme));
  }
  const headed = order.length > 1;
  const render = (list: Message[], base: number, one: (m: Message, h: BlockOpts, at: number) => string[]): string[] => {
    const out: string[] = [];
    let last: string | undefined;
    for (const m of list) {
      const f = m.file ?? "";
      if (out.length > 0) out.push("");
      if (headed && f !== last) {
        if (f !== "") out.push(`${" ".repeat(base)}${paint(s, "bold", f)}`);
        last = f;
      }
      const isHeaded = headed && f !== "";
      const theme = o.multiTheme === true && (!isHeaded || (themesOf.get(f)?.size ?? 0) > 1);
      out.push(...one(m, { headed: isHeaded, theme }, isHeaded ? base + 2 : base));
    }
    return out;
  };
  const byFile = (l: Message[]): Message[] => (headed ? [...l].sort((a, b) => order.indexOf(a.file ?? "") - order.indexOf(b.file ?? "")) : l);
  const level = (lv: Message["level"]): Message[] => byFile(messages.filter((m) => m.level === lv));
  const warnings = render(level("warning"), indent, (m, h, at) => problemBlock(s, m, h, at));
  const notes = level("note");
  const shown = o.noteCap === undefined ? notes : notes.slice(0, o.noteCap);
  let noteLines: string[] = [];
  if (notes.length > 0) {
    noteLines = [`${" ".repeat(indent)}${mark(s, "note")} ${paint(s, "bold", plural(notes.length, "note"))}`, ...render(shown, indent + 2, (m, h, at) => noteBlock(s, m, h, at))];
    if (shown.length < notes.length) noteLines.push("", `${" ".repeat(indent + 2)}${paint(s, "dim", `… ${plural(notes.length - shown.length, "more note")}`)}${o.moreCommand === undefined ? "" : ` ${paint(s, "cyan", `${sym(s, "arrow")} ${o.moreCommand}`)}`}`);
  }
  const errors = render(level("error"), indent, (m, h, at) => problemBlock(s, m, h, at));
  return { warnings, notes: noteLines, errors };
}

/** One row of the output list: `✓ CSS  theme.css  2.3 kB ...`. No mark: a plain fact under it (the browser floor, a padded mode). */
export interface Row {
  mark?: "ok" | "warn" | "fail";
  label: string;
  text: string;
  /** The text is a note to the row above: dim. */
  dim?: boolean;
}
/** One theme's rows. `title` and `where` head it when the run has more than one theme. */
export interface Group {
  title?: string;
  where?: string;
  rows: Row[];
  /** Lines printed as they are under the rows (a `--list` section, a `--fix` change). */
  raw?: string[];
}

/** What a build or check run tells the printer; the messages and their counts come from `finish`. */
export interface Report {
  /** `build`, `check`, `build --check`, `export dtcg`. */
  command: string;
  version: string;
  /** `theme.ts → ./refract`, or `2 themes`. */
  headline: string;
  /** A dim fact after the headline (`no config file: defaults`). */
  headNote?: string;
  groups: Group[];
  /** True when more than one theme has output (each group has its own heading). */
  multiTheme: boolean;
  /** The Done line says this first: `wrote 12 files`, `no changes (12 files up to date)`, `checked 12 files`. */
  done: string;
  /** After the time in the Done line: `nothing written`. */
  doneNote?: string;
  /** The Failed line's last part: `nothing written`, `wrote 4 files to ./refract`, `nothing written (--check)`. */
  failedTail: string;
  ms?: number;
  /** The dim hint after Done (`variable names → …`), only when it applies. */
  hint?: string;
  /** The size of each CSS instance's main sheet, in bytes: a watch shows the change since the run before. */
  cssBytes?: Record<string, number>;
  /** Notes beyond this are counted, not listed. */
  noteCap?: number;
  /** The command that lists every note. */
  moreCommand?: string;
  /** Errors shown as warnings by `--soft`. */
  soft?: number;
}

/** The closing line's counts as parts: `0 errors`, `2 warnings`, `3 notes` (warnings and notes only when there are some). */
function countParts(c: Counts, errorFiles?: number): Part[] {
  return [{ t: `${plural(c.error, "error")}${errorFiles !== undefined && errorFiles > 1 ? ` in ${errorFiles} files` : ""}` }, ...(c.warning > 0 ? [{ t: plural(c.warning, "warning") }] : []), ...(c.note > 0 ? [{ t: plural(c.note, "note") }] : [])];
}

/** The header line: `refract 0.2.0 build  theme.ts → ./refract  (no config file: defaults)`. */
function headerLines(s: Style, command: string, version: string, headline: string, headNote?: string): string[] {
  const prefix = `refract ${version} `;
  const lines = fit(s, [{ t: command, p: "bold" }, { t: headline, glue: "  " }, ...(headNote === undefined ? [] : [{ t: headNote, p: "dim" as const, glue: "  " }])], prefix.length, 2, s.width);
  lines[0] = `${paint(s, "bold", "refract")} ${paint(s, "dim", version)} ${lines[0]}`;
  return lines;
}

/** The whole report of a build or check, as chunks. `code` 0 is Done, anything else Failed. */
export function renderReport(s: Style, r: Report, messages: readonly Message[], code: number): Chunk[] {
  const chunks: Chunk[] = [];
  const out = (lines: string[]): void => void chunks.push({ to: "out", text: lines.map((l) => `${l}\n`).join("") });
  const err = (lines: string[]): void => void chunks.push({ to: "err", text: lines.map((l) => `${l}\n`).join("") });
  const counts = countMessages(messages);
  const blank = (): void => out([""]);

  out(headerLines(s, r.command, r.version, r.headline, r.headNote));
  const labelW = Math.max(0, ...r.groups.flatMap((g) => g.rows.map((x) => x.label.length))) + 2;
  const textAt = 2 + markWidth(s) + 1 + labelW;
  for (const g of r.groups) {
    if (g.rows.length === 0 && (g.raw ?? []).length === 0) continue;
    blank();
    if (g.title !== undefined) {
      const w = g.where ?? "";
      if (2 + g.title.length + 2 + w.length <= s.width) out([`  ${paint(s, "bold", g.title)}  ${paint(s, "dim", w)}`.trimEnd()]);
      else {
        // the pair does not fit: the source, then `→ out` under it
        const cut = /^(.*?) (→|->) (.*)$/.exec(w);
        out([`  ${paint(s, "bold", g.title)}  ${paint(s, "dim", cut?.[1] ?? w)}`, ...(cut === null ? [] : [`${" ".repeat(4 + g.title.length)}${paint(s, "dim", `${cut[2]} ${cut[3]}`)}`])]);
      }
    }
    const rows: string[] = [];
    for (const x of g.rows) {
      const lines = x.text.length <= s.width - textAt ? [x.text] : wrap(x.text, s.width - textAt);
      lines.forEach((l, i) => rows.push(`${i === 0 ? `  ${mark(s, x.mark)} ${paint(s, "dim", x.label.padEnd(labelW))}` : " ".repeat(textAt)}${x.dim === true ? paint(s, "dim", l) : l}`.trimEnd()));
    }
    out(rows);
    if ((g.raw ?? []).length > 0) {
      blank();
      out((g.raw ?? []).map((l) => `  ${l}`));
    }
  }

  const blocks = messageBlocks(s, messages, { multiTheme: r.multiTheme, noteCap: r.noteCap, ...(r.moreCommand !== undefined && { moreCommand: r.moreCommand }) });
  if (blocks.warnings.length > 0) {
    blank();
    err(blocks.warnings);
  }
  if (blocks.notes.length > 0) {
    blank();
    err(blocks.notes);
  }
  if (blocks.errors.length > 0) {
    blank();
    err(blocks.errors);
  }

  blank();
  const errorFiles = new Set(messages.filter((m) => m.level === "error").map((m) => m.file ?? "")).size;
  if (code === 0) {
    const soft = r.soft !== undefined && r.soft > 0 ? `(--soft: ${plural(r.soft, "error")} shown as ${r.soft === 1 ? "a warning" : "warnings"})` : undefined;
    const parts: Part[] = [{ t: `${r.done}${r.ms === undefined ? "" : ` in ${r.ms} ms`}` }, ...(r.doneNote === undefined ? [] : [{ t: r.doneNote }]), ...countParts(counts), ...(soft === undefined ? [] : [{ t: soft, glue: " " }])];
    const lines = fit(s, parts, 8, 8, s.width);
    out([`  ${paint(s, ["bold", "green"], "Done")}  ${lines[0]}`, ...lines.slice(1)]);
    if (r.hint !== undefined) out(wrap(r.hint, s.width - 8).map((l) => `        ${paint(s, "dim", l)}`));
  } else {
    const lines = fit(s, [...countParts(counts, errorFiles), { t: r.failedTail }, ...(r.ms === undefined ? [] : [{ t: `${r.ms} ms` }])], 8, 8, s.width);
    out([`  ${paint(s, ["bold", "red"], "Failed")}  ${lines[0]}`, ...lines.slice(1)]);
  }
  return chunks;
}

/** Messages with no report behind them (a usage error, `init`, `import`): the blocks, any text the command printed, and the closing line. */
export function renderMessages(s: Style, messages: readonly Message[], code: number, text?: string): Chunk[] {
  const chunks: Chunk[] = [];
  const counts = countMessages(messages);
  const blocks = messageBlocks(s, messages, {});
  const lines = [...blocks.warnings, ...(blocks.warnings.length > 0 && blocks.notes.length > 0 ? [""] : []), ...blocks.notes, ...(blocks.errors.length > 0 && blocks.warnings.length + blocks.notes.length > 0 ? [""] : []), ...blocks.errors];
  if (text !== undefined && text !== "") chunks.push({ to: "out", text: `${text}\n` });
  if (lines.length > 0) chunks.push({ to: "err", text: `${lines.map((l) => `${l}\n`).join("")}` });
  const parts = [...countParts(counts), ...(code === 2 ? [{ t: "nothing written" }] : [])];
  const fitted = fit(s, parts, 8, 8, s.width);
  const closing = [`  ${code === 0 ? paint(s, ["bold", "green"], "Done") : paint(s, ["bold", "red"], "Failed")}  ${fitted[0]}`, ...fitted.slice(1)];
  chunks.push({ to: "out", text: `${lines.length > 0 || (text ?? "") !== "" ? "\n" : ""}${closing.map((l) => `${l}\n`).join("")}` });
  return chunks;
}

/** What one watch rebuild tells the printer. */
export interface WatchEvent {
  time: Date;
  /** `built` for the first run, else the trigger: `theme.ts changed`, `theme.ts (+2 more) changed`. */
  what: string;
  first: boolean;
  ms: number;
  /** `css 4 files · types 1 file`, or `no changes`; empty when the run did not build. */
  outputs: string;
  /** The first run's `wrote 12 files`. */
  wrote?: string;
  failed: boolean;
  /** An earlier run failed and this one did not. */
  fixed: boolean;
  kept: boolean;
  counts: Counts;
  /** The errors and warnings are printed under the line; the notes only with `listNotes`. */
  messages: readonly Message[];
  /** The notes are listed (the first run's, and again when the set changes) and counted on the line. */
  listNotes: boolean;
  /** The trimmed-tokens lines (`tokens: 2 of 5 printed …`), when they are new or changed: dim, under the line. */
  trimmed?: readonly string[];
  multiTheme: boolean;
}
export const clock = (d: Date): string => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;

/** The header a watch prints before its first line (`build --watch`, `dev`). */
export function renderWatchStart(s: Style, command: string, version: string, headline: string, headNote?: string): Chunk[] {
  return [{ to: "out", text: `${headerLines(s, command, version, headline, headNote).join("\n")}\n\n` }];
}
/** What a watch is watching, once the first build has said which files it read. */
export function renderWatching(s: Style, files: number): Chunk[] {
  return [{ to: "out", text: `${paint(s, "dim", `${" ".repeat(9)} … watching ${plural(files, "file")}`)}\n` }];
}

/** One watch rebuild: `12:04:58 [refract] ✓ theme.ts changed · rebuilt in 92 ms   css 4 files`, then the blocks of its errors and warnings (the notes when their set changed). */
export function renderWatchEvent(s: Style, e: WatchEvent): Chunk[] {
  const state = e.failed ? "fail" : e.counts.warning > 0 ? "warn" : "ok";
  const bits: Part[] = [];
  if (e.first) bits.push({ t: `built in ${e.ms} ms` });
  else bits.push({ t: e.what }, ...(e.fixed ? [{ t: "fixed" }] : []), ...(e.failed ? [] : [{ t: `rebuilt in ${e.ms} ms` }]));
  if (e.failed) bits.push({ t: plural(e.counts.error, "error") }, ...(e.kept ? [{ t: "kept the last output" }] : []));
  else if (e.counts.warning > 0) bits.push({ t: plural(e.counts.warning, "warning") });
  const tail = [e.wrote, e.outputs, e.listNotes && e.counts.note > 0 ? plural(e.counts.note, "note") : undefined].filter((x): x is string => x !== undefined && x !== "");
  const parts: Part[] = [...bits, ...tail.map((t, i) => ({ t, glue: i === 0 ? "   " : DOT }))];
  const prefix = `${clock(e.time)} [refract] `;
  const fitted = fit(s, parts, prefix.length + markWidth(s) + 1, 11, s.width);
  const head = [`${paint(s, "dim", clock(e.time))} ${paint(s, "dim", "[refract]")} ${mark(s, state)} ${fitted[0]}`, ...fitted.slice(1), ...(e.trimmed ?? []).map((t) => `${" ".repeat(11)}${paint(s, "dim", t)}`)];
  const blocks = messageBlocks(s, e.messages, { multiTheme: e.multiTheme, noteCap: e.listNotes ? NOTE_CAP : 0, indent: 11, moreCommand: "refract check" });
  const lines: string[] = [];
  const add = (l: string[]): void => void lines.push(...(l.length > 0 && lines.length > 0 ? ["", ...l] : l));
  add(blocks.warnings);
  if (e.listNotes) add(blocks.notes);
  add(blocks.errors);
  return [{ to: "out", text: `${head.join("\n")}\n` }, ...(lines.length > 0 ? [{ to: "err" as const, text: `${lines.join("\n")}\n\n` }] : [])];
}

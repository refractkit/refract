// `refract audit` (step 195, M1.T8.S6; ADR 0008 decision 3 "Audits", amended by Q1091-Q1093; ADR 0011 decision 8). It loads the project through core's `./node` (`loadProject`: the loader and in-memory build
// `refract check` runs, model-only, nothing written) and reads `checksReport(model)` from `./query`: every text/background pairing of every part in every context it distinguishes, with its WCAG 2 ratio and
// APCA Lc, the colour tokens (and the mode cell) each colour was read from, and the pairings core could not measure.
//
// Decided here (Q1091-Q1093, the user's):
//  - the verdict uses the text's resolved size (`fontSize`, `fontWeight` of the same part and context, read with `resolve`): large text is >= 24px, or >= 18.66px with weight >= 700. WCAG 2: large text needs 3:1,
//    other text 4.5:1. APCA: large text |Lc| 60, other text |Lc| 75. A size core cannot know (no `fontSize`, an `em` or `%` or a computed one) is judged as other text and the problem says "size unknown".
//    There is no "large text only" note: a pairing passes or is a problem. `rem` is read against the model's root size.
//  - a context with the `disabled` state, or `aria-disabled="true"`, is exempt (WCAG 1.4.3): counted in the summary, never a problem, listed only under `--verbose`.
//  - the text form: per theme a header, the summary line (`N pairings in P parts: F problems (C contexts), D disabled exempt, U not measurable`), then one line per problem, worst first: a problem is
//    (text token cell, background token cell, colour pair), `#ffc8c0 on #e03931  2.97:1 (needs 4.5)  text colors.danger.text[theme=dark]  background colors.danger.pressed  — button.root, 24 contexts, e.g. [theme=dark,tone=danger,kind=outline,pressed]`.
//    A colour that is a literal has no token: its raw-theme path is printed instead. The example is the problem's simplest context, the modes first. `--verbose` lists every context under its problem, then the
//    exempt contexts and the pairings that could not be measured.
//  - `--json`: the one envelope (`./envelope.ts`, core's shape: `{ refract, command: "audit", ok, counts, messages, findings, result }`), `result` = `{ themes: [{ theme, built, method, checked, parts, rows, problems, exempt, skipped }] }`: every row as `checks` returns it plus `verdict` (`pass`, `fail` or `exempt`), `needs`, `size` (px or null) and
//    `weight` (or null), the grouped problems, the exempt count and the list of unmeasurable pairings with their reasons. A theme that does not build has `built: false` and no rows; its messages are the envelope's `messages` (every message of the model-only load: the config's and each theme's notes, warnings and errors, each with its `theme`; what an adapter says and what `check` finds in the project are not in it, so `counts` can be lower than `check --json`'s). `ok` is true exactly when the exit code is 0. A usage error has no `result`.
//  - exit 1 when a problem is found, a selected theme has no model, or the project has an error message that is not an adapter's (the audit reads the model, not the printed files); 2 for a usage error, a theme
//    name that is no theme, or a project that cannot start.
import { loadProject } from "@refractkit/core/node";
import { envelope } from "./envelope.js";
import { checksReport, resolve } from "@refractkit/core/query";
import type { ColourCheck, PartContext, Skipped, ThemeModel, Token } from "@refractkit/core/query";

export type Method = "wcag2" | "apca";
export type Verdict = "pass" | "fail" | "exempt";
/** A pairing `checks` returns, with the verdict, the level it needed and the text size it was judged at. */
export type Row = ColourCheck & { readonly verdict: Verdict; readonly needs: number; readonly size: number | null; readonly weight: number | null };
export interface Problem {
  text: string;
  background: string;
  textToken: string;
  backgroundToken: string;
  /** The measure of the worst pairing of the problem: the WCAG 2 ratio, or |Lc|. */
  value: number;
  needs: number;
  sizeUnknown: boolean;
  parts: string[];
  contexts: number;
  example: string;
  /** Every context as `part[context]`, for `--verbose` and `--json`. */
  all: string[];
}
export interface ThemeAudit {
  theme: string;
  /** False for a theme that did not build: it has no rows, and its messages are the envelope's (they carry its `theme`), not in `--json` here. */
  built: boolean;
  method: Method;
  checked: number;
  parts: number;
  rows: Row[];
  problems: Problem[];
  exempt: number;
  skipped: Skipped[];
  /** An island (Q1094): audited on its own model, under its parent. */
  island?: { parent: string; attribute: string };
  /** The error messages of a theme that did not build (the text form prints them; `--json` has them in the envelope's `messages`). */
  messages?: Message[];
}
export interface Message {
  code: string;
  level: string;
  path: string;
  problem: string;
  fix?: string;
  file?: string;
  line?: number;
  col?: number;
  theme?: string;
}
export interface AuditOptions {
  cwd: string;
  stdout: { write(text: string): unknown };
  stderr: { write(text: string): unknown };
}

/** What a pairing needs: WCAG 2 3:1 for large text and 4.5:1 for other text; APCA |Lc| 60 and 75 (Q1091). */
export const LEVELS = { wcag2: { large: 3, normal: 4.5 }, apca: { large: 60, normal: 75 } } as const;
/** Large text: 24px, or 18.66px (14pt) when bold (weight 700). */
export const LARGE = { px: 24, boldPx: 18.66, bold: 700 } as const;

const WEIGHTS: Record<string, number> = { normal: 400, bold: 700 };
interface Look {
  size: number | null;
  weight: number | null;
}
/** The resolved text size of a part in a context, in px (rem against the root size), and its weight; null when core cannot know. */
export function lookOf(model: ThemeModel, part: string, context: PartContext): Look {
  let rs;
  try {
    rs = resolve(model, part, context);
  } catch {
    return { size: null, weight: null };
  }
  const v = (name: string) => rs.find((r) => r.property === name)?.value as { kind: string; value?: unknown; unit?: string } | undefined;
  const fs = v("fontSize");
  const root = (model as { context?: { rootSize?: number } }).context?.rootSize ?? 16;
  const size = fs?.kind === "length" && typeof fs.value === "number" ? (fs.unit === "px" ? fs.value : fs.unit === "rem" ? fs.value * root : null) : null;
  const fw = v("fontWeight");
  const weight = fw?.kind === "number" && typeof fw.value === "number" ? fw.value : typeof fw?.value === "string" ? (WEIGHTS[fw.value] ?? (Number.isFinite(Number(fw.value)) ? Number(fw.value) : null)) : null;
  return { size, weight };
}
/** Whether the text is large: true or false when the size is known, null when it is not (a weight core cannot know counts as not bold). */
export const isLarge = (look: Look): boolean | null => (look.size === null ? null : look.size >= LARGE.px || (look.size >= LARGE.boldPx && (look.weight ?? 0) >= LARGE.bold));

/** Whether the context is a disabled one: the `disabled` state, or `aria-disabled="true"`, on the part or an ancestor. */
export function isDisabled(c: PartContext): boolean {
  const on = (f: { states?: readonly string[]; aria?: Readonly<Record<string, string>> }): boolean => (f.states ?? []).includes("disabled") || f.aria?.["disabled"] === "true";
  return on(c) || (c.ancestors ?? []).some(on);
}

const value = (c: ColourCheck, method: Method): number => (method === "wcag2" ? c.wcag2 : Math.abs(c.apca));

const facts = (o: Readonly<Record<string, string | boolean>> | undefined): string[] => Object.entries(o ?? {}).map(([k, v]) => `${k}=${String(v)}`);
/** The context of a pairing between brackets, modes first (empty at the defaults), then the ancestors other than the part's own root. */
export function contextText(part: string, context: PartContext): string {
  const parts = [
    ...facts(context.modes),
    ...facts(context.axes),
    ...(context.states ?? []),
    ...Object.entries(context.aria ?? {}).map(([k, v]) => `aria-${k}=${v}`),
    ...facts(context.data).map((x) => `data-${x}`),
    ...(context.width !== undefined ? [`width=${context.width}`] : []),
    ...Object.entries(context.containers ?? {}).map(([k, v]) => `container ${k}=${v}`),
    ...(context.env ?? []),
    ...(context.dir !== undefined ? [`dir=${context.dir}`] : []),
    ...(context.pseudo !== undefined ? [context.pseudo] : []),
  ];
  const root = `${part.split(".")[0]}.root`;
  const around = (context.ancestors ?? []).filter((a) => a.part !== root);
  return `${parts.length > 0 ? `[${parts.join(",")}]` : ""}${around.map((a) => `  in ${a.part}`).join("")}`;
}

/** A colour's token cell as printed: `colors.danger.text[theme=dark]`; a literal colour has no token, so its raw-theme path. */
export const tokenText = (token: Token | undefined, source: string): string => (token === undefined ? source : `${token.path}${Object.keys(token.when).length > 0 ? `[${facts(token.when).join(",")}]` : ""}`);

/** The measure as the text form writes it. */
const shown = (n: number, method: Method, signed?: number): string => (method === "wcag2" ? `${n.toFixed(2)}:1` : `Lc ${(signed ?? n).toFixed(1)}`);
const needsText = (n: number, method: Method): string => (method === "wcag2" ? `needs ${n}` : `needs Lc ${n}`);

/** Judges every row of a model. */
export function judgeRows(model: ThemeModel, rows: readonly ColourCheck[], method: Method): Row[] {
  const looks = new Map<string, Look>();
  const look = (c: ColourCheck): Look => {
    const key = `${c.part}\0${JSON.stringify(c.context)}`;
    let l = looks.get(key);
    if (l === undefined) looks.set(key, (l = lookOf(model, c.part, c.context)));
    return l;
  };
  const t = LEVELS[method];
  return rows.map((c) => {
    const v = value(c, method);
    // a pairing that clears the strict level passes at any size: the size is read only for the others
    if (isDisabled(c.context)) return { ...c, verdict: "exempt", needs: v >= t.normal ? t.normal : t.large, size: null, weight: null };
    if (v >= t.normal) return { ...c, verdict: "pass", needs: t.normal, size: null, weight: null };
    const l = look(c);
    const large = isLarge(l);
    return { ...c, verdict: large === true && v >= t.large ? "pass" : "fail", needs: large === true ? t.large : t.normal, size: l.size, weight: l.weight };
  });
}

/** Groups the failing rows by (text token cell, background token cell, colour pair, level): one problem each, worst first. */
export function problemsOf(rows: readonly Row[], method: Method): Problem[] {
  const groups = new Map<string, Problem>();
  for (const r of rows) {
    if (r.verdict !== "fail") continue;
    const textToken = tokenText(r.text.token, r.text.source);
    const backgroundToken = tokenText(r.background.token, r.background.source);
    const unknown = r.size === null;
    const key = JSON.stringify([textToken, backgroundToken, r.text.color, r.background.color, r.needs, unknown]);
    let g = groups.get(key);
    if (g === undefined) groups.set(key, (g = { text: r.text.color, background: r.background.color, textToken, backgroundToken, value: value(r, method), needs: r.needs, sizeUnknown: unknown, parts: [], contexts: 0, example: "", all: [] }));
    g.value = Math.min(g.value, value(r, method));
    if (!g.parts.includes(r.part)) g.parts.push(r.part);
    g.contexts++;
    const text = `${r.part}${contextText(r.part, r.context)}`;
    g.all.push(text);
    if (g.example === "" || text.length < g.example.length) g.example = text;
  }
  return [...groups.values()].sort((a, b) => a.value / a.needs - b.value / b.needs || (a.textToken < b.textToken ? -1 : 1));
}

const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? "" : "s"}`;
/** One error form, core's `formatMessage` (`file:line:col: level[code] path in theme: problem; fix`): the tools do not load core's build layer for one line of text. */
export const problemLine = (m: Message): string =>
  `${m.file !== undefined ? `${m.file}${m.line !== undefined ? `:${m.line}${m.col !== undefined ? `:${m.col}` : ""}` : ""}: ` : ""}${m.level}[${m.code}] ${m.path === "" ? "(root)" : m.path}${m.theme ? ` in ${m.theme}` : ""}: ${m.problem}${m.fix !== undefined && m.fix !== "" ? `; ${m.fix}` : ""}`;

/** One problem as a line. */
export function problemText(p: Problem, method: Method): string {
  const sample = p.example.replace(/^[^[ ]*/, "");
  const pair = `${p.text} on ${p.background}  ${shown(p.value, method)} (${needsText(p.needs, method)}${p.sizeUnknown ? ", size unknown" : ""})`;
  const parts = p.parts.length > 3 ? `${p.parts.slice(0, 3).join(", ")} and ${p.parts.length - 3} more` : p.parts.join(", ");
  return `${pair}  text ${p.textToken}  background ${p.backgroundToken}  — ${parts}, ${plural(p.contexts, "context")}${sample !== "" ? `, e.g. ${sample.trim()}` : ""}`;
}

interface Flags {
  json: boolean;
  apca: boolean;
  verbose: boolean;
  theme?: string;
}
function parse(args: readonly string[]): Flags | string {
  const f: Flags = { json: false, apca: false, verbose: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--json") f.json = true;
    else if (a === "--apca") f.apca = true;
    else if (a === "--verbose") f.verbose = true;
    else if (a === "--theme" || a.startsWith("--theme=")) {
      const v = a === "--theme" ? args[++i] : a.slice("--theme=".length);
      if (v === undefined || v === "" || v.startsWith("-")) return "--theme needs the name of a theme";
      f.theme = v;
    } else return a.startsWith("-") ? `unknown option ${a}` : `unexpected argument ${a}`;
  }
  return f;
}

const USAGE = `usage: refract audit [--apca] [--theme <name>] [--verbose] [--json]

Lists the text/background pairings whose contrast is too low, one line per problem (the two colour tokens and the colour pair), worst first.
WCAG 2 by default: large text (24px, or 18.66px and bold) needs 3:1, other text 4.5:1. With --apca: large text |Lc| 60, other text |Lc| 75.
A text size core cannot know is judged as other text. Disabled contexts are exempt and counted. --verbose lists every context, the exempt ones and the pairings that could not be measured.
Exit 1 when there is a problem, a theme does not build or the project has an error, 2 for a usage error.
`;

/** `refract audit [--apca] [--theme <name>] [--verbose] [--json]`: returns the exit code. */
export async function audit(args: readonly string[], o: AuditOptions): Promise<number> {
  if (args.includes("--help") || args.includes("-h")) {
    o.stdout.write(USAGE);
    return 0;
  }
  const flags = parse(args);
  const json = typeof flags === "string" ? args.includes("--json") : flags.json;
  const ran: { model?: string } = {}; // the core version a built model carries: the one that ran
  const stop = (messages: Message[], code: number): number => {
    if (json) o.stdout.write(`${JSON.stringify(envelope("audit", code, messages, undefined, { ...ran, cwd: o.cwd }))}\n`);
    else for (const m of messages.filter((x) => x.level === "error")) o.stderr.write(`${problemLine(m)}\n`);
    return code;
  };
  if (typeof flags === "string") return stop([{ code: "cli.usage", level: "error", path: "", problem: flags, fix: "run refract audit --help for the options" }], 2);
  const method: Method = flags.apca ? "apca" : "wcag2";
  const project = await loadProject({ cwd: o.cwd, ...(flags.theme !== undefined && { theme: flags.theme }) });
  ran.model = project.themes.find((t) => t.model !== undefined)?.model?.version;
  const fatal = (ms: readonly Message[]): Message[] => ms.filter((m) => m.level === "error");
  const projectErrors = fatal(project.messages as Message[]);
  // every message of the model-only load (the project's, then each theme's; they carry their `theme`): no adapter is loaded, so an adapter's messages and `check`'s project findings are not here and `counts` can be lower than `check --json`'s
  const loaded = [...(project.messages as Message[]), ...project.themes.flatMap((t) => t.messages as Message[])];
  if (project.themes.length === 0) return stop(loaded, projectErrors.length > 0 && projectErrors.every((m) => m.code.startsWith("cli.") || m.code === "config.two-files") ? 2 : 1);
  const themes: ThemeAudit[] = [];
  for (const t of project.themes) {
    if (t.model === undefined) {
      themes.push({ theme: t.name, built: false, ...(t.island !== undefined && { island: t.island }), method, checked: 0, parts: 0, rows: [], problems: [], exempt: 0, skipped: [], messages: fatal(t.messages as Message[]) });
      continue;
    }
    const report = checksReport(t.model);
    const rows = judgeRows(t.model, report.rows, method);
    themes.push({ theme: t.name, built: true, ...(t.island !== undefined && { island: t.island }), method, checked: rows.length, parts: new Set(rows.map((r) => r.part)).size, rows, problems: problemsOf(rows, method), exempt: rows.filter((r) => r.verdict === "exempt").length, skipped: report.skipped });
  }
  // one rule with `explain`: exit 1 when any loaded message is an error (a theme that did not build has one)
  const code = loaded.some((m) => m.level === "error") || themes.some((t) => t.problems.length > 0) ? 1 : 0;
  if (json) {
    // a theme that did not build keeps its place in `result.themes` (`built: false`, no rows); its messages are the envelope's
    o.stdout.write(`${JSON.stringify(envelope("audit", code, loaded, { themes: themes.map(({ messages: _m, ...t }) => t) }, { ...ran, cwd: o.cwd }))}\n`);
    return code;
  }
  for (const t of themes) {
    if (t.messages !== undefined) {
      o.stderr.write(`theme ${t.theme}: did not build\n`);
      for (const m of t.messages) o.stderr.write(`${problemLine(m)}\n`);
      continue;
    }
    const contexts = t.problems.reduce((n, p) => n + p.contexts, 0);
    o.stdout.write(`theme ${t.theme}${t.island !== undefined ? ` (island of ${t.island.parent}, ${t.island.attribute})` : ""} (${method === "wcag2" ? "WCAG 2" : "APCA"})\n`);
    o.stdout.write(`${plural(t.checked, "pairing")} in ${plural(t.parts, "part")}: ${plural(t.problems.length, "problem")} (${plural(contexts, "context")}), ${t.exempt} disabled exempt, ${t.skipped.length} not measurable\n`);
    for (const p of t.problems) {
      o.stdout.write(`${problemText(p, method)}\n`);
      if (flags.verbose) for (const c of p.all) o.stdout.write(`    ${c}\n`);
    }
    if (flags.verbose) {
      for (const r of t.rows) if (r.verdict === "exempt") o.stdout.write(`disabled (exempt): ${r.part}${contextText(r.part, r.context)}  ${r.text.color} on ${r.background.color}  ${shown(value(r, method), method, r.apca)}\n`);
      for (const s of t.skipped) o.stdout.write(`not measurable (${s.reason}): ${s.part}${contextText(s.part, s.context)}\n`);
    }
  }
  for (const m of projectErrors) o.stderr.write(`${problemLine(m)}\n`);
  return code;
}

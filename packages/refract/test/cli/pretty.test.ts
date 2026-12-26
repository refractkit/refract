// M1 step 277 (review R30): the pretty form of `build`, `check` and `watch`. The formatter takes its style (colour, symbols, width) as an argument, so every case is a snapshot with no
// terminal. The line form is not here: the other tests of this folder hold it, unchanged.
import { describe, expect, it } from "vitest";
import type { Message } from "../../src/config";
import { detectStyle, renderMessages, renderReport, renderWatchEvent, renderWatching, renderWatchStart, wrap } from "../../src/cli/pretty";
import type { Chunk, Report, Style, WatchEvent } from "../../src/cli/pretty";

const plain: Style = { color: false, unicode: true, width: 100 };
const ascii: Style = { color: false, unicode: false, width: 100 };
const colour: Style = { color: true, unicode: true, width: 100 };
const text = (c: Chunk[]): string => c.map((x) => x.text).join("").split(String.fromCharCode(27)).join("<ESC>");
const msg = (m: Partial<Message> & Pick<Message, "code" | "level">): Message => ({ path: "", problem: "p", ...m });

const implied = msg({ code: "build.implied", level: "note", file: "theme.ts", theme: "theme", problem: "implied: modes theme (light, dark)", fix: "declare them in modes to change it", sources: [{ path: "colors.surface" }] });
const mapped = msg({ code: "value.mapped-count", level: "note", file: "theme.ts", theme: "theme", path: "colors", problem: "9 of 13 colours had their chroma lowered to fit sRGB (colors.brand.50, colors.brand.100, colors.brand.200 and 6 more); expected for a ladder's lightest and darkest steps (`refract check --list=mapped` to show)" });
const outOfRange = msg({ code: "shape.out-of-range", level: "error", file: "theme.ts", theme: "theme", path: "colors.accent.base", problem: "the palette step 1100 is not a whole number from 0 to 1000", fix: 'write a whole number from 0 to 1000 (400), or a label in a string ({ step: "750a" })' });
const outOfRangeJson = { ...outOfRange, file: "theme.json", line: 5, col: 46 };
const budget = msg({ code: "build.budget", level: "warning", file: "theme.ts", theme: "theme", path: "config.budget.css", problem: "css prints 2,283 B of CSS in theme.css and the component files, 2,183 B over 0.1kB; the costliest are layer refract.tokens (1,412 B)", fix: "the tokens dominate: print fewer tokens, or put their mode tables on fewer modes" });
const usage = msg({ code: "cli.usage", level: "error", problem: "unknown option --bogus", fix: "run refract --help for the options" });

const one: Report = {
  command: "build",
  version: "0.2.0",
  headline: "theme.ts → ./refract",
  multiTheme: false,
  groups: [
    {
      rows: [
        { mark: "ok", label: "CSS", text: "theme.css  2.3 kB · 0.6 kB gzip · 0.5 kB brotli · 4 rules" },
        { label: "Browsers", text: "works in Chrome 111 · Safari 15.4 · Firefox 113", dim: true },
        { mark: "ok", label: "Types", text: "theme.tokens.d.ts" },
        { mark: "ok", label: "Derivations", text: "derivations.js  19.8 kB · 7.4 kB gzip" },
      ],
    },
  ],
  done: "wrote 12 files",
  failedTail: "nothing written",
  ms: 144,
  hint: "variable names → npx refract check --list=variables",
  noteCap: 5,
  moreCommand: "refract check",
};

describe("detectStyle: the form and the colour", () => {
  const tty = { isTTY: true, env: {} };
  it("is the line form without a TTY", () => {
    expect(detectStyle({ isTTY: false, env: {} })).toBeUndefined();
    expect(detectStyle({ env: {} })).toBeUndefined();
  });
  it("colour on a TTY; NO_COLOR > FORCE_COLOR > TERM=dumb > TTY", () => {
    expect(detectStyle(tty)).toMatchObject({ color: true, unicode: true, width: 100 });
    expect(detectStyle({ isTTY: true, env: { NO_COLOR: "1" } })?.color).toBe(false);
    expect(detectStyle({ isTTY: true, env: { NO_COLOR: "1", FORCE_COLOR: "1" } })?.color).toBe(false);
    expect(detectStyle({ isTTY: true, env: { TERM: "dumb" } })?.color).toBe(false);
    expect(detectStyle({ isTTY: true, env: { TERM: "dumb", FORCE_COLOR: "1" } })?.color).toBe(true);
    expect(detectStyle({ isTTY: true, env: { NO_COLOR: "" } })?.color).toBe(true);
    // FORCE_COLOR=0 and false turn colour off (as in Node) without forcing the pretty form
    expect(detectStyle({ isTTY: true, env: { FORCE_COLOR: "0" } })?.color).toBe(false);
    expect(detectStyle({ isTTY: true, env: { FORCE_COLOR: "false" } })?.color).toBe(false);
    expect(detectStyle({ isTTY: false, env: { FORCE_COLOR: "" } })?.color).toBe(true);
  });
  it("FORCE_COLOR turns the pretty form and colour on without a TTY, unless it is 0 or false", () => {
    expect(detectStyle({ isTTY: false, env: { FORCE_COLOR: "1" } })).toMatchObject({ color: true });
    expect(detectStyle({ isTTY: false, env: { FORCE_COLOR: "0" } })).toBeUndefined();
    expect(detectStyle({ isTTY: false, env: { FORCE_COLOR: "false" } })).toBeUndefined();
  });
  it("ASCII symbols for TERM=linux and the legacy Windows console", () => {
    expect(detectStyle({ isTTY: true, env: { TERM: "linux" } })?.unicode).toBe(false);
    expect(detectStyle({ isTTY: true, env: {}, platform: "win32" })?.unicode).toBe(false);
    expect(detectStyle({ isTTY: true, env: { WT_SESSION: "x" }, platform: "win32" })?.unicode).toBe(true);
    expect(detectStyle({ isTTY: true, env: { TERM_PROGRAM: "vscode" }, platform: "win32" })?.unicode).toBe(true);
    expect(detectStyle({ isTTY: true, env: { TERM: "xterm-256color" }, platform: "win32" })?.unicode).toBe(true);
  });
  it("the width is min(columns, 100), never under 40, 100 when unknown", () => {
    expect(detectStyle({ isTTY: true, env: {}, columns: 80 })?.width).toBe(80);
    expect(detectStyle({ isTTY: true, env: {}, columns: 300 })?.width).toBe(100);
    expect(detectStyle({ isTTY: true, env: {}, columns: 20 })?.width).toBe(40);
    expect(detectStyle({ isTTY: true, env: {} })?.width).toBe(100);
  });
});

describe("wrap", () => {
  it("never breaks a backticked command and lets a long word overflow", () => {
    expect(wrap("see `refract check --list=mapped` to show the colours that were moved", 30)).toEqual(["see", "`refract check --list=mapped`", "to show the colours that were", "moved"]);
    expect(wrap("a theme/that/is/one/very/long/path.ts here", 10)).toEqual(["a", "theme/that/is/one/very/long/path.ts", "here"]);
  });
});

describe("build, pretty form", () => {
  it("success with notes", () => {
    expect(text(renderReport(plain, one, [implied, mapped], 0))).toMatchSnapshot();
  });
  it("success, nothing changed, no notes", () => {
    expect(text(renderReport(plain, { ...one, done: "no changes (12 files up to date)" }, [], 0))).toMatchSnapshot();
  });
  it("a TypeScript error: the file and the bold path, no position", () => {
    expect(text(renderReport(plain, { ...one, groups: [], hint: undefined }, [outOfRange], 1))).toMatchSnapshot();
  });
  it("a JSON error: file:line:col", () => {
    expect(text(renderReport(plain, { ...one, groups: [], hint: undefined }, [outOfRangeJson], 1))).toMatchSnapshot();
  });
  it("several errors in two files, a warning and notes: warnings, notes, errors, then the verdict", () => {
    const second = { ...outOfRangeJson, path: "colors.accent.base", file: "theme.json" };
    const other = msg({ code: "shape.unknown-key", level: "error", file: "theme.ts", theme: "theme", path: "nonsense", problem: "unknown key in the top level; allowed: $schema, format, extends, external, brands, modes, states, presets, breakpoints, containers, rootSize, queryUnit, colors, typography, layout", fix: "remove it, or check the spelling" });
    expect(text(renderReport(plain, { ...one, groups: [], hint: undefined }, [other, second, budget, implied], 1))).toMatchSnapshot();
  });
  it("a warning block in a build that is Done", () => {
    expect(text(renderReport(plain, one, [budget], 0))).toMatchSnapshot();
  });
  it("an error with no file and no path (a usage error)", () => {
    expect(text(renderMessages(plain, [usage], 2))).toMatchSnapshot();
  });
  it("the failed line says what was written", () => {
    const adapter = msg({ code: "adapter.not-installed", level: "error", path: "adapters[0]", problem: 'the adapter "css" is not installed', fix: "run npm install -D @refractkit/css" });
    expect(text(renderReport(plain, { ...one, failedTail: "wrote 4 files to ./refract" }, [adapter], 1))).toMatchSnapshot();
  });
  it("--check: nothing written, the verdict names the flag", () => {
    const stale = msg({ code: "project.stale", level: "error", path: "types", problem: "the token types theme.tokens.d.ts differ", fix: "run refract build", file: "theme.tokens.d.ts" });
    expect(text(renderReport(plain, { ...one, command: "build --check", groups: [], failedTail: "nothing written (--check)" }, [stale], 1))).toMatchSnapshot();
  });
  it("--soft: the errors shown as warnings are counted in the Done line", () => {
    expect(text(renderReport(plain, { ...one, soft: 1 }, [{ ...outOfRange, level: "warning" }], 0))).toMatchSnapshot();
  });
  it("notes are capped, errors are not", () => {
    const notes = Array.from({ length: 8 }, (_, i) => msg({ code: "value.mapped-count", level: "note", file: "theme.ts", path: `colors.c${i}`, problem: `colour ${i} was moved` }));
    expect(text(renderReport(plain, one, notes, 0))).toMatchSnapshot();
  });
  it("check: the rows of what was checked, and no cap on the notes", () => {
    const check: Report = { ...one, command: "check", headline: "theme.ts", groups: [{ rows: [{ mark: "ok", label: "Checked", text: "12 files for refract/" }, { label: "Scanned", text: "0 .scss/.sass files" }] }], done: "checked 12 files · nothing written", hint: undefined };
    delete (check as { noteCap?: number }).noteCap;
    expect(text(renderReport(plain, check, [implied, mapped], 0))).toMatchSnapshot();
  });
  it("two themes, three adapters: one group per theme", () => {
    const rows = (css: string): Report["groups"][number]["rows"] => [
      { mark: "ok", label: "CSS", text: css },
      { mark: "ok", label: "JSON", text: "2 files" },
      { mark: "ok", label: "DTCG", text: "3 files" },
      { mark: "ok", label: "Types", text: "theme.tokens.d.ts" },
    ];
    const two: Report = {
      ...one,
      headline: "2 themes",
      multiTheme: true,
      groups: [
        { title: "theme", where: "theme.ts → ./refract", rows: rows("theme.css  2.3 kB · 0.6 kB gzip · 0.5 kB brotli · 4 rules") },
        { title: "winter", where: "packages/design-system/src/themes/marketing/campaign-winter.theme.ts → ./winter", rows: rows("theme.css  3.0 kB · 0.7 kB gzip · 0.6 kB brotli · 4 rules") },
      ],
      done: "wrote 32 files",
    };
    expect(text(renderReport(plain, two, [{ ...implied, theme: "winter", file: "packages/design-system/src/themes/marketing/campaign-winter.theme.ts" }, implied], 0))).toMatchSnapshot();
  });
  it("the padded, live, brand, island and trimmed lines keep their text after a dim label", () => {
    const r: Report = { ...one, groups: [{ rows: [{ label: "Padded", text: "dark: padded (pad: true) — speeds up WebKit mode flips" }, { label: "Live", text: "brand (3 tokens): printed over the seed's variable, re-resolved by the browser" }, { label: "Brand", text: "brand acme: changes 4 tokens" }, { label: "Island", text: "island dark: depth 1, re-declares 2 tokens" }, { label: "Tokens", text: "css: 412 of 640 tokens printed" }] }] };
    expect(text(renderReport(plain, r, [], 0))).toMatchSnapshot();
  });
});

describe("width: every pretty line fits", () => {
  const widest = (t: string): number => Math.max(...t.split("\n").map((l) => l.length));
  it("80 columns: the Done line with a warning, the hint, a long group heading", () => {
    const r: Report = {
      ...one,
      multiTheme: true,
      groups: [{ title: "winter", where: "packages/design-system/src/themes/marketing/campaign-winter.theme.ts → ./winter", rows: [{ mark: "ok", label: "CSS", text: "theme.css  3.0 kB · 0.7 kB gzip · 0.6 kB brotli · 4 rules" }] }],
      done: "no changes (12 files up to date)",
      doneNote: "nothing written",
      soft: 6,
    };
    const t = text(renderReport({ ...plain, width: 80 }, r, [budget, { ...budget, code: "x.y" }], 0));
    expect(t).toMatchSnapshot();
    expect(widest(t.split("\n").filter((l) => !l.includes("campaign-winter.theme.ts")).join("\n"))).toBeLessThanOrEqual(80);
  });
  it("80 columns: a watch rebuild line wraps its tail", () => {
    const e: WatchEvent = { time: new Date(2026, 11, 26, 14, 17, 42), what: "theme.ts changed", first: false, ms: 126, outputs: "types 1 file · css 4 files · core 3 files · css size +0.7 kB", failed: false, fixed: false, kept: false, counts: { error: 0, warning: 0, note: 2 }, messages: [], listNotes: true, multiTheme: false };
    const t = text(renderWatchEvent({ ...plain, width: 80 }, e));
    expect(t).toMatchSnapshot();
    expect(widest(t)).toBeLessThanOrEqual(80);
  });
});

describe("build, the other styles", () => {
  it("NO_COLOR and the pretty form: symbols, no escape codes", () => {
    expect(text(renderReport(plain, one, [outOfRange], 1))).not.toContain("<ESC>");
  });
  it("colour: dim is SGR 2, no other brightness", () => {
    const t = text(renderReport(colour, one, [budget, implied, outOfRange], 1));
    expect(t).toMatchSnapshot();
    expect(t).toContain("<ESC>[2m");
    expect(t).not.toMatch(/<ESC>\[9\dm/);
  });
  it("the ASCII fallback", () => {
    expect(text(renderReport(ascii, one, [budget, implied, outOfRange], 1))).toMatchSnapshot();
  });
  it("80 and 40 columns wrap with a hanging indent", () => {
    expect(text(renderReport({ ...plain, width: 80 }, { ...one, groups: [] }, [budget, mapped], 0))).toMatchSnapshot();
    expect(text(renderReport({ ...plain, width: 40 }, { ...one, groups: [] }, [outOfRange], 1))).toMatchSnapshot();
  });
});

describe("watch, pretty form", () => {
  const at = new Date(2026, 11, 26, 12, 4, 31);
  const ev = (e: Partial<WatchEvent>): WatchEvent => ({ time: at, what: "theme.ts changed", first: false, ms: 92, outputs: "css 4 files · types 1 file", failed: false, fixed: false, kept: false, counts: { error: 0, warning: 0, note: 0 }, messages: [], listNotes: false, multiTheme: false, ...e });
  it("start, a first build, a change, an error, the fix, a warning", () => {
    const chunks = [
      ...renderWatchStart(plain, "build --watch", "0.2.0", "theme.ts → ./refract", "(no config file: defaults)"),
      ...renderWatchEvent(plain, ev({ first: true, what: "built", ms: 161, wrote: "wrote 12 files", outputs: "", counts: { error: 0, warning: 0, note: 2 }, messages: [implied, mapped], listNotes: true })),
      ...renderWatching(plain, 4),
      ...renderWatchEvent(plain, ev({ time: new Date(2026, 11, 26, 12, 4, 58) })),
      ...renderWatchEvent(plain, ev({ time: new Date(2026, 11, 26, 12, 5, 10), failed: true, kept: true, outputs: "", counts: { error: 1, warning: 0, note: 0 }, messages: [outOfRange] })),
      ...renderWatchEvent(plain, ev({ time: new Date(2026, 11, 26, 12, 5, 31), fixed: true, ms: 88, outputs: "css 4 files" })),
      ...renderWatchEvent(plain, ev({ time: new Date(2026, 11, 26, 12, 6, 2), ms: 90, outputs: "no changes", counts: { error: 0, warning: 1, note: 0 }, messages: [budget] })),
    ];
    expect(text(chunks)).toMatchSnapshot();
  });
  it("an error line in the line's colours, and a JSON error with its position", () => {
    expect(text(renderWatchEvent(colour, ev({ failed: true, kept: true, outputs: "", counts: { error: 1, warning: 0, note: 0 }, messages: [outOfRangeJson] })))).toMatchSnapshot();
  });
  it("the ASCII fallback", () => {
    expect(text(renderWatchEvent(ascii, ev({ failed: true, kept: true, outputs: "", counts: { error: 1, warning: 0, note: 0 }, messages: [outOfRange] })))).toMatchSnapshot();
  });
});

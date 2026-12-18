import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build, parseJson } from "../src/build";
import type { Message, ParsedJson } from "../src/build";
import type { RefractConfig } from "../src/config";
import { ref } from "../src/index";
import { loadConfig } from "../src/cli/config";
import { formatMessage } from "../src/core/messages/index";
import { golden } from "@theme-registry/theme-fixtures";

const NONE = { adapters: [] } as unknown as RefractConfig;
/** The line and column of the first `needle` in `text`, counted here by hand (an oracle that does not share the scanner's code): 1-based, UTF-16 units, LF / CRLF / CR end a line. */
function where(text: string, needle: string, nth = 0): { line: number; col: number } {
  let from = -1;
  for (let n = 0; n <= nth; n++) from = text.indexOf(needle, from + 1);
  expect(from, needle).toBeGreaterThanOrEqual(0);
  const before = text.slice(text.charCodeAt(0) === 0xfeff ? 1 : 0, from);
  const lines = before.split(/\r\n|\r|\n/);
  return { line: lines.length, col: lines[lines.length - 1]!.length + 1 };
}
const at = (m: Message | undefined) => ({ line: m?.line, col: m?.col });
const find = (ms: Message[], code: string, path?: string) => ms.find((m) => m.code === code && (path === undefined || m.path === path));
/** A path's start in a parse result. */
const start = (r: ParsedJson, path: string, kind: "key" | "value" = "value") => {
  const x = r.locate(path, kind);
  return { line: x?.line, col: x?.col };
};
const load = (map: Record<string, unknown>) => (t: { kind: string; path?: string; name?: string }) => map[t.kind === "file" ? t.path! : t.name!];
/** What a loader returns for a JSON file. */
const json = (text: string, file: string) => {
  const p = parseJson(text, file);
  expect(p.messages).toEqual([]);
  return { theme: p.data as object, format: "json" as const, locate: p.locate };
};

describe("1. the scanner", () => {
  it("reads nested objects and arrays as JSON.parse does, and says where each path is, start and end", () => {
    const text = `{\n  "a": { "b": [1, { "c": true }, null], "d": "x" },\n  "e": -1.5e2\n}`;
    const r = parseJson(text, "t.json");
    expect(r.messages).toEqual([]);
    expect(r.data).toEqual(JSON.parse(text));
    expect(start(r, "")).toEqual({ line: 1, col: 1 });
    expect(start(r, "a", "key")).toEqual({ line: 2, col: 3 });
    expect(start(r, "a")).toEqual({ line: 2, col: 8 });
    expect(start(r, "a.b[1].c")).toEqual(where(text, "true"));
    expect(start(r, "a.b[1]", "key")).toEqual(where(text, "{ \"c\""));
    expect(start(r, "e")).toEqual({ line: 3, col: 8 });
    // the end is just after the last character: `"a"` is 3 columns, `{ "c": true }` runs to its brace
    expect(r.locate("a", "key")).toEqual({ line: 2, col: 3, endLine: 2, endCol: 6 });
    expect(r.locate("e")).toEqual({ line: 3, col: 8, endLine: 3, endCol: 14 });
    expect(r.locate("")).toMatchObject({ line: 1, col: 1, endLine: 4, endCol: 2 });
  });

  it("strings with escapes and unicode: the value is JSON.parse's, columns count UTF-16 units", () => {
    const text = `{"a\\n\\"q\\u00e9": "\\ud83d\\ude00 \\\\", "😀": 1, "k": 2}`;
    const r = parseJson(text);
    expect(r.messages).toEqual([]);
    expect(r.data).toEqual(JSON.parse(text));
    expect(start(r, "k", "key").col).toBe(where(text, '"k"').col); // the astral character is two columns
    expect(start(r, "k").col).toBe(where(text, "2}").col);
    expect(start(r, '["a\\n\\"qé"]', "key").col).toBe(2);
  });

  it("CRLF, a lone CR and a BOM: lines count each break once, a BOM takes no column", () => {
    const crlf = `{\r\n  "a": 1,\r\n  "b": {\r\n    "c": 2\r\n  }\r\n}`;
    const r = parseJson(crlf);
    expect(start(r, "b.c", "key")).toEqual(where(crlf, '"c"'));
    expect(start(r, "b.c")).toEqual(where(crlf, "2"));
    expect(start(r, "b.c", "key")).toEqual({ line: 4, col: 5 });
    expect(start(parseJson(`{\r  "a": 1,\r  "b": 2\r}`), "b", "key")).toEqual({ line: 3, col: 3 });
    const b = parseJson(`\uFEFF{\n  "a": 1\n}`);
    expect(b.data).toEqual({ a: 1 });
    expect(start(b, "")).toEqual({ line: 1, col: 1 });
    expect(start(b, "a", "key")).toEqual({ line: 2, col: 3 });
  });

  it("a duplicate key: the last wins as in JSON.parse, a warning names the second key, the first's positions are gone; __proto__ is a plain key", () => {
    const text = `{\n  "a": 1,\n  "b": 0,\n  "a": 2,\n  "__proto__": {"x": 1}\n}`;
    const r = parseJson(text, "d.json");
    expect((r.data as Record<string, unknown>)["a"]).toBe(2);
    expect(Object.getPrototypeOf(r.data)).toBe(Object.prototype);
    expect(Object.keys(r.data as object)).toEqual(["a", "b", "__proto__"]);
    expect(r.messages).toHaveLength(1);
    const m = r.messages[0]!;
    expect([m.code, m.level, m.path, m.file]).toEqual(["shape.duplicate-key", "warning", "a", "d.json"]);
    expect(at(m)).toEqual({ line: 4, col: 3 });
    expect(start(r, "a", "key")).toEqual({ line: 4, col: 3 });
    expect(start(r, "a")).toEqual(where(text, "2"));
  });

  it("a syntax error is one message with its position, never a throw", () => {
    const cases: [string, string, string][] = [
      [`{\n  "a": 1,\n  "b": ,\n}`, ",\n}", "expected a value"],
      [`{\n  "a": 1,\n}`, "}", "expected a key"],
      [`{"a": 1`, "", "expected"],
      [`{"a": 'x'}`, "'x'", "expected a value"],
      [`{"a": "line\nbreak"}`, "\n", "control character"],
      [`{"a": "\\x"}`, "\\x", "escape"],
      [`{"a": 01}`, "1}", "expected"],
      [`[1, 2] 3`, "3", "end of the text"],
      [``, "", "expected a value"],
      [`{"a": tru}`, "tru", "expected a value"],
    ];
    for (const [text, needle, said] of cases) {
      const r = parseJson(text, "bad.json");
      expect(r.data, text).toBeUndefined();
      expect(r.messages, text).toHaveLength(1);
      const m = r.messages[0]!;
      expect([m.code, m.level, m.file]).toEqual(["shape.json-syntax", "error", "bad.json"]);
      expect(m.problem).toContain(said);
      const want = needle === "" ? { line: text.split("\n").length, col: text.split("\n").pop()!.length + 1 } : where(text, needle);
      expect({ line: m.line, col: m.col }, text).toEqual(want);
    }
  });

  it("a deep nest is one syntax message (the limit is 64 levels); 64 levels parse", () => {
    const deep = parseJson("[".repeat(400) + "]".repeat(400));
    expect(deep.messages).toHaveLength(1);
    expect(deep.messages[0]!.code).toBe("shape.json-syntax");
    expect(deep.messages[0]!.problem).toContain("nested deeper than 64");
    expect(parseJson("[".repeat(100000)).messages[0]!.problem).toContain("nested deeper");
    expect(parseJson("[".repeat(64) + "]".repeat(64)).messages).toEqual([]);
  });

  it("a 2 MB file parses with memory in proportion to its values, not its depth", () => {
    const entries = Array.from({ length: 20000 }, (_, i) => `"key${i}": { "a": [${i}, "text of some length ${i}"], "b": { "c": true } }`);
    const text = `{ ${entries.join(",\n")} }`;
    expect(text.length).toBeGreaterThan(1_000_000);
    const before = process.memoryUsage().heapUsed;
    const r = parseJson(text);
    const used = process.memoryUsage().heapUsed - before;
    expect(r.messages).toEqual([]);
    expect(Object.keys(r.data as object)).toHaveLength(20000);
    expect(start(r, "key19999.b.c")).toEqual(where(text, "true", 19999));
    expect(used).toBeLessThan(400 * 1024 * 1024);
  });
});

describe("2. a JSON theme: shape, reference and literal faults carry file:line:col", () => {
  const run = async (text: string, extra = {}) => {
    const p = parseJson(text, "theme.json");
    expect(p.messages).toEqual([]);
    return build(p.data, NONE, { json: true, file: "theme.json", locate: p.locate, ...extra });
  };
  const L = `"colors": { "ink": "#111111" }, "layout": { "spacing": { "base": 4, "scale": { "md": 4 } } }`;

  it("a shape error points at the value; an unknown key at the key (CRLF and a BOM in the file)", async () => {
    const text = `\uFEFF{\r\n  "format": 2,\r\n  "colors": { "ink": "#111111", "bad": 12 },\r\n  "colours": {}\r\n}`;
    const r = await run(text);
    const wrong = find(r.messages, "shape.wrong-form", "colors.bad");
    expect(wrong?.file).toBe("theme.json");
    expect(at(wrong)).toEqual(where(text, "12"));
    expect(at(find(r.messages, "shape.unknown-key", "colours"))).toEqual(where(text, '"colours"'));
    expect(r.messages.map((m) => m.path)).toEqual(["colors.bad", "colours"]); // text order
  });

  it("a reference error points at the written alias", async () => {
    const text = `{\n  "format": 2,\n  ${L},\n  "components": {\n    "box": { "css": { "color": "{colors.nope}" } }\n  }\n}`;
    const r = await run(text);
    const m = r.messages.find((x) => x.code.startsWith("ref."));
    expect(m?.path).toBe("components.box.css.color");
    expect(at(m)).toEqual(where(text, '"{colors.nope}"'));
    expect(m!.file).toBe("theme.json");
  });

  it("a literal error points at the value", async () => {
    const text = `{\n  "format": 2,\n  ${L},\n  "components": {\n    "box": { "css": { "color": "var(--x)", "padding": "colors.ink" } }\n  }\n}`;
    const r = await run(text);
    const errs = r.messages.filter((x) => x.level === "error");
    expect(errs.length, JSON.stringify(r.messages)).toBeGreaterThan(0);
    for (const m of errs) {
      expect(m.file).toBe("theme.json");
      expect(at(m), m.path).toEqual(where(text, JSON.stringify(m.path.endsWith("color") ? "var(--x)" : "colors.ink")));
    }
  });

  it("a path the file does not hold points at its nearest ancestor's key, at the exact line and column; the root's is its value; no locator means paths only", async () => {
    const text = `{\n  "format": 2,\n  "colors": { "ink": "#111111" },\n  "components": { "box": { "css": { "color": "{colors.nope}" } } }\n}`;
    const none = await build(JSON.parse(text), NONE, { json: true, file: "theme.json" });
    expect(none.messages.every((m) => m.line === undefined && m.col === undefined)).toBe(true);
    const p = parseJson(text);
    expect(start(p, "components.box.css.gone.deeper", "value")).toEqual(where(text, '"css"'));
    expect(start(p, "components.box.parts[0].x")).toEqual(where(text, '"box"')); // a path the grammar expands to
    expect(start(p, "nothing.here")).toEqual({ line: 1, col: 1 }); // a missing key at the root: the root's value
    expect(start(p, "nothing")).toEqual({ line: 1, col: 1 });
    expect(start(p, '["colors"].ink')).toEqual(where(text, '"#111111"')); // any spelling of a path
  });
});

describe("3. chains: each message points into the file that wrote the path, whatever the formats", () => {
  const tsParent = { colors: { ink: "#111111", brand: { ladder: "#6d28d9" } }, layout: { spacing: { base: 4, scale: { md: 4 } } }, components: { box: { css: { color: ref("colors.nope") } } } };

  it("JSON child, TS parent: the parent's fault names the parent's file with no line; the child's own has its line", async () => {
    const text = `{\n  "format": 2,\n  "extends": "./parent.ts",\n  "colors": { "extra": 12 }\n}`;
    const p = parseJson(text, "/p/child.json");
    const r = await build(p.data, NONE, { json: true, file: "/p/child.json", locate: p.locate, load: load({ "/p/parent.ts": tsParent }) });
    const own = find(r.messages, "shape.wrong-form", "colors.extra");
    expect(own?.file).toBe("/p/child.json");
    expect(at(own)).toEqual(where(text, "12"));
    const text2 = `{\n  "format": 2,\n  "extends": "./parent.ts",\n  "colors": { "extra": "#222222" }\n}`;
    const p2 = parseJson(text2, "/p/child.json");
    const r2 = await build(p2.data, NONE, { json: true, file: "/p/child.json", locate: p2.locate, load: load({ "/p/parent.ts": tsParent }) });
    const fromParent = r2.messages.find((m) => m.code.startsWith("ref."));
    expect(fromParent?.path).toBe("components.box.css.color.ref");
    expect([fromParent?.file, fromParent?.theme, fromParent?.line]).toEqual(["/p/parent.ts", "/p/parent.ts", undefined]);
  });

  it("a package parent is named by its package, never by a file (a name that ends like a file is still a package)", async () => {
    const child = { extends: "three.js", components: { card: { css: { background: ref("colors.gone") } } } };
    const r = await build(child, NONE, { file: "/p/child.ts", load: load({ "three.js": tsParent }) });
    const m = r.messages.find((x) => x.path === "components.box.css.color.ref")!;
    expect([m.theme, m.file]).toEqual(["three.js", undefined]);
  });

  it("TS child, JSON parent (aliases in the parent's own form): the parent's fault points into its file", async () => {
    const ptext = `{\n  "format": 2,\n  "colors": { "ink": "#111111" },\n  "layout": { "spacing": { "base": 4, "scale": { "md": 4 } } },\n  "components": {\n    "box": { "css": { "color": "{colors.nope}" } }\n  }\n}`;
    const child = { extends: "./parent.json", components: { card: { css: { background: ref("colors.gone") } } } };
    const r = await build(child, NONE, { file: "/p/child.ts", load: load({ "/p/parent.json": json(ptext, "/p/parent.json") }) });
    expect(r.messages.filter((m) => m.code === "ref.alias-in-ts")).toEqual([]); // the parent is JSON: its alias is an alias
    const fromParent = r.messages.find((m) => m.path === "components.box.css.color")!;
    expect([fromParent.file, fromParent.theme]).toEqual(["/p/parent.json", "/p/parent.json"]);
    expect(at(fromParent)).toEqual(where(ptext, '"{colors.nope}"'));
    const fromChild = r.messages.find((m) => m.path === "components.card.css.background.ref")!;
    expect([fromChild.file, fromChild.line]).toEqual(["/p/child.ts", undefined]);
  });

  it("JSON child, TS parent, aliases in both: the child's alias is read as JSON, the parent's ref() as TS; one model", async () => {
    const parent = { ...tsParent, components: { box: { css: { color: ref("colors.ink") } } } };
    const ctext = `{ "format": 2, "extends": "./parent.ts", "components": { "card": { "css": { "color": "{colors.ink}" } } } }`;
    const cp = parseJson(ctext, "/p/child.json");
    const r = await build(cp.data, NONE, { json: true, file: "/p/child.json", locate: cp.locate, load: load({ "/p/parent.ts": parent }) });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    // the same chain written all in TS gives the same model
    const ts = await build({ extends: "./parent.ts", components: { card: { css: { color: ref("colors.ink") } } } }, NONE, { file: "/p/child.ts", load: load({ "/p/parent.ts": parent }) });
    expect(r.model).toEqual(ts.model);
  });

  it("JSON over JSON: each message has its own file's position; a non-normalised own path and extends path give the same labels", async () => {
    const ptext = `{\n  "format": 2,\n  "colors": { "ink": "#111111" },\n  "components": { "box": { "css": { "color": "{colors.nope}" } } }\n}`;
    const ctext = `{\n  "format": 2,\n  "extends": "./sub/../parent.json",\n\n  "components": { "card": { "css": { "color": "{colors.missing}" } } }\n}`;
    const cp = parseJson(ctext, "/p/./child.json");
    const r = await build(cp.data, NONE, { json: true, file: "/p/./child.json", locate: cp.locate, load: load({ "/p/parent.json": json(ptext, "/p/parent.json") }) });
    const a = r.messages.find((m) => m.path === "components.box.css.color")!;
    const b = r.messages.find((m) => m.path === "components.card.css.color")!;
    expect([a.file, a.theme]).toEqual(["/p/parent.json", "/p/parent.json"]);
    expect(at(a)).toEqual(where(ptext, '"{colors.nope}"'));
    expect(b.file).toBe("/p/./child.json");
    expect(at(b)).toEqual(where(ctext, '"{colors.missing}"'));
  });

  it("a child that writes the parent's bad value again is the one named (the last layer that wrote the path)", async () => {
    const ptext = `{\n  "format": 2,\n  "colors": { "ink": "#111111" },\n  "components": { "box": { "css": { "color": "{colors.nope}" } } }\n}`;
    const ctext = `{\n  "format": 2,\n  "extends": "./parent.json",\n  "components": { "box": { "css": { "color": "{colors.nope}" } } }\n}`;
    const cp = parseJson(ctext, "/p/child.json");
    const r = await build(cp.data, NONE, { json: true, file: "/p/child.json", locate: cp.locate, load: load({ "/p/parent.json": json(ptext, "/p/parent.json") }) });
    const m = r.messages.find((x) => x.path === "components.box.css.color")!;
    expect([m.file, m.theme]).toEqual(["/p/child.json", "theme"]);
    expect(at(m)).toEqual(where(ctext, '"{colors.nope}"'));
  });

  it("attribution does not need positions: a TS chain names the layer that wrote the path", async () => {
    const parent = { colors: { ink: "#111111" }, components: { box: { css: { color: ref("colors.nope") } } } };
    const r = await build({ extends: "./parent.ts", colors: { more: "#222222" } }, NONE, { file: "/p/child.ts", load: load({ "/p/parent.ts": parent }) });
    const m = r.messages.find((x) => x.path === "components.box.css.color.ref")!;
    expect([m.file, m.theme, m.line]).toEqual(["/p/parent.ts", "/p/parent.ts", undefined]);
  });
});

describe("4. JSON and TS give equal models; a JSON config's faults carry their position; the text form", () => {
  it("3 golden TS themes and their JSON forms build to equal models and equal messages", async () => {
    const pairs: [string[], string[]][] = [
      [["theme", "theme.ts"], ["json", "theme.json"]],
      [["structures", "theme", "structures.ts"], ["structures", "json", "structures.json"]],
      [["harmony", "theme", "harmony.ts"], ["harmony", "json", "harmony.json"]],
    ];
    for (const [tsPath, jsonPath] of pairs) {
      const ts = ((await import(pathToFileURL(golden(...tsPath)).href)) as { default: object }).default;
      const text = readFileSync(golden(...jsonPath), "utf8");
      const p = parseJson(text, jsonPath.join("/"));
      expect(p.messages).toEqual([]);
      const a = await build(ts, NONE);
      const b = await build(p.data, NONE, { json: true, file: jsonPath.join("/"), locate: p.locate });
      expect(a.messages.filter((m) => m.level === "error"), tsPath.join("/")).toEqual([]);
      expect(b.model, tsPath.join("/")).toEqual(a.model);
      expect(a.model!.tokens.length).toBeGreaterThan(0);
      expect(b.messages.map((m) => [m.code, m.path])).toEqual(a.messages.map((m) => [m.code, m.path]));
    }
  });

  it("a JSON config's shape error says file:line:col with the file relative to the project; a syntax error keeps its own code", async () => {
    const dir = mkdtempSync(join(tmpdir(), "refract-pos-"));
    const text = `{\r\n  "prefix": "j",\r\n  "themes": ["./theme.json"],\r\n  "strategy": 12\r\n}`;
    writeFileSync(join(dir, "refract.config.json"), text);
    const r = await loadConfig(dir);
    const m = r.messages.find((x) => x.path === "strategy");
    expect(m, JSON.stringify(r.messages)).toBeDefined();
    expect(m!.file).toBe("refract.config.json");
    expect(at(m)).toEqual(where(text, "12"));
    expect(r.file).toBe(join(dir, "refract.config.json"));
    expect(r.config).toBeUndefined();
    expect(formatMessage(m!).startsWith(`refract.config.json:4:${where(text, "12").col}: error[`)).toBe(true);

    const bad = mkdtempSync(join(tmpdir(), "refract-pos-"));
    const btext = `{\n  "prefix": "j",\n  "themes": [,]\n}`;
    writeFileSync(join(bad, "refract.config.json"), btext);
    const rb = await loadConfig(bad);
    expect(rb.messages).toHaveLength(1);
    expect(rb.messages[0]!.code).toBe("shape.json-syntax");
    expect(rb.messages[0]!.file).toBe("refract.config.json");
    expect(at(rb.messages[0])).toEqual(where(btext, ",]"));
  });

  it("formatMessage prints file:line:col: with the colon (C1)", () => {
    const m: Message = { code: "shape.unknown-key", level: "error", path: "a", problem: "p", fix: "f", file: "t.json", line: 3, col: 5 };
    expect(formatMessage(m)).toBe("t.json:3:5: error[shape.unknown-key] a: p; f");
  });
});

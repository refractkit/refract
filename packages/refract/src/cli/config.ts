// The config loader (ADR 0006 decision 2): finds `refract.config.ts|js|json` in a folder, reads it, checks it, and returns the typed config with its messages.
// Node-only (fs, import()): it sits under `cli/`, which the main, adapter and config entries never import. A `.ts` config loads natively (Node's type stripping, no
// dependency), so it uses erasable syntax only and imports files with their extension; a failure that comes from those limits says which rule and the fix.
//
// Rules decided here:
//  - the folder is the one given (the CLI passes the project's); there is no walk up, so a monorepo app has its own config.
//  - two config files in the folder are an error naming both: no file wins by its extension. `refract.config.mjs|cjs|mts|cts` is an error too: rename it to .ts or .js.
//  - 0.1's `theme.config.ts|mjs|js` with no 0.2 config is an error naming what replaces it (R-IN-8).
//  - no file is not an error: `config` is `{}` and a note says so (the defaults are applied by the build, M1.T2.S12). A present config is returned as written, checked.
//  - a file that cannot be read, parsed or imported is a message, never a throw; `config` is then absent. An error is reported at the file and line it points to; a JSON config says file:line:col of the key or value (`parseJson` of the build entry, core/build/json-positions.ts), with the file named relative to the project folder.
//  - a file the config imports is loaded once: an edit to it is not seen by a reload in the same process (the watch mode, M1.T2.S8 and M2, restarts or busts that).
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { parseJson } from "../build.js";
import type { Locator } from "../build.js";
import { checkConfig, legacyMessage, noConfigNote } from "../config.js";
import type { Message, RefractConfig } from "../config.js";
import { importConfigModule } from "./load-module.js";
import type { Imported } from "./load-module.js";

/** The names a config goes by, in the order they are looked for: `.ts`, then `.js`, then `.json`. */
export const CONFIG_FILES = ["refract.config.ts", "refract.config.js", "refract.config.json"] as const;
/** 0.1's config file names: not read, and named with what replaces them. */
const LEGACY_FILES = ["theme.config.ts", "theme.config.mjs", "theme.config.js"] as const;
/** Names that look like a config and are not read. */
const OTHER_NAMES = ["refract.config.mjs", "refract.config.cjs", "refract.config.mts", "refract.config.cts"] as const;

export interface LoadedConfig {
  /** The config as written (`{}` when there is no file); absent when the file could not be loaded or has an error. */
  config?: RefractConfig;
  /** The file read, absolute; absent when there is none. */
  file?: string;
  messages: Message[];
  /** Where each key of a JSON config sits, and the name its messages show: what places a message the build made about an instance (a package adapter's option) on the config line. */
  locate?: Locator;
  shown?: string;
}

let loads = 0;
/** The codes about a key (the rest are about the value): the same rule the build applies to a theme's messages. */
const KEY_CODES = new Set(["shape.unknown-key", "shape.near-key", "shape.old-spelling"]);
export const at = (m: Message, locate: Locator): Message => {
  const r = locate(m.path, KEY_CODES.has(m.code) ? "key" : "value");
  return r === undefined ? m : { ...m, line: r.line, col: r.col };
};
const fileIn = (dir: string, f: string): boolean => {
  const p = join(dir, f);
  return existsSync(p) && statSync(p).isFile();
};
/** The config file the project has (ts, js or json), `refract.config.ts` when there is none; `json` for the syntax of a message's example. */
export const configFileOf = (dir: string): { file: string; json: boolean } => {
  const file = CONFIG_FILES.find((f) => fileIn(dir, f)) ?? CONFIG_FILES[0];
  return { file, json: file.endsWith(".json") };
};
/** A message that names `refract.config.ts` names the config the project has, and shows a key in its syntax (the lists of all three file names stay). */
export const nameConfigFile = (dir: string, messages: Message[]): Message[] => {
  const { file, json } = configFileOf(dir);
  if (file === "refract.config.ts") return messages;
  const text = (t: string): string => {
    const named = t.replace(/refract\.config\.ts(?!, refract\.config\.js)/g, file);
    return json ? named.replace(': prefix: "ds"', ': "prefix": "ds"') : named;
  };
  return messages.map((m) => ({ ...m, problem: text(m.problem), ...(m.fix !== undefined && { fix: text(m.fix) }) }));
};
const failed = (file: string, problem: string, fix: string, at: Partial<Message> = {}): LoadedConfig => ({ file, messages: [{ code: "config.load-failed", level: "error", path: "", problem, fix, file, ...at }] });

/** Finds, reads and checks the config in `dir`; `load` imports a `.ts` or `.js` one (the watch gives a fresh worker's). Never throws for a fault in the file. */
export async function loadConfig(dir: string, load: (file: string) => Promise<Imported> = (f) => importConfigModule(f, ++loads)): Promise<LoadedConfig> {
  const found = CONFIG_FILES.filter((f) => fileIn(dir, f));
  const other = OTHER_NAMES.filter((f) => fileIn(dir, f));
  if (other.length > 0) {
    return {
      messages: other.map((f) => ({
        code: "config.load-failed" as const,
        level: "error" as const,
        path: "",
        problem: `${f} is not read: a config is refract.config.ts, refract.config.js or refract.config.json`,
        fix: `rename it to ${f.replace(/\.[cm]ts$/, ".ts").replace(/\.[cm]js$/, ".js")}`,
        file: join(dir, f),
      })),
    };
  }
  if (found.length === 0) {
    const old = LEGACY_FILES.filter((f) => fileIn(dir, f));
    if (old.length > 0)
      return { messages: old.map((f) => legacyMessage("file", f, { file: join(dir, f) })!) };
    return { config: {}, messages: [noConfigNote()] };
  }
  if (found.length > 1) return { messages: [{ code: "config.two-files", level: "error", path: "", problem: `two config files: ${found.join(" and ")}`, fix: "keep one of them" }] };
  const name = found[0]!;
  const file = join(dir, name);
  let data: unknown;
  let locate: Locator | undefined;
  // messages name the file as the project folder holds it (C1: project-relative), not by its absolute path
  const shown = relative(dir, file);
  const extra: Message[] = [];
  if (name.endsWith(".json")) {
    // read with positions (ADR 0002, question 219): a syntax error and a shape error in the file say `file:line:col`
    const parsed = parseJson(readFileSync(file, "utf8"), shown);
    if (parsed.data === undefined) return { file, messages: parsed.messages };
    extra.push(...parsed.messages);
    data = parsed.data;
    locate = parsed.locate;
  } else {
    const r = await load(file);
    if ("failure" in r) {
      const f = r.failure;
      return failed(file, f.problem, f.fix, { ...(f.file !== undefined && { file: f.file }), ...(f.line !== undefined && { line: f.line }), ...(f.col !== undefined && { col: f.col }) });
    }
    data = r.data;
  }
  // the adapters are not loaded yet: the `messages` codes core does not own wait for the build's check, which has the codes the adapters and importers declare (R50)
  const checked = checkConfig(data, locate === undefined ? file : shown, false);
  const messages = [...extra, ...(locate === undefined ? checked : checked.map((m) => at(m, locate!)))];
  return { file, messages, ...(locate !== undefined && { locate, shown }), ...(!messages.some((m) => m.level === "error") && { config: data as RefractConfig }) };
}

// Imports a config file (`.ts` or `.js`) and says what went wrong in the config author's terms. No relative imports, so Node itself can run this file
// (type stripping), which is how its test runs it: a real `node` child process, not Vite.
// A `.ts` config loads natively, with no dependency: Node strips the types, so the file may use erasable syntax only, and an import names its file with the extension.
import { existsSync, realpathSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

// A project `.ts` file (a config, a theme, a file they import) is ES module TypeScript whatever the nearest package.json's `type` says: npm 11's
// `npm init -y` writes "commonjs", under which Node would load `export default` as CommonJS and fail. Outside node_modules only; `.cts`/`.mts` keep theirs.
registerHooks({
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && url.split("?")[0]!.endsWith(".ts") && !url.includes("/node_modules/")) return nextLoad(url, { ...context, format: "module-typescript" });
    return nextLoad(url, context);
  },
});

export interface ImportFailure {
  problem: string;
  fix: string;
  /** Where the error points: the config, or a file it imports. */
  file?: string;
  line?: number;
  col?: number;
}
export type Imported = { data: unknown } | { failure: ImportFailure };

const first = (e: unknown): string => (e instanceof Error ? e.message.split("\n")[0]! : String(e));

/** The first `file:line:col` of an error's stack that is a config-like file (not Node's own). */
function locate(e: unknown): { file: string; line: number; col?: number } | undefined {
  if (!(e instanceof Error) || !e.stack) return undefined;
  const m = /((?:file:\/\/)?\/[^\s:()?]+\.[cm]?[jt]s)(?:\?[^\s:]*)?:(\d+)(?::(\d+))?/.exec(e.stack);
  if (!m) return undefined;
  const file = m[1]!.startsWith("file://") ? fileURLToPath(m[1]!) : m[1]!;
  return { file, line: Number(m[2]), ...(m[3] !== undefined && { col: Number(m[3]) }) };
}

const ALIAS = /^(?:@\/|~|#|\$)/;

/** What to do about a failure that comes from Node's type stripping or its resolution; undefined when the error is the author's own. */
function hint(e: unknown, file: string): string | undefined {
  const msg = e instanceof Error ? e.message : String(e);
  const code = (e as { code?: unknown }).code;
  if (code === "ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING" || /stripping types is currently unsupported for files under node_modules/i.test(msg))
    return "Node does not run a .ts file from node_modules: have the theme package ship a built .js or .json entry, and name that file where you name the theme (in themes, or in extends when another theme reaches it); see the Monorepo, deploy and Docker guide, section Deploy";
  if (code === "ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX" || /strip-only|not supported in strip/i.test(msg)) {
    if (/\benum\b/i.test(msg)) return "write a union of strings, not an enum: a config loads with Node's type stripping, which takes erasable syntax only";
    if (/parameter propert/i.test(msg)) return "write the property and assign it in the constructor body: a parameter property is not erasable syntax";
    if (/namespace|module/i.test(msg)) return "use an exported object or module instead of a namespace: a namespace is not erasable syntax";
    return "use erasable TypeScript syntax only (types, interfaces, `satisfies`): a config loads with Node's type stripping";
  }
  if (code === "ERR_MODULE_NOT_FOUND") {
    const mod = /Cannot find module '([^']+)'/.exec(msg)?.[1];
    if (mod !== undefined && (isAbsolute(mod) || mod.startsWith("."))) {
      const ext = extname(mod);
      const name = basename(mod, ext);
      const dir = dirname(mod);
      if (ext === "" && existsSync(`${mod}.ts`)) return `import "./${name}.ts" with its extension: Node does not add one`;
      if ((ext === ".js" || ext === ".mjs") && existsSync(join(dir, `${name}.ts`))) return `import "./${name}.ts", the file's real name: a .js import of a .ts file is not resolved`;
      if (ext === "") return `import the file with its extension ("./${name}.ts" or "./${name}.js"): Node does not add one`;
      return `the imported file ${mod} does not exist`;
    }
    const pkg = /Cannot find package '([^']+)'/.exec(msg)?.[1];
    if (pkg !== undefined && ALIAS.test(pkg)) return `"${pkg}" is a tsconfig path alias, which a config does not read: import by a relative path with its extension, or by a package name`;
    if (pkg !== undefined) return `install the package "${pkg}"`;
  }
  void file;
  return undefined;
}

/** What went wrong importing `file`, in the author's terms: `e` is what the import threw. */
export function failureOf(e: unknown, file: string): ImportFailure {
  const name = basename(file);
  const at = locate(e);
  const elsewhere = at !== undefined && realpathSync(at.file) !== realpathSync(file);
  return {
    problem: `${name} could not be loaded: ${first(e)}${elsewhere ? ` (in ${at.file}:${at.line})` : ""}`,
    fix: hint(e, file) ?? (/\.[cm]?js$/.test(file) && /SyntaxError|Unexpected token/.test(first(e)) ? 'fix the syntax in the file; a .js file that writes `export default` needs "type": "module" in package.json, or write `module.exports = { … }`' : "fix the error in the file (a TS config needs Node 22.18 or later)"),
    ...(at && { file: at.file, line: at.line, ...(at.col !== undefined && { col: at.col }) }),
  };
}
/** The default export of an imported module, or the failure of a module that has none. */
export function exportOf(mod: { default?: unknown }, file: string): Imported {
  if (!("default" in mod) || mod.default === undefined) return { failure: { problem: `${basename(file)} has no default export`, fix: "write export default { … } satisfies RefractConfig" } };
  return { data: mod.default };
}

/** Imports the config module at `file` afresh (`nonce` busts Node's module cache) and returns its default export. Never throws. */
export async function importConfigModule(file: string, nonce: number): Promise<Imported> {
  let mod: { default?: unknown };
  try {
    mod = (await import(/* @vite-ignore */ `${pathToFileURL(file).href}?refract-load=${nonce}`)) as { default?: unknown };
  } catch (e) {
    return { failure: failureOf(e, file) };
  }
  return exportOf(mod, file);
}

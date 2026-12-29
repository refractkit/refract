// The codes a package declares (R50, M2.1.T2.S1): an adapter's `codes` (`defineAdapter` checks them) and an importer's (`"refract": { "importers": [{ …, "codes" }] }` in its package.json).
// Core merges them with its own registry when it checks the config's `messages` after the adapters load: a declared code is set, kept from being lowered and spelled like a core code.
import { hasOwn } from "../is-obj.js";
import { CODES } from "./codes.js";
import type { Level } from "./message.js";

/** One code a package declares: its level and the page that explains it. */
export interface CodeDeclaration {
  level: Level;
  doc: string;
}
/** A package's `codes`: `<area>.<name>` to its declaration; the area is the package's own (an adapter's `name`, `import` for an importer). */
export type CodeDeclarations = Readonly<Record<string, CodeDeclaration>>;
/** A declared code as the config check reads it: with the package (an adapter's name, an importer's package name) that declares it. */
export interface DeclaredCode extends CodeDeclaration {
  package: string;
}
export type DeclaredCodes = Readonly<Record<string, DeclaredCode>>;

/**
 * The codes the adapters declare, merged (an adapter object with a `codes` field; anything else adds nothing), with `more` (the importers' codes the CLI read). A core code is never
 * taken from a package: core's registry is read first wherever a code is looked up. The first declaration of a code wins.
 */
export function declaredCodes(adapters: Iterable<unknown>, more?: DeclaredCodes): DeclaredCodes {
  const out: Record<string, DeclaredCode> = { ...more };
  for (const a of adapters) {
    const codes = typeof a === "object" && a !== null ? (a as { codes?: unknown }).codes : undefined;
    if (typeof codes !== "object" || codes === null) continue;
    for (const [k, d] of Object.entries(codes as CodeDeclarations)) if (!hasOwn(out, k) && typeof d === "object" && d !== null) out[k] = { level: d.level, doc: d.doc, package: (a as { name: string }).name };
  }
  return out;
}

/** Whether the run is a test (`VITEST`, or `NODE_ENV=test`): core runs in a Worker too, so `process` is read through `globalThis`. */
const underTest = (): boolean => {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return env !== undefined && (env["VITEST"] !== undefined || env["NODE_ENV"] === "test");
};

/**
 * A code a package reported at run time that neither core's registry nor the package's `codes` holds: under tests a thrown error naming the code and the package (a dev error, so the
 * author declares it), else nothing (the message is printed at the level the package gave). A package that declares no `codes` at all is not checked yet: the first-party packages
 * declare theirs in M2.1.T2.S2.
 */
export function checkReported(code: string, pkg: string, declared: CodeDeclarations | undefined): void {
  if (declared === undefined || hasOwn(CODES, code) || hasOwn(declared, code) || !underTest()) return;
  throw new Error(`${pkg} reported the code ${code}, which it does not declare: add it to its codes ({ "${code}": { level, doc } })`);
}

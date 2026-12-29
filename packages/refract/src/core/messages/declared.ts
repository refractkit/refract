// The codes a package declares: an adapter's `codes` (`defineAdapter` checks them) and an importer's (`"refract": { "importers": [{ …, "codes" }] }` in its package.json).
// Core merges them with its own registry when it checks the config's `messages` after the adapters load: a declared code is set, kept from being lowered and spelled like a core code.
import { hasOwn } from "../is-obj.js";
import type { Level } from "./message.js";

/** One code a package declares: its level and, when there is one, the page that explains it. */
export interface CodeDeclaration {
  level: Level;
  doc?: string;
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
    for (const [k, d] of Object.entries(codes as CodeDeclarations)) if (!hasOwn(out, k) && typeof d === "object" && d !== null) out[k] = { ...d, package: (a as { name: string }).name };
  }
  return out;
}

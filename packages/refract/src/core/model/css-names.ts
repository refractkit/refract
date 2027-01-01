// Is a `css` key a real CSS property? A misspelled one (`colr`) is no error to a browser: it drops the line, so the build says it. The known names are csstype's
// (`css-names.generated.ts`); a name the config's `cssProperties` lists is the author's word that it is real, and a vendor-prefixed one always passes.
import type { Code } from "../messages/codes.js";
import { nearest } from "../schema/nearest.js";
import { CSS_NAMES } from "./css-names.generated.js";

let known: ReadonlySet<string> | undefined;
/** Every property name core knows: the tree read back (`border(,Block)` is border and borderBlock). */
export function cssNames(): ReadonlySet<string> {
  if (known !== undefined) return known;
  const out = new Set<string>();
  const open: string[] = [];
  let lead = "";
  let closed = false;
  for (const [, word, sign] of `${CSS_NAMES},`.matchAll(/(\w*)([(),])/g)) {
    if (sign === "(") {
      open.push(lead);
      lead += word;
    } else {
      if (!closed) out.add(lead + word);
      if (sign === ")") lead = open.pop()!;
    }
    closed = sign === ")";
  }
  return (known = out);
}

const VENDOR = /^(?:Webkit|Moz|O|ms)[A-Z]/;

/** What is wrong with a property name; undefined: it is known, listed, prefixed, or no property name at all (the grammar says that). */
export function cssNameProblem(name: string, listed: readonly string[] = []): { code: Code; problem: string; fix: string } | undefined {
  if (!/^[a-z]\w*$/i.test(name) || VENDOR.test(name) || cssNames().has(name) || listed.includes(name)) return undefined;
  const near = nearest(name, [...cssNames(), ...listed]);
  const q = JSON.stringify(name);
  const list = `cssProperties: [${q}] in the config`;
  return near !== undefined
    ? { code: "name.misspelled-property", problem: `${q} is not a CSS property`, fix: `did you mean ${JSON.stringify(near)}? If ${q} is a new property, list it: ${list}` }
    : { code: "name.unknown-property", problem: `${q} is not a CSS property Refract knows; it prints as written`, fix: `check the name; if it is a new property, list it: ${list}` };
}

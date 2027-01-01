// Is a `css` key a real CSS property? A misspelled one (`colr`) is no error to a browser: it drops the line, so the build says it. The known names are csstype's
// (`css-names.generated.ts`); a name the config's `cssProperties` lists is the author's word that it is real, and a vendor-prefixed one always passes.
import type { Code } from "../messages/codes.js";
import { nearest } from "../schema/nearest.js";
import { CSS_NAMES } from "./css-names.generated.js";

let known: ReadonlySet<string> | undefined;
/** Every property name core knows: the tree read back (`border(Block(Color))` is border, borderBlock and borderBlockColor; `accent[Color)` is accentColor alone). */
export function cssNames(): ReadonlySet<string> {
  if (known !== undefined) return known;
  const out = new Set<string>();
  const open: string[] = [];
  let lead = "";
  for (const [all, word, sign] of CSS_NAMES.matchAll(/([A-Za-z][a-z]*)([([]?)|\)/g)) {
    if (all === ")") lead = open.pop()!;
    else {
      if (sign !== "[") out.add(lead + word);
      if (sign) {
        open.push(lead);
        lead += word;
      }
    }
  }
  return (known = out);
}

/** A vendor prefix, or a custom property. */
const VENDOR = /^(?:Webkit|Moz|O|ms)[A-Z]|^-/;

/** What is wrong with a property name; undefined: it is known, listed, prefixed, or no property name at all (the grammar says that). `transition`: it is the `property` of one, where a CSS-wide keyword makes the whole value invalid. */
export function cssNameProblem(name: string, listed: readonly string[] = [], transition = false): { code: Code; problem: string; fix: string } | undefined {
  if (VENDOR.test(name) || cssNames().has(name) || listed.includes(name)) return undefined;
  const q = JSON.stringify(name);
  if (/^(?:size|marks|pageOrientation)$/.test(name)) return { code: "name.misspelled-property", problem: `${q} is for @page only`, fix: "remove it" };
  if (transition && /^(?:unset|inherit|initial|revert|revertLayer)$/.test(name)) return { code: "name.unknown-property", problem: `${q} is not a property: a browser drops the whole transition`, fix: 'write "none" or "all"' };
  const list = `if it is new, add it to the config: cssProperties: [${q}]`;
  // `webkitLineClamp` would print without its first dash. Two kinds are near a name by nature, so they name nothing: one or two letters, and a known name with an axis (how CSS grows: `maskPositionX`). `paddingX` is a habit from elsewhere
  const near = /^(?:webkit|moz)[A-Z]/.test(name) ? name[0]!.toUpperCase() + name.slice(1) : /^(?:padding|margin)[XY]$/.test(name) ? name.replace("X", "Inline").replace("Y", "Block") : name.length < 3 || cssNames().has(name.replace(/([XYZ]|Block|Inline)$/, "")) ? undefined : nearest(name, [...cssNames(), ...listed]);
  if (near === undefined) return { code: "name.unknown-property", problem: `${q} is not a CSS property Refract knows`, fix: `check it, or ${list}` };
  return { code: "name.misspelled-property", problem: `${q} is not a CSS property`, fix: `did you mean ${JSON.stringify(near)}?${listed.includes(near) || VENDOR.test(near) ? "" : ` Or ${list}`}` };
}

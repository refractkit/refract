// A key of a `css` object (A0002.4): a camelCase CSS property. Kebab-case, a leading capital and custom properties are errors with a fix.
import { str } from "../schema/builder.js";
import type { IssueText, StrNode } from "../schema/builder.js";

/** Vendor prefixes and their camelCase form (as React writes them: `ms` stays lower-case). */
const VENDOR: Record<string, string> = { webkit: "Webkit", moz: "Moz", ms: "ms", o: "O" };
const KEBAB = /^-?[a-z][a-z0-9]*(-[a-z0-9]+)+$/;

const camel = (v: string): string => {
  const parts = v.split("-").filter((p) => p !== "");
  const lead = v.startsWith("-") ? VENDOR[parts[0]!] : undefined;
  const rest = lead === undefined ? parts : parts.slice(1);
  const first = lead ?? rest.shift()!;
  return first + rest.map((p) => p[0]!.toUpperCase() + p.slice(1)).join("");
};

const message = (v: string): IssueText => {
  if (v.startsWith("--"))
    return { problem: "a custom property is not a css key", fix: 'declare it under the part\'s vars (vars: { gap: "8px" }) and read it with local("gap")', code: "name.custom-property" };
  if (v.startsWith("-") && KEBAB.test(v) && VENDOR[v.split("-")[1]!] === undefined)
    return { problem: "CSS properties are camelCase", fix: "remove the vendor prefix or use a known one (Webkit, Moz, O, ms)", code: "name.kebab-property" };
  if (KEBAB.test(v)) return { problem: "CSS properties are camelCase", fix: `write ${JSON.stringify(camel(v))}`, code: "name.kebab-property" };
  if (/^[A-Z][A-Za-z0-9]*$/.test(v))
    return { problem: "CSS properties start lower-case (vendor prefixes Webkit, Moz, O, ms excepted)", fix: `write ${JSON.stringify(v[0]!.toLowerCase() + v.slice(1))}`, code: "name.css-case" };
  return { problem: `${JSON.stringify(v)} is not a CSS property name`, fix: "write a camelCase property (minHeight)", code: "name.invalid" };
};

/** Lower-case first, or a vendor prefix `Webkit`, `Moz`, `O` followed by a capital. */
export const cssProperty = (): StrNode => str({ pattern: /^([a-z][A-Za-z0-9]*|(Webkit|Moz|O)[A-Z][A-Za-z0-9]*)$/, what: "a CSS property name", patternMsg: message });

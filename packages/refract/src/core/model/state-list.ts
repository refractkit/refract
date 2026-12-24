// A `state` list is all at once (ADR 0004 decision 4: a list in a key is AND, `any` is OR), so `state: ["hover", "focusWithin"]` means hover and focus-within together, which is rarely what a newcomer
// who reads it as "either" wants (Q1380). A warning, `check.state-list-both`, when a list holds `hover` with a focus state, in an `if` or in a `has` or `within` subject; not an error (a
// hover-while-focused rule is valid). `{ any: [...] }` is OR and never read here. The theme as written is read, so stacked `apply` prefixes (`hover:focus-visible:`) are not.
import { CODES } from "../messages/codes.js";
import { kebab } from "../names/kebab.js";
import { isPlain } from "../schema/builder.js";
import type { Message } from "../messages/index.js";
import { walk } from "./state-spelling.js";

export function checkStateLists(raw: Record<string, unknown>): Message[] {
  const out: Message[] = [];
  const at = (c: unknown, path: string): void => {
    if (!isPlain(c)) return;
    const v = c["state"];
    if (Array.isArray(v) && v.includes("hover") && v.some((x) => /^focus(V|W|$)/.test(x))) {
      const l = v.map((n) => JSON.stringify(n)).join(", ");
      out.push({ code: "check.state-list-both", level: CODES["check.state-list-both"].level, path: `${path}.state`, problem: `[${l}] means ${v.map(kebab).join(" and ")} together`, fix: `for either, write { any: [${l}] }; for both, write messages: { "check.state-list-both": "off" }` });
    }
    for (const k of ["has", "within"]) at(c[k], `${path}.${k}`);
  };
  walk(raw, "", at);
  return out;
}

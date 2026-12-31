// What the tests that compare a page's CSS with theme.css share: a theme with every condition, and a sheet read as one line per selector item.
import { RICH } from "@theme-registry/theme-fixtures/rich-components";
import type { Sheet } from "@theme-registry/theme-fixtures/rules-of";
import type { R } from "./built.js";

/** The items of a selector list. */
function items(selector: string): string[] {
  const out = [""];
  let depth = 0;
  for (const c of selector) {
    if (c === "(" || c === "[") depth++;
    if (c === ")" || c === "]") depth--;
    if (c === "," && depth === 0) out.push("");
    else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim());
}
/** Without the white space and quotes each writer chooses for itself. A space before `:` stays: `& :where(…)` is another selector than `&:where(…)`. */
export const plain = (s: string): string => s.replace(/"([\w-]+)"/g, "$1").replace(/\s*([,>+~])\s*/g, "$1").replace(/([:(])\s+/g, "$1").replace(/\s+\)/g, ")").replace(/\s+/g, " ").trim();
/** A declaration as written, but for what stylis writes its own way outside strings: no space after a comma or before `!important`. */
export const declared = (s: string): string =>
  s
    .split(/("(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*')/)
    .map((x, i) => (i % 2 === 1 ? x : x.replace(/,\s+/g, ",").replace(/\s+!important/g, "!important")))
    .join("");
/** One line per selector item, in order: the layer, the at-rules, the selector, the declarations. */
export const linesOf = (sheet: Sheet): { item: string; line: (selector: string) => string }[] =>
  sheet.rules.flatMap((r) => items(r.selector).map((item) => ({ item, line: (s: string) => `${plain(`${r.layer} | ${r.wrappers.join(" ")} | ${s} |`)} ${r.declarations.map((d) => declared(d.join(":"))).join(";")}` })));

/** A theme.css part selector as the component writes it on `&`: the relation to another element goes behind the part. */
export function onPart(item: string, anchor: string): string | undefined {
  const own = new RegExp(`\\.${anchor}(?![\\w-])`, "g");
  if (item.startsWith(`.${anchor}`) && !/^[\w-]/.test(item.slice(anchor.length + 1))) return `&${item.slice(anchor.length + 1)}`;
  for (const m of item.matchAll(own)) {
    const before = item.slice(0, m.index);
    const depth = [...before].reduce((d, c) => d + (c === "(" ? 1 : c === ")" ? -1 : 0), 0);
    // what the selector asks of the part itself behind it (`:not(.p > .p-item)`) is asked of `*` too
    if (depth === 0 && /[\s>+~]$/.test(before)) return `&:where(${before}*)${item.slice(m.index + anchor.length + 1).replace(own, "*")}`;
  }
  return undefined;
}

/** `RICH`, and what it lacks: `has`, pseudo-elements, a responsive axis, a part with no rule that another looks at, a root that is only a container. */
export const MORE: R = {
  ...RICH,
  components: {
    ...RICH["components"],
    menu: { parts: { root: { css: { display: "block" } }, icon: {}, item: { css: { order: 1 }, when: [{ if: { has: { part: "icon", state: "hover" } }, css: { order: 2 } }], pseudo: { before: { css: { content: '"x"' } } } } } },
    shell: { parts: { root: { container: true }, body: { css: { order: 3 } } } },
    field: { axes: { size: { $default: "sm", $responsive: ["md"], sm: { css: { height: 1 } }, lg: { css: { height: 2 } } } }, element: "input", css: { color: "red" } },
  },
};

const RING: R = { focusVisible: { css: { boxShadow: "0 0 0 3px #00f" } } };
const WIDE: R = { focusVisible: { css: { boxShadow: "0 0 0 4px #00f", outlineOffset: 2 } } };
/** Forced-colors fixes one selector list holds for several parts: an instance part's beside a component's, whichever stands first, and two values of one axis on one part. */
export const SHARED_FIX: R = {
  format: 2,
  components: {
    abbey: { parts: { root: { css: { display: "block" } }, item: { instance: "button", css: { order: 1 }, states: RING } } },
    button: { axes: { kind: { a: { states: RING }, b: { states: RING } } }, css: { display: "block" }, states: { selected: { css: { background: "#ff0" } } } },
    // a ring at another offset, so a list of its own, which a component's part starts
    quay: { css: { display: "block" }, states: WIDE },
    rail: { parts: { root: { css: { display: "block" } }, item: { instance: "button", css: { order: 3 }, states: WIDE } } },
    zed: { parts: { root: { css: { display: "block" }, states: RING }, item: { instance: "button", css: { order: 2 }, states: RING } } },
  },
};

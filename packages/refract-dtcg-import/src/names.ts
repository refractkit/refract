import { COLOUR_CHILD_NAMES, RESERVED_TOKEN_NAMES } from "@refractkit/core/query";
export { RESERVED_TOKEN_NAMES };
// Names (ADR 0002 decision 4): a written name is letters, digits, `-` and `_`, starting with a letter or a digit; its kebab form is what clashes are compared on.
/** A name as the grammar writes it: words split as change-case does (`iconButton` is `icon-button`, `Brand Blue` is `brand-blue`), anything else becomes `-`. `_` stays. */
export const kebab = (x: string): string => {
  const k = x
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/[^A-Za-z0-9_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-_]+|-+$/g, "")
    .toLowerCase();
  return k === "" ? "x" : k;
};
/** A segment as the slots' hints are written: kebab-case, and `_` read as `-` (`font_size` is `font-size`). */
export const hintForm = (x: string): string => kebab(x).replace(/_/g, "-");
/** Names a token or a child may not take where it sits: the grammar's own keys, read from core (`RESERVED_TOKEN_NAMES`, and `on` under a colour). They get a trailing `_`. */
export const safe = (name: string, colourChild = false): string => (RESERVED_TOKEN_NAMES.includes(name) || (colourChild && COLOUR_CHILD_NAMES.includes(name as never)) ? `${name}_` : name);

/** The namespace each slot's variables print under (core's subsystem schemas say it; a test holds this table equal to them). */
export const NAMESPACES: Readonly<Record<string, string>> = {
  colors: "color",
  "typography.fontFamily": "font", "typography.fontSize": "text", "typography.fontWeight": "font-weight", "typography.lineHeight": "leading", "typography.letterSpacing": "tracking", "typography.textTransform": "text-transform",
  "layout.spacing": "spacing", "layout.gutters": "gutter", "layout.sizes": "sizes", "layout.aspectRatio": "aspect",
  "borders.width": "border-width", "borders.radius": "radius", "borders.offset": "outline-offset", "borders.style": "border-style",
  "effects.shadow": "shadow", "effects.gradient": "gradient", "effects.blur": "blur", "effects.opacity": "opacity", "effects.zIndex": "z",
  "animation.duration": "duration", "animation.delay": "delay", "animation.easing": "ease", "animation.keyframes": "animate", "animation.animations": "animate", "animation.transitions": "transition",
};
/**
 * The name core compares for `name.clash`: a token's variable without the prefix (the slot's namespace, then the path below it; `_` reads as `-`, as Sass
 * does), a mixin's class. Two addresses with one key would stop the build.
 */
export const printedKey = (address: string, composite = false): string => {
  const slot = composite ? undefined : Object.keys(NAMESPACES).find((k) => address === k || address.startsWith(`${k}.`));
  const parts = slot === undefined ? address.split(".").filter((x) => x !== "mixins") : [NAMESPACES[slot]!, ...address.slice(slot.length + 1).split(".").filter((x) => x !== "")];
  return `${composite ? "." : ""}${parts.map(kebab0).join("-")}`.toLowerCase().replace(/_/g, "-");
};
/** core's kebab of an already written name: it only splits camel case and lowers. */
const kebab0 = (x: string): string => x.replace(/(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/g, "-").toLowerCase();

/** Messages of one kind for many tokens are one message that lists the paths. */
export interface Grouped {
  add(code: string, level: "warning" | "note", subject: string, fix: string, item: string, path?: string): void;
  flush(): void;
}
export const grouper = (messages: { code: string; level: string; path: string; problem: string; fix: string }[]): Grouped => {
  const groups = new Map<string, { code: string; level: string; subject: string; fix: string; items: string[]; path: string }>();
  return {
    add(code, level, subject, fix, item, path = item) {
      const key = `${code}\u0000${subject}`;
      const g = groups.get(key) ?? { code, level, subject, fix, items: [], path };
      if (!g.items.includes(item)) g.items.push(item);
      groups.set(key, g);
    },
    flush() {
      for (const g of groups.values()) {
        const shown = g.items.slice(0, 8).join(", ");
        const problem = g.items.length === 1 ? `${g.subject}: ${g.items[0]}` : `${g.subject} (${g.items.length}): ${shown}${g.items.length > 8 ? `, and ${g.items.length - 8} more` : ""}`;
        messages.push({ code: g.code, level: g.level, path: g.path, problem, fix: g.fix });
      }
      groups.clear();
    },
  };
};

// What the `references` pass (216b) and the `components` pass (217) share about 0.1's recipes: which token a recipe field names (0.1's `RecipeToken`, `core/paths.ts`), the token paths the written
// theme holds, and each domain's recipe field → CSS property table (0.1's `PROPERTY_CSS_MAP`s in `subsystems/<domain>/recipes.ts`, read from its source, not guessed).
import { isObj } from "../path.js";
import { HARMONY_DEGREES, renamesOf } from "./values-colour.js";
import { TOKEN_DOMAINS } from "./domains.js";
import type { Dict } from "../types.js";

const GRAMMAR = ["base", "modes", "when", "ladder", "harmony", "scale", "palette", "live"];
/** The recipe keys that are not a composition field (a condition, a swap, a scope, a block of raw CSS). */
export const NOT_FIELDS = ["breakpoint", "query", "state", "env", "variant", "target", "orientation", "mode", "container", "size", "css", "vars", "within"];
/** A recipe field's token, by domain: `RecipeToken` of 0.1's `core/paths.ts`. The value is a variant of it (`"base"` is the token itself). */
export const FIELD_TOKEN: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  typography: Object.fromEntries(["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "fontStyle", "textTransform", "textDecoration", "textAlign"].map((f) => [f, `typography.${f}`])),
  layout: { paddingY: "layout.spacing", paddingX: "layout.spacing", marginY: "layout.spacing", marginX: "layout.spacing", gap: "layout.spacing", width: "layout.sizes", minWidth: "layout.sizes", maxWidth: "layout.sizes", height: "layout.sizes", minHeight: "layout.sizes", maxHeight: "layout.sizes" },
  effects: { boxShadow: "effects.shadow", backgroundImage: "effects.gradient", opacity: "effects.opacity", blur: "effects.blur", transition: "effects.transitions", zIndex: "effects.zIndex" },
  animation: { duration: "animation.duration", easing: "animation.easing", delay: "animation.delay", keyframes: "animation.keyframes" },
  borders: { width: "borders.width", style: "borders.style", offset: "borders.offset", radius: "borders.radius" },
};

/**
 * A recipe field → the 0.2 `css` properties it writes, per domain (0.1's `PROPERTY_CSS_MAP`, camelCase as 0.2 writes them). A colour recipe's keys are CSS properties already; a borders recipe's
 * depend on its `as` and `side` (`borderProperty`).
 */
export const FIELD_CSS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  typography: Object.fromEntries(Object.keys(FIELD_TOKEN["typography"]!).map((f) => [f, [f]])),
  layout: { paddingY: ["paddingBlock"], paddingX: ["paddingInline"], marginY: ["marginBlock"], marginX: ["marginInline"], gap: ["gap"], background: ["background"], width: ["width"], minWidth: ["minWidth"], maxWidth: ["maxWidth"], height: ["height"], minHeight: ["minHeight"], maxHeight: ["maxHeight"] },
  effects: { boxShadow: ["boxShadow"], backgroundImage: ["backgroundImage"], opacity: ["opacity"], blur: ["filter"], transition: ["transition"], zIndex: ["zIndex"] },
  animation: { keyframes: ["animationName"], duration: ["animationDuration"], easing: ["animationTimingFunction"], delay: ["animationDelay"], iterationCount: ["animationIterationCount"], direction: ["animationDirection"], fillMode: ["animationFillMode"], playState: ["animationPlayState"] },
};
/** The fields whose value is CSS as written, never a token (0.1: layout's `background`, animation's `animation-*` literals). */
export const LITERAL_FIELDS: Readonly<Record<string, readonly string[]>> = { layout: ["background"], animation: ["iterationCount", "direction", "fillMode", "playState"] };

const SIDE: Readonly<Record<string, string>> = { top: "Top", right: "Right", bottom: "Bottom", left: "Left", start: "InlineStart", end: "InlineEnd", inline: "Inline", block: "Block" };
/** A borders recipe aspect's property (0.1's `cssPropertyFor`, camelCase): radius and offset whatever `as`, an outline's own, a side's longhand. */
export function borderProperty(as: string, side: string | undefined, aspect: string): string {
  const cap = aspect.charAt(0).toUpperCase() + aspect.slice(1);
  if (aspect === "radius") return "borderRadius";
  if (aspect === "offset") return "outlineOffset";
  if (as === "outline") return `outline${cap}`;
  return side !== undefined ? `border${SIDE[side] ?? side.charAt(0).toUpperCase() + side.slice(1)}${cap}` : `border${cap}`;
}
/**
 * The token a recipe field's value names, in the written theme: `base` is the token itself, any other value one of its variants. 0.1's `effects.transitions` is 0.2's `animation.transitions` when the domains pass moved it
 * (its base is the group's own value there), and stays where it was when it did not.
 */
export function fieldToken(paths: ReadonlySet<string>, domain: string, field: string, v: string): string | undefined {
  let token = FIELD_TOKEN[domain]?.[field];
  if (token === undefined) return undefined;
  if (token === "effects.transitions" && !paths.has(token) && paths.has("animation.transitions")) token = "animation.transitions";
  if (v === "base") return paths.has(token) ? token : undefined;
  const cand = `${token}.${v}`;
  return paths.has(cand) ? cand : undefined;
}

export const BORDER_ASPECTS = ["width", "style", "offset", "radius", "color"];

/** Every token path the written theme holds, generated ones included (ladder steps, scale steps, harmony members and their ladders, children). */
export function tokenPaths(tree: Dict): Set<string> {
  const out = new Set<string>();
  const add = (path: string, tok: unknown, depth: number): void => {
    out.add(path);
    if (!isObj(tok)) return;
    if (isObj(tok["ladder"]) && Array.isArray(tok["ladder"]["labels"])) for (const l of tok["ladder"]["labels"] as unknown[]) out.add(`${path}.${String(l)}`);
    if (isObj(tok["scale"])) {
      const sc = tok["scale"];
      for (const n of Array.isArray(sc["steps"]) ? (sc["steps"] as unknown[]) : []) out.add(`${path}.${String(n)}`);
      if (isObj(sc["factors"])) for (const n of Object.keys(sc["factors"])) out.add(`${path}.${n}`);
      if (isObj(sc["at"])) for (const n of Object.keys(sc["at"])) out.add(`${path}.${n}`);
    }
    // a structured token's 0.1 `variants` are not migrated yet (they stay as written), and still name its variants
    if (isObj(tok["variants"])) for (const k of Object.keys(tok["variants"])) out.add(`${path}.${k}`);
    if (depth < 3) for (const [k, v] of Object.entries(tok)) if (!GRAMMAR.includes(k) && !k.startsWith("$")) add(`${path}.${k}`, v, depth + 1);
  };
  for (const domain of TOKEN_DOMAINS) {
    const d = tree[domain];
    if (!isObj(d)) continue;
    for (const [name, tok] of Object.entries(d)) {
      if (name === "recipes" || name === "mixins" || name === "lightness") continue;
      add(`${domain}.${name}`, tok, 0);
      if (domain === "colors" && isObj(tok) && tok["harmony"] !== undefined) {
        for (const m of HARMONY_DEGREES(tok["harmony"]).keys()) {
          out.add(`colors.${name}-${m}`);
          if (isObj(tok["ladder"]) && Array.isArray(tok["ladder"]["labels"])) for (const l of tok["ladder"]["labels"] as unknown[]) out.add(`colors.${name}-${m}.${String(l)}`);
        }
      }
    }
  }
  return out;
}

/** Reads 0.1 recipe fields against the written theme: the token a field's bare value names (or undefined: CSS as written), with 216a's renames applied. */
export interface FieldReader {
  readonly paths: Set<string>;
  renamed(path: string): string;
  /** A colour recipe value: the palette it names (`"brand"`, `"brand.text"`), or undefined (a CSS value, `"white"`). */
  colour(v: string): string | undefined;
  /** Any other domain's field: the token its value names (`fontSize: "3xl"` → `typography.fontSize.3xl`), or undefined. */
  token(domain: string, field: string, v: string): string | undefined;
}
export function fieldReader(tree: Dict, old: Dict): FieldReader {
  const paths = tokenPaths(tree);
  const renames = [...renamesOf(old)].sort((a, b) => b[0].length - a[0].length);
  const renamed = (s: string): string => {
    for (const [from, to] of renames) if (s === from || s.startsWith(`${from}.`)) return to + s.slice(from.length);
    return s;
  };
  return {
    paths,
    renamed,
    colour(v) {
      const first = v.split(".")[0]!;
      return paths.has(`colors.${first}`) || renames.some(([f]) => f.startsWith(`colors.${first}.`)) ? renamed(`colors.${v}`) : undefined;
    },
    token(domain, field, v) {
      // a borders recipe's colour is already a token path
      if (domain === "borders" && field === "color") return v.startsWith("colors.") ? renamed(v) : undefined;
      return fieldToken(paths, domain, field, v);
    },
  };
}

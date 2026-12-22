// The `references` pass (step 216b, ADR 0009 decision 5, Q1183): a finishing pass, after `carry`. It walks the 0.2 theme the other passes wrote and rewrites every reference to a full 0.2 path through
// `ctx.edit`, counting each rewrite as `reference`.
//
// 0.1's rules, read from its source and checked against its dist (not guessed):
//  - a `{ ref }` whose path has a dot is absolute (`colors.brand.dark`); `"base"` is the property it is written in; a bare name is that property's own variant (`colors.link` + `"hover"` is
//    `colors.link.hover`). 216a already wrote the bare names it saw in variants and mode entries in full; the rest (a mode entry or an alias `carry` copied) are done here.
//  - a domain's recipe field is a reference by its bare value: a colour field names a palette (`background: "brand"`, `"brand.text"`), any other field of `RecipeToken` (0.1's `core/paths.ts`) names a variant
//    of the token its key maps to (`fontSize: "3xl"` is `typography.fontSize.3xl`, `"base"` the token itself); a value that names no token is CSS (`"white"`, `"900"`) and stays, never a reference.
//  - a `color` held as a bare token path (a shadow layer's, a gradient stop's, a borders recipe's) is a path: the renames apply to it.
//  - what 216a renamed (named tones, harmony palettes, inherited extras) is renamed in every reference.
// A `{ ref }` 0.1 cannot resolve is kept as written, so core's check flags it (Q1210); when two or more tokens of the theme end in its name it is also one `ambiguous-ref` item with the candidates (at most 8 shown), and
// nothing is guessed. `{ external: "--x" }` is `{ var: "--x", ... }` (Q468); a path-form external stays (the parent's renames are not known).
import { formatPath, isObj } from "../path.js";
import { renamesOf } from "./values-colour.js";
import { HARMONY_DEGREES } from "./values-colour.js";
import { TOKEN_DOMAINS } from "./domains.js";
import type { Ctx, Dict, Pass, Segment } from "../types.js";

const GRAMMAR = ["base", "modes", "when", "ladder", "harmony", "scale", "palette", "live"];
/** The recipe keys that are not a composition field (a condition, a swap, a scope, a block of raw CSS). */
const NOT_FIELDS = ["breakpoint", "query", "state", "env", "variant", "target", "orientation", "mode", "container", "size", "css", "vars", "within"];
/** A recipe field's token, by domain: `RecipeToken` of 0.1's `core/paths.ts`. The value is a variant of it (`"base"` is the token itself). */
const FIELD_TOKEN: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  typography: Object.fromEntries(["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "fontStyle", "textTransform", "textDecoration", "textAlign"].map((f) => [f, `typography.${f}`])),
  layout: { paddingY: "layout.spacing", paddingX: "layout.spacing", marginY: "layout.spacing", marginX: "layout.spacing", gap: "layout.spacing", width: "layout.sizes", minWidth: "layout.sizes", maxWidth: "layout.sizes", height: "layout.sizes", minHeight: "layout.sizes", maxHeight: "layout.sizes" },
  effects: { boxShadow: "effects.shadow", backgroundImage: "effects.gradient", opacity: "effects.opacity", blur: "effects.blur", transition: "effects.transitions", zIndex: "effects.zIndex" },
  animation: { duration: "animation.duration", easing: "animation.easing", delay: "animation.delay", keyframes: "animation.keyframes" },
  borders: { width: "borders.width", style: "borders.style", offset: "borders.offset", radius: "borders.radius" },
};
const SHOWN = 8;

/** Every token path the written theme holds, generated ones included (ladder steps, scale steps, harmony members and their ladders, children). */
function tokenPaths(tree: Dict): Set<string> {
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
      if (name === "recipes" || name === "lightness") continue;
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

export const references: Pass = {
  name: "references",
  finishing: true,
  run(ctx: Ctx) {
    const tree = ctx.tree;
    const paths = tokenPaths(tree);
    const renames = [...renamesOf(ctx.old)].sort((a, b) => b[0].length - a[0].length);
    const renamed = (s: string): string => {
      for (const [from, to] of renames) if (s === from || s.startsWith(`${from}.`)) return to + s.slice(from.length);
      return s;
    };
    const isAbsolute = (s: string): boolean => TOKEN_DOMAINS.includes(s.split(".")[0]!) && s.includes(".");
    /** The 0.1 text of each token, to tell a path the author wrote from one 216a completed. */
    const oldText = new Map<string, string>();
    for (const d of TOKEN_DOMAINS) if (isObj(ctx.old[d])) for (const [n, t] of Object.entries(ctx.old[d] as Dict)) oldText.set(`${d}.${n}`, JSON.stringify(t));
    let count = 0;
    const listed = new Set<string>();

    /** One item for a name no single token answers to. */
    const ambiguous = (at: readonly Segment[], name: string): boolean => {
      const cands = [...paths].filter((p) => p.endsWith(`.${name}`)).sort();
      if (cands.length < 2) return false;
      const where = formatPath(at);
      if (!listed.has(where)) {
        listed.add(where);
        const shown = cands.slice(0, SHOWN);
        ctx.item({ kind: "ambiguous-ref", path: at, what: `the reference "${name}" names no token, and ${cands.length} tokens of the theme end in it`, fix: "write the full path of the one you mean (the reference is kept as written, so the check flags it)", entries: [...shown, ...(cands.length > SHOWN ? [`and ${cands.length - SHOWN} more`] : [])] });
      }
      return true;
    };

    /** The token path a `ref` string names where it is written (`enclosing` is the token it sits in), or undefined to keep it. */
    const resolveRef = (s: string, enclosing: string | undefined, at: readonly Segment[]): string | undefined => {
      // a bare name 216a completed (`colors.a.900` from `"900"`) where the theme has no such token: 0.1's text is kept, and a name several tokens end in is listed
      if (enclosing !== undefined && s.startsWith(`${enclosing}.`) && !s.slice(enclosing.length + 1).includes(".") && !paths.has(s) && !(oldText.get(enclosing) ?? "").includes(`"${s}"`)) {
        const bare = s.slice(enclosing.length + 1);
        ambiguous(at, bare);
        return bare;
      }
      if (isAbsolute(s)) {
        const r = renamed(s);
        return r === s ? undefined : r;
      }
      if (s === "base") return enclosing;
      if (!s.includes(".") && enclosing !== undefined) {
        const cand = renamed(`${enclosing}.${s}`);
        if (paths.has(cand)) return cand;
      }
      ambiguous(at, s);
      return undefined;
    };

    const edit = (at: readonly Segment[], value: unknown): void => {
      ctx.edit(at, value);
      count++;
    };

    const walk = (node: unknown, at: Segment[], enclosing: string | undefined): void => {
      if (Array.isArray(node)) {
        node.forEach((x, i) => walk(x, [...at, i], enclosing));
        return;
      }
      if (!isObj(node)) return;
      if (typeof node["ref"] === "string") {
        const r = resolveRef(node["ref"], enclosing, [...at, "ref"]);
        if (r !== undefined) edit([...at, "ref"], r);
      }
      if (typeof node["external"] === "string" && node["external"].startsWith("--")) {
        const { external, ...rest } = node;
        ctx.edit(at, { var: external, ...rest });
        ctx.rewrite("var");
        for (const [k, v] of Object.entries(rest)) walk(v, [...at, k], enclosing);
        return;
      }
      for (const [k, v] of Object.entries(node)) {
        if (k === "ref" && typeof v === "string") continue;
        // a colour held as a bare token path (a shadow layer's, a gradient stop's, a borders recipe's)
        if (k === "color" && typeof v === "string" && v.startsWith("colors.")) {
          const r = renamed(v);
          if (r !== v) edit([...at, k], r);
          continue;
        }
        walk(v, [...at, k], enclosing);
      }
    };

    // a recipe field's bare value, in a domain's `recipes` (and in the `states` / `responsive` entries inside it)
    const recipeFields = (domain: string, node: unknown, at: Segment[]): void => {
      if (Array.isArray(node)) {
        node.forEach((x, i) => recipeFields(domain, x, [...at, i]));
        return;
      }
      if (!isObj(node)) return;
      for (const [k, v] of Object.entries(node)) {
        const here = [...at, k];
        if (k === "css" || k === "vars") {
          walk(v, here, undefined);
          continue;
        }
        if (typeof v === "string" && !NOT_FIELDS.includes(k) && at.length >= 4) {
          const full = domain === "colors" ? colourField(v) : tokenField(domain, k, v);
          if (full !== undefined) edit(here, full);
        } else if (isObj(v) || Array.isArray(v)) recipeFields(domain, v, here);
      }
    };
    const colourField = (v: string): string | undefined => {
      const first = v.split(".")[0]!;
      return paths.has(`colors.${first}`) || renames.some(([f]) => f.startsWith(`colors.${first}.`)) ? renamed(`colors.${v}`) : undefined;
    };
    const tokenField = (domain: string, field: string, v: string): string | undefined => {
      // a borders recipe's colour is already a token path
      if (domain === "borders" && field === "color") return v.startsWith("colors.") && renamed(v) !== v ? renamed(v) : undefined;
      const token = FIELD_TOKEN[domain]?.[field];
      if (token === undefined) return undefined;
      if (v === "base") return paths.has(token) ? token : undefined;
      const cand = `${token}.${v}`;
      return paths.has(cand) ? cand : undefined;
    };

    for (const [key, value] of Object.entries(tree)) {
      if (!isObj(value)) {
        walk(value, [key], undefined);
        continue;
      }
      if (!TOKEN_DOMAINS.includes(key)) {
        walk(value, [key], undefined);
        continue;
      }
      for (const [name, tok] of Object.entries(value)) {
        if (name === "recipes") {
          recipeFields(key, tok, [key, name]);
          continue;
        }
        walk(tok, [key, name], `${key}.${name}`);
      }
    }
    if (count > 0) ctx.rewrite("reference", count);
  },
};

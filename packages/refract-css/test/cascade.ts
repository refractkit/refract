// A small cascade resolver over the sheets the CSS adapter prints, for the retheme oracle (M1.T4.S10): it reads a stylesheet's custom-property rules (layers, `@media`, the selector forms the token block and `retheme` write) and resolves every custom property on one
// element of a small tree, the way the browser does: the layer order first, then specificity, then source order; `var()` substituted per element with its fallback; `initial` and an unset variable guaranteed-invalid; custom properties inherited as computed values.
// It is not a CSS engine: a selector it does not know (a pseudo-class of state, a tag, a combinator other than the descendant) throws, so a printed form it does not read cannot pass by matching nothing; an at-rule other than `@layer` and `@media` is skipped. Nested layers are ordered as CSS orders them.
export interface El {
  attrs: Record<string, string>;
  classes?: string[];
}
export interface Env {
  /** The conditions that are true, as written in the sheet: `(prefers-color-scheme: dark)`. */
  media: string[];
  /** The viewport's width in px; without it no width condition is true. */
  width?: number;
}
/** Whether a media condition holds: a width range (`(width >= 768px)`, `(768px <= width < 64rem)`), or one of the conditions named as true. */
const holds = (cond: string, env: Env): boolean => {
  if (env.media.includes(cond)) return true; // named as true, a width or a container one too
  const range = /^\((?:([\d.]+)(px|r?em) <= )?width(?: (>=|<) ([\d.]+)(px|r?em))?\)$/.exec(cond);
  if (range === null) {
    if (env.width !== undefined && /width/.test(cond)) throw new Error(`cascade: the media condition "${cond}" is not one this resolver knows`);
    return false;
  }
  const px = (n: string, unit: string): number => +n * (unit === "px" ? 1 : 16);
  const [, lo, loUnit, op, n, unit] = range;
  if (env.width === undefined || (lo !== undefined && env.width < px(lo, loUnit!))) return false;
  return op === undefined || (op === "<" ? env.width < px(n!, unit!) : env.width >= px(n!, unit!));
};
interface Rule {
  selectors: string[];
  decls: [string, string][];
  /** The layer's full name; undefined for a rule outside every layer (which beats them all). */
  layer: string | undefined;
  media: string[];
  order: number;
}
export interface Sheet {
  rules: Rule[];
  layers: string[];
}

const strip = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** The widths to read a page at: below, at and above each width the sheets name; none when they name none. */
export const widthsOf = (...sheets: Sheet[]): number[] => [...new Set(sheets.flatMap((s) => s.rules.flatMap((r) => r.media.flatMap((m) => (/width/.test(m) ? [...m.matchAll(/([\d.]+)(px|r?em)/g)].map((x) => +x[1]! * (x[2] === "px" ? 1 : 16)) : [])))))].sort((a, b) => a - b).flatMap((w) => [w - 1, w, w + 1]).filter((w) => w >= 0);

/** Parses sheets in the order they are applied (the layer statement of the first names the order; later layer names are appended). */
export function parseSheets(...sheets: string[]): Sheet {
  const out: Sheet = { rules: [], layers: [] };
  let order = 0;
  const layerName = (parent: string | undefined, name: string): string => {
    const full = parent === undefined ? name : `${parent}.${name}`;
    if (!out.layers.includes(full)) out.layers.push(full);
    return full;
  };
  const block = (text: string, layer: string | undefined, media: string[]): void => {
    let i = 0;
    while (i < text.length) {
      while (i < text.length && /\s/.test(text[i]!)) i++;
      if (i >= text.length) break;
      let j = i;
      while (j < text.length && text[j] !== "{" && text[j] !== ";") j++;
      const prelude = text.slice(i, j).trim();
      if (text[j] === ";" || j >= text.length) {
        if (/^@layer\s/.test(prelude)) for (const n of prelude.replace(/^@layer\s+/, "").split(",")) layerName(layer, n.trim());
        i = j + 1;
        continue;
      }
      let depth = 1;
      let k = j + 1;
      while (k < text.length && depth > 0) {
        if (text[k] === "{") depth++;
        else if (text[k] === "}") depth--;
        k++;
      }
      const body = text.slice(j + 1, k - 1);
      if (prelude.startsWith("@layer")) block(body, layerName(layer, prelude.replace(/^@layer\s+/, "").trim()), media);
      else if (prelude.startsWith("@media")) block(body, layer, [...media, prelude.replace(/^@media\s+/, "").trim()]);
      else if (!prelude.startsWith("@")) {
        // a style rule: its own declarations only (a nested block is skipped)
        const decls: [string, string][] = [];
        let d = 0;
        let cur = "";
        for (const ch of body) {
          if (ch === "{") d++;
          if (ch === "}") d--;
          if (d === 0 && ch === ";") {
            decls.push(...declOf(cur));
            cur = "";
          } else if (d === 0 || ch === "{" || ch === "}") cur += ch;
        }
        decls.push(...declOf(cur));
        out.rules.push({ selectors: splitTop(prelude, ","), decls: decls.filter(([n]) => n.startsWith("--")), layer, media, order: order++ });
      }
      i = k;
    }
  };
  for (const s of sheets) block(strip(s), undefined, []);
  return out;
}
const declOf = (s: string): [string, string][] => {
  const at = s.indexOf(":");
  return at < 0 || s.includes("{") ? [] : [[s.slice(0, at).trim(), s.slice(at + 1).trim()]];
};
/** Splits at a top-level separator (outside parentheses and brackets). */
function splitTop(s: string, sep: string | RegExp): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth--;
    if (depth === 0 && (typeof sep === "string" ? ch === sep : sep.test(ch))) {
      if (cur.trim() !== "") parts.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim() !== "") parts.push(cur.trim());
  return parts;
}

type Spec = [number, number, number];
type Key = [number[], Spec, number];
/**
 * The rank of a layer, as CSS orders nested layers: one number per segment of its name, the position of that (sub)layer among the layers by first mention; a rule directly in a layer beats the layer's own
 * sublayers (the shorter list wins when one is the start of the other); a rule outside every layer beats all of them.
 */
const rankOf = (sheet: Sheet, name: string | undefined): number[] => {
  if (name === undefined) return [Number.MAX_SAFE_INTEGER];
  const parts = name.split(".");
  return parts.map((_, i) => {
    const prefix = parts.slice(0, i + 1).join(".");
    return sheet.layers.findIndex((n) => n === prefix || n.startsWith(prefix + "."));
  });
};
const cmpRank = (a: number[], b: number[]): number => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return b.length - a.length; // the shorter name is the layer's own rules, which beat its sublayers
};
/** Later layer, then higher specificity, then later in the source. */
const beats = (a: Key, b: Key): boolean => (cmpRank(a[0], b[0]) || cmp(a[1], b[1]) || a[2] - b[2]) > 0;
interface Hit {
  ok: boolean;
  spec: Spec;
}
const no: Hit = { ok: false, spec: [0, 0, 0] };
const add = (a: Spec, b: Spec): Spec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cmp = (a: Spec, b: Spec): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** One compound selector against the last element of a chain: `:root`, `.class`, `[a]`, `[a="v"]`, `:where(...)`, `:is(...)`, `:not(...)` (each of whose arguments may be a complex selector), `*`. */
function compound(sel: string, chain: El[]): Hit {
  const el = chain[chain.length - 1]!;
  const isRoot = chain.length === 1;
  let spec: Spec = [0, 0, 0];
  let i = 0;
  const inner = (from: number): [string, number] => {
    let depth = 1;
    let k = from;
    while (k < sel.length && depth > 0) {
      if (sel[k] === "(") depth++;
      else if (sel[k] === ")") depth--;
      k++;
    }
    return [sel.slice(from, k - 1), k];
  };
  while (i < sel.length) {
    const rest = sel.slice(i);
    let m: RegExpExecArray | null;
    if (rest.startsWith("*")) i++;
    else if ((m = /^:root\b/.exec(rest))) {
      if (!isRoot) return no;
      spec = add(spec, [0, 1, 0]);
      i += m[0].length;
    } else if ((m = /^\[([\w-]+)(?:="([^"]*)")?\]/.exec(rest))) {
      const have = el.attrs[m[1]!];
      if (have === undefined || (m[2] !== undefined && have !== m[2])) return no;
      spec = add(spec, [0, 1, 0]);
      i += m[0].length;
    } else if (rest.startsWith(":where(")) {
      const [body, next] = inner(i + 7);
      if (!anyOf(body, chain).ok) return no;
      i = next;
    } else if (rest.startsWith(":is(")) {
      const [body, next] = inner(i + 4);
      const h = anyOf(body, chain);
      if (!h.ok) return no;
      // the specificity of the most specific argument, matched or not: every argument here is one class
      spec = add(spec, h.spec);
      i = next;
    } else if (rest.startsWith(":not(")) {
      const [body, next] = inner(i + 5);
      const h = anyOf(body, chain);
      if (h.ok) return no;
      spec = add(spec, notSpec(body));
      i = next;
    } else if ((m = /^\.([\w-]+)/.exec(rest))) {
      if (!(el.classes ?? []).includes(m[1]!)) return no;
      spec = add(spec, [0, 1, 0]);
      i += m[0].length;
    } else throw new Error(`cascade: the selector form "${rest}" (in "${sel}") is not one this resolver knows`);
  }
  return { ok: true, spec };
}
const anyOf = (body: string, chain: El[]): Hit => {
  let best: Hit = no;
  for (const part of splitTop(body, ",")) {
    const h = complex(part, chain);
    if (h.ok && (!best.ok || cmp(h.spec, best.spec) > 0)) best = h;
  }
  return best;
};
/** The specificity `:not(x)` adds: that of its most specific argument (`:where` inside counts for nothing). */
function notSpec(body: string): Spec {
  let best: Spec = [0, 0, 0];
  for (const part of splitTop(body, ",")) {
    const n = [...part.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, "").matchAll(/:root|\[[^\]]*\]/g)].length;
    const s: Spec = [0, n, 0];
    if (cmp(s, best) > 0) best = s;
  }
  return best;
}

/** A complex selector (compounds separated by the descendant combinator) against the last element of a chain. */
function complex(sel: string, chain: El[]): Hit {
  if (/[>+~]/.test(sel.replace(/\[[^\]]*\]/g, ""))) throw new Error(`cascade: the combinator in "${sel}" is not one this resolver knows`);
  const parts = splitTop(sel, /\s/);
  const at = (pi: number, ei: number): Hit => {
    const h = compound(parts[pi]!, chain.slice(0, ei + 1));
    if (!h.ok) return no;
    if (pi === 0) return h;
    let best: Hit = no;
    for (let up = ei - 1; up >= 0; up--) {
      const r = at(pi - 1, up);
      if (r.ok && (!best.ok || cmp(r.spec, best.spec) > 0)) best = r;
    }
    return best.ok ? { ok: true, spec: add(h.spec, best.spec) } : no;
  };
  return at(parts.length - 1, chain.length - 1);
}

/** The computed custom properties of the last element of `chain` (the first is the root element). */
export function resolve(sheet: Sheet, chain: El[], env: Env): Map<string, string> {
  const computed: Map<string, string | undefined>[] = [];
  const parent = (n: number): Map<string, string | undefined> => (n === 0 ? new Map() : computed[n - 1]!);
  for (let n = 0; n < chain.length; n++) {
    const sub = chain.slice(0, n + 1);
    const won = new Map<string, { text: string; key: Key }>();
    for (const r of sheet.rules) {
      if (!r.media.every((m) => holds(m, env))) continue;
      let best: Hit = no;
      for (const s of r.selectors) {
        const h = complex(s, sub);
        if (h.ok && (!best.ok || cmp(h.spec, best.spec) > 0)) best = h;
      }
      if (!best.ok) continue;
      for (const [name, text] of r.decls) {
        const key: Key = [rankOf(sheet, r.layer), best.spec, r.order];
        const have = won.get(name);
        if (have === undefined || beats(key, have.key)) won.set(name, { text, key });
      }
    }
    const here = new Map<string, string | undefined>(parent(n));
    const memo = new Map<string, string | undefined>();
    const busy = new Set<string>();
    const valueOf = (name: string): string | undefined => {
      if (!won.has(name)) return parent(n).get(name);
      if (memo.has(name)) return memo.get(name);
      if (busy.has(name)) return undefined;
      busy.add(name);
      const text = won.get(name)!.text;
      const v = text === "initial" || text === "unset" ? undefined : substitute(text, valueOf);
      busy.delete(name);
      memo.set(name, v);
      return v;
    };
    for (const name of won.keys()) here.set(name, valueOf(name));
    computed.push(here);
  }
  const last = computed[computed.length - 1]!;
  return new Map([...last].flatMap(([k, v]) => (v === undefined ? [] : [[k, v] as [string, string]])));
}

/** `var(--x, fallback)` replaced by the variable's value, or the fallback when it has none; undefined (guaranteed-invalid) when it has neither. */
function substitute(text: string, valueOf: (name: string) => string | undefined): string | undefined {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const at = text.indexOf("var(", i);
    if (at < 0 || (at > 0 && /[\w-]/.test(text[at - 1]!))) {
      if (at < 0) {
        out += text.slice(i);
        break;
      }
      out += text.slice(i, at + 4);
      i = at + 4;
      continue;
    }
    out += text.slice(i, at);
    let depth = 1;
    let k = at + 4;
    while (k < text.length && depth > 0) {
      if (text[k] === "(") depth++;
      else if (text[k] === ")") depth--;
      k++;
    }
    const body = text.slice(at + 4, k - 1);
    const comma = body.indexOf(",");
    const name = (comma < 0 ? body : body.slice(0, comma)).trim();
    const v = valueOf(name);
    if (v !== undefined) out += v;
    else if (comma >= 0) {
      const f = substitute(body.slice(comma + 1).trim(), valueOf);
      if (f === undefined) return undefined;
      out += f;
    } else return undefined;
    i = k;
  }
  return out.replace(/\s+/g, " ").trim();
}

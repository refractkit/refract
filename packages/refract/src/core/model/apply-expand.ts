// `apply` expansion (ADR 0004 decision 2, Q1014, Q1025; M1.T6.S27b): each `apply` string in components, mixins and global elements becomes the `css`, `states`, `at` or
// `when` content a hand-written block would hold, so every later check (references, literals, kinds, duplicates, bands, guards, layers) reads it as written. Run per theme
// layer before the layers merge (Q1025), so a child overrides one utility of its parent by path, as it overrides `css`.
// An unconditioned utility joins the holder's `css`; a conditioned one joins the block of the same condition wherever the holder writes it (nested forms included),
// else a new block in the plain form: one state → `states.<name>`, one breakpoint or container → `at.<key>`, anything else a `when` entry. The holder's own condition is
// not repeated (`states.hover.apply: "hover:…"` is the hover block itself). In `css`, apply's declarations come first and a shorthand before its longhands, so a `css`
// key and a longer utility win as written. A property `apply` and `css` both set under one condition, or two utilities set, is the duplicate error.
import { CODES } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { isPlain } from "../schema/builder.js";
import { formatPath } from "../schema/path.js";
import type { PathSegment } from "../schema/path.js";
import { parseApply } from "../apply.js";
import type { ApplyCondition, ApplyDeclaration, ApplyIndex } from "../apply.js";
import { conditionKey, parseIf } from "./condition.js";
import { longhandsOf, overlaps } from "./longhands.js";
import { maxKeyBound } from "../grammar/width-key.js";

type Dict = Record<string, unknown>;
/** A deep copy of plain data (no structuredClone: the build runs in an empty context). */
const clone = <T>(v: T): T => (Array.isArray(v) ? (v.map(clone) as T) : isPlain(v) ? (Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) as T) : v);
const asList = (v: unknown): unknown[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

/** The raw `if` of a parsed condition. */
export function ifOf(c: ApplyCondition): Dict {
  const out: Dict = {};
  if (c.state) out["state"] = c.state.length === 1 ? c.state[0] : [...c.state];
  if (c.at) out["at"] = c.at.min !== undefined && c.at.max === undefined ? c.at.min : { ...c.at };
  if (c.container) out["container"] = { ...c.container };
  if (c.mode) out["mode"] = { ...c.mode };
  if (c.env) {
    // a direction is `{ dir }` in the condition grammar
    const e = c.env.map((x) => (x === "rtl" || x === "ltr" ? { dir: x } : x));
    out["env"] = e.length === 1 ? e[0] : e;
  }
  return out;
}
/** Two raw `if`s ANDed, shallowly: states and environments unite, the rest merge (the conditions `apply` writes and the blocks it searches). */
function andIf(a: Dict, b: Dict): Dict {
  const out: Dict = { ...a };
  for (const [k, v] of Object.entries(b)) {
    if (k === "state" || k === "env") {
      const all = [...new Set([...asList(out[k]), ...asList(v)])];
      out[k] = all.length === 1 ? all[0] : all;
    } else if (isPlain(out[k]) && isPlain(v)) out[k] = { ...(out[k] as Dict), ...v };
    else out[k] = v;
  }
  return out;
}
/** `c` without what the holder's condition already holds (`hover:` inside `states.hover`). */
function minus(c: ApplyCondition, holder: Dict): ApplyCondition {
  const has = asList(holder["state"]).map(String);
  const env = asList(holder["env"]).map(String);
  const out: { -readonly [K in keyof ApplyCondition]: ApplyCondition[K] } = {};
  const state = (c.state ?? []).filter((s) => !has.includes(s));
  if (state.length > 0) out.state = state;
  if (c.at !== undefined && !(typeof holder["at"] === "string" && c.at.max === undefined && c.at.min === holder["at"])) out.at = c.at;
  if (c.container !== undefined) {
    const own = isPlain(holder["container"]) ? (holder["container"] as Dict) : {};
    const rest = Object.fromEntries(Object.entries(c.container).filter(([k, v]) => own[k] !== v));
    if (Object.keys(rest).length > 0) out.container = rest;
  }
  if (c.mode !== undefined) {
    const own = isPlain(holder["mode"]) ? (holder["mode"] as Dict) : {};
    const rest = Object.fromEntries(Object.entries(c.mode).filter(([k, v]) => own[k] !== v));
    if (Object.keys(rest).length > 0) out.mode = rest;
  }
  const e = (c.env ?? []).filter((x) => !env.includes(x));
  if (e.length > 0) out.env = e;
  return out;
}
const keyOf = (cond: unknown, component: string | undefined): string | undefined => {
  try {
    const o = component !== undefined ? { component } : {};
    return conditionKey(parseIf(cond as never, o), o);
  } catch {
    return undefined;
  }
};
const atKeyIf = (k: string): Dict => {
  const m = /^@([^/]+)\/(.+)$/.exec(k);
  const max = maxKeyBound(k);
  return m ? { container: { [m[1]!]: m[2]! } } : max !== undefined ? { at: { max } } : { at: k };
};
/** The longhands one utility sets (`rounded-s`: two corners). */
const breadthOf = (ds: readonly ApplyDeclaration[]): ReadonlySet<string> => new Set(ds.flatMap((d) => [...longhandsOf(d.property)]));
/** Whether every longhand of `a` is one of `b`'s, and `b` has more. */
const inside = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => a.size < b.size && [...a].every((x) => b.has(x));
/**
 * The wider utility before the narrower, else as written (`px-lg p-md` prints padding, then padding-inline; `rounded-tl-md rounded-s-lg` the side, then the corner): each goes in
 * before the first one it covers. `breadth`: the longhands of the utility that wrote a declaration.
 */
function shorthandsFirst(ds: readonly ApplyDeclaration[], breadth: (d: ApplyDeclaration) => number): ApplyDeclaration[] {
  const out: ApplyDeclaration[] = [];
  for (const d of ds) {
    // `d` covers `o` when they meet and `d` sets more longhands (padding over padding-inline, whose sides are logical)
    const n = breadth(d);
    const i = out.findIndex((o) => o.property !== d.property && overlaps(d.property, o.property) && n > breadth(o));
    if (i < 0) out.push(d);
    else out.splice(i, 0, d);
  }
  return out;
}

export interface Expanded {
  readonly theme: Dict;
  readonly messages: Message[];
  /** A path the expansion wrote (a `css` property or a block it created) → the `apply` it came from and the utility. */
  readonly origins: ReadonlyMap<string, { readonly path: string; readonly utility: string }>;
}

/** Expands every `apply` of `raw` (one theme layer, or a merged theme); `raw` is not changed. */
export function expandApply(raw: Dict, ix: ApplyIndex): Expanded {
  const theme = clone(raw);
  const messages: Message[] = [];
  const origins = new Map<string, { path: string; utility: string }>();
  const msg = (code: keyof typeof CODES, path: string, problem: string, fix: string): Message => ({ code, level: CODES[code].level, path, problem, fix });

  /** The blocks under `h`, to any depth, each with its condition relative to `h`. */
  const blocksOf = (h: Dict, at: PathSegment[], rel: Dict, out: [Dict, PathSegment[], Dict][]): void => {
    for (const kind of ["states", "at"] as const)
      if (isPlain(h[kind]))
        for (const [name, b] of Object.entries(h[kind] as Dict))
          if (isPlain(b)) {
            const r = andIf(rel, kind === "states" ? { state: name } : atKeyIf(name));
            out.push([b, [...at, kind, name], r]);
            blocksOf(b, [...at, kind, name], r, out);
          }
    if (Array.isArray(h["when"]))
      for (const [i, e] of (h["when"] as unknown[]).entries())
        if (isPlain(e) && isPlain(e["if"])) {
          const r = andIf(rel, e["if"] as Dict);
          out.push([e, [...at, "when", i], r]);
          blocksOf(e, [...at, "when", i], r, out);
        }
  };

  /** The block of `c` in holder `h`: itself when unconditioned; an existing block of the same condition, any depth; else a new one in the plain form. */
  const blockFor = (h: Dict, at: PathSegment[], c: ApplyCondition, component: string | undefined, origin: { path: string; utility: string }): [Dict, PathSegment[]] => {
    if (Object.keys(c).length === 0) return [h, at];
    const want = ifOf(c);
    const key = keyOf(want, component);
    if (key !== undefined) {
      const all: [Dict, PathSegment[], Dict][] = [];
      blocksOf(h, at, {}, all);
      const hit = all.find(([, , r]) => keyOf(r, component) === key);
      if (hit) return [hit[0], hit[1]];
    }
    const keys = Object.keys(c);
    let made: [Dict, PathSegment[]];
    if (keys.length === 1 && c.state?.length === 1) {
      const g = (h["states"] ??= {}) as Dict;
      made = [(g[c.state[0]!] ??= {}) as Dict, [...at, "states", c.state[0]!]];
    } else if (keys.length === 1 && ((c.at !== undefined && c.at.max === undefined) || (c.container !== undefined && Object.keys(c.container).length === 1))) {
      const name = c.at !== undefined ? c.at.min! : `@${Object.keys(c.container!)[0]}/${Object.values(c.container!)[0]}`;
      const g = (h["at"] ??= {}) as Dict;
      made = [(g[name] ??= {}) as Dict, [...at, "at", name]];
    } else {
      const list = (h["when"] ??= []) as unknown[];
      const entry: Dict = { if: want };
      list.push(entry);
      made = [entry, [...at, "when", list.length - 1]];
    }
    origins.set(formatPath(made[1]), origin);
    return made;
  };

  const expand = (h: Dict, at: PathSegment[], holderIf: Dict, component: string | undefined): void => {
    const text = h["apply"] as string;
    delete h["apply"];
    const applyPath = formatPath([...at, "apply"]);
    const parsed = parseApply(text, ix);
    for (const p of parsed.problems) messages.push(msg("value.unknown-utility", applyPath, `${p.text}: ${p.problem}`, p.fix));
    // per block: apply's own declarations (to put before css) and which utility set each property
    type Slot = { decls: ApplyDeclaration[]; by: Map<string, { text: string; sets: ReadonlySet<string> }> };
    const own = new Map<Dict, Slot>();
    for (const u of parsed.utilities) {
      if (u.two) messages.push(msg("value.two-meanings", applyPath, `${u.text} ${u.two.problem}`, u.two.fix));
      const cond = minus(u.condition, holderIf);
      const origin = { path: applyPath, utility: u.text };
      const [block, blockAt] = blockFor(h, at, cond, component, origin);
      const slot: Slot = own.get(block) ?? { decls: [], by: new Map() };
      own.set(block, slot);
      const css = isPlain(block["css"]) ? (block["css"] as Dict) : {};
      const under = Object.keys(cond).length > 0 ? " under one condition" : "";
      const sets = breadthOf(u.declarations);
      for (const d of u.declarations) {
        const prior = slot.by.get(d.property);
        if (prior !== undefined) {
          // a corner inside a side (`rounded-ss-lg` beside `rounded-s-md`): the corner wins, in either order, as `pl` over `px`. Of corners only, whose sides came after them: `size-md` beside `w-lg` is the error it was
          const corner = d.property.endsWith("Radius");
          if (corner && inside(prior.sets, sets)) continue;
          if (!(corner && inside(sets, prior.sets))) {
            messages.push(msg("condition.duplicate", applyPath, `${u.text} and ${prior.text} both set ${d.property}${under}`, "keep one of them"));
            continue;
          }
          slot.decls[slot.decls.findIndex((x) => x.property === d.property)] = d;
          slot.by.set(d.property, { text: u.text, sets });
          origins.set(formatPath([...blockAt, "css", d.property]), origin);
          continue;
        }
        if (css[d.property] !== undefined) {
          messages.push(msg("condition.duplicate", applyPath, `${u.text} sets ${d.property}, which css sets too${under}`, `keep one: drop ${u.text} from apply, or ${d.property} from css`));
          continue;
        }
        slot.decls.push(d);
        slot.by.set(d.property, { text: u.text, sets });
        origins.set(formatPath([...blockAt, "css", d.property]), origin);
      }
    }
    for (const [block, slot] of own) {
      if (slot.decls.length === 0) continue;
      const css = isPlain(block["css"]) ? (block["css"] as Dict) : {};
      const breadth = (d: ApplyDeclaration): number => slot.by.get(d.property)!.sets.size;
      block["css"] = { ...Object.fromEntries(shorthandsFirst(slot.decls, breadth).map((d) => [d.property, typeof d.value === "string" ? d.value : { ...d.value }])), ...css };
    }
  };

  /** Every holder below `node`, each with its condition: its nested holders first, so a nested `apply` stays its own. `$` keys hold metadata, never content. */
  const walk = (node: unknown, at: PathSegment[], cond: Dict, component: string | undefined): void => {
    if (Array.isArray(node)) {
      node.forEach((x, i) => walk(x, [...at, i], cond, component));
      return;
    }
    if (!isPlain(node)) return;
    const parent = at[at.length - 1];
    for (const [k, v] of Object.entries(node)) {
      // a part or an axis value may be named `apply`: only a string `apply` is the utility list
      if ((k === "apply" && typeof v === "string") || k === "css" || k === "vars" || k === "if" || k.startsWith("$")) continue;
      if (k === "when" && Array.isArray(v)) {
        v.forEach((e, i) => walk(e, [...at, k, i], isPlain(e) && isPlain(e["if"]) ? andIf(cond, e["if"] as Dict) : cond, component));
        continue;
      }
      walk(v, [...at, k], parent === "states" ? andIf(cond, { state: k }) : parent === "at" ? andIf(cond, atKeyIf(k)) : cond, component);
    }
    if (typeof node["apply"] === "string") expand(node, at, cond, component);
  };

  if (isPlain(theme["components"])) for (const [name, c] of Object.entries(theme["components"] as Dict)) walk(c, ["components", name], {}, name === "mixins" ? undefined : name);
  if (isPlain(theme["globals"]) && isPlain((theme["globals"] as Dict)["elements"])) walk((theme["globals"] as Dict)["elements"], ["globals", "elements"], {}, undefined);
  for (const [k, v] of Object.entries(theme)) if (k !== "components" && k !== "globals" && isPlain(v) && isPlain((v as Dict)["mixins"])) walk((v as Dict)["mixins"], [k, "mixins"], {}, undefined);
  return { theme, messages, origins };
}

/** A message a later pass reports at a path the expansion wrote points back at the `apply` that wrote it, naming the utility (the longest matching path wins). */
export function remapApply(m: Message, origins: Expanded["origins"]): Message {
  if (origins.size === 0) return m;
  let best: { path: string; utility: string } | undefined;
  let len = -1;
  for (const [path, o] of origins)
    if ((m.path === path || m.path.startsWith(`${path}.`) || m.path.startsWith(`${path}[`)) && path.length > len) {
      best = o;
      len = path.length;
    }
  return best === undefined ? m : { ...m, path: best.path, problem: `${best.utility}: ${m.problem}` };
}

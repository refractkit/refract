// Components to entries (ADR 0004 d1–d4, d6; plan M1.T5.S1; spec docs/steps/139-m1-t5-s0-components-spec.md §1): every component part,
// component mixin and foundation mixin of the merged theme is lowered to flat entries, each with its owner, part, one canonical condition
// (every enclosing `states`, `at`, `when`, `pseudo` and axis-value key ANDed in), its declarations, `use`, `sets` and the raw path that wrote it.
// The order of the entries is the S0 expansion order: it fixes `source` paths and diagnostics, never a winner (A0004.6; the order pass decides).
// Shape is the grammar's; this pass reports what the shape can't hold: a key repeated or contradicted on a nested path (Q866), `depth` outside a `nests: true` component (Q553). Band, `not`, order, tier and
// the `Rule`s are T5.S2/S3's; mixin contributions are T5.S1 part 2's (`composeEntries`).
import { anchorName, kebab } from "../names/index.js";
import { responsiveAxes } from "./responsive.js";
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { isPlain, nearest } from "../schema/builder.js";
import { formatPath } from "../schema/path.js";
import { canonicalize, conditionKey, ConditionError, parseIf } from "./condition.js";
import { checkSelectorKey, endsInPseudoElement, splitSelector } from "./selector.js";
import { cssExpr, ValueError } from "./tokens.js";
import { widthPx } from "../grammar/width.js";
import { canonBound, maxKeyBound } from "../grammar/width-key.js";
import type { AxisInfo, Condition, Context, Declaration, Env, Mut, Owner, Range, Rule, SetsRef, Source, StateSet, Subject, Token, Within } from "./types.js";

type Dict = Record<string, unknown>;

/** One lowered entry. `condition` is canonical and component-qualified; `within.depth` stays in it (identity drops it). */
export interface Entry {
  readonly owner: Owner;
  /** The part's local name, for an owner of kind `part`. */
  readonly part?: string;
  readonly condition: Condition;
  /** `css` then `vars`; a variable is the property `--` + its path, as a `{ local }` read names it (`--components.button.pad`). */
  readonly declarations: readonly Declaration[];
  /** The mixin paths written at this entry, in order. */
  readonly use?: readonly string[];
  readonly sets?: SetsRef;
  readonly source: Source;
}
export interface Lowered {
  readonly entries: readonly Entry[];
  readonly messages: readonly Message[];
  /** The `$responsive` keys written; `model/responsive.ts` lowers them into breakpoint rules. */
  readonly responsive: readonly string[];
}

const msg = (code: Code, path: string, problem: string, fix: string): Message => ({ code, level: CODES[code].level, path, problem, fix });
/** A raw path with more keys, each written as C9 writes it (`at["@card/md"]`, `when[0]`). */
const q = (s: string): string => JSON.stringify(s);
const sub = (base: string, ...keys: (string | number)[]): string => base + formatPath(["_", ...keys]).slice(1);

/** The keys of a part, a mixin and a content block that are not condition groups; `pseudo` is a part's and a mixin's only. */
const COMPONENT_OWN = ["axes", "nests", "parts", "$description", "$extensions"];
const MIXIN_KEYS = ["css", "apply", "use", "when", "vars", "pseudo", "states", "at", "$description", "$extensions"];
/** Keys of a `components` block or a domain slice that are not components or slots. */
const NOT_DOMAINS = new Set(["format", "extends", "brands", "modes", "states", "breakpoints", "containers", "components", "globals", "utilities", "presets", "rootSize", "external", "name", "$description", "$extensions", "$schema"]);

// ---- the AND on a path (S0 §1.3, Q866)

const ENV_PAIRS: readonly [string, string][] = [["rtl", "ltr"], ["reduced-motion", "motion-safe"]];
const envKey = (e: Env): string => (typeof e === "string" ? e : e.dir);

/**
 * `outer ∧ inner` for a nested path: maps and lists union; a key that holds one value on a path written again is `condition.repeated`, two
 * values of one map name `condition.contradicts`. `at(key)` is the raw path of the inner key. Returns the canonical AND, or undefined after
 * pushing the message (the caller skips the subtree).
 */
export interface Origin {
  /** The raw path that wrote the key. */
  readonly path: string;
  /** Written by no key: the `within` of the carrier a per-part axis block reads. */
  readonly implicit?: boolean;
}
export function andCondition(outer: Condition, inner: Condition, at: (...keys: string[]) => string, where: (key: string) => Origin, out: Message[]): Condition | undefined {
  const repeated = (keys: string[], what: string, fix: string): undefined => {
    const o = where(keys[0]!);
    if (o.implicit)
      out.push(msg("condition.repeated", at(...keys), `this block already reads the carrier (${o.path}), so a second within can't be added here`, "move the entry to a when of the part with within: { part, axis, state } holding both reads"));
    else out.push(msg("condition.repeated", at(...keys), `${what} is already set on this path (at ${o.path})`, fix));
    return undefined;
  };
  const contra = (keys: string[], what: string): undefined => {
    out.push(msg("condition.contradicts", at(...keys), `${what} contradicts the condition at ${where(keys[0]!).path}, so the entry never matches`, "drop the entry, or move it out of the enclosing condition"));
    return undefined;
  };
  const r: Mut<Condition> = { ...outer };
  // state
  if (inner.state) {
    const o: StateSet = outer.state ?? {};
    const have = [...(o.all ?? []), ...(o.any ?? [])];
    for (const s of [...(inner.state.all ?? []), ...(inner.state.any ?? [])]) if (have.includes(s)) return repeated(["state"], `the state ${s}`, "drop the inner one");
    if (inner.state.any && o.any) return repeated(["state"], "a second state: { any }", "write one any, or declare an alias in the top-level states");
    r.state = { ...((o.all || inner.state.all) && { all: [...(o.all ?? []), ...(inner.state.all ?? [])] }), ...((o.any || inner.state.any) && { any: [...(o.any ?? []), ...(inner.state.any ?? [])] }) };
  }
  // maps
  for (const key of ["aria", "data", "axis", "mode"] as const) {
    const i = inner[key] as Readonly<Record<string, string | true>> | undefined;
    if (!i) continue;
    const o = (outer[key] ?? {}) as Readonly<Record<string, string | true>>;
    for (const [n, v] of Object.entries(i)) {
      if (!(n in o)) continue;
      const w = o[n]!;
      if (w === v || (key === "data" && (w === "" || v === ""))) return repeated([key, n], `${key} ${n}`, `write ${n} once`);
      return contra([key, n], `${key} ${n}: ${String(v)}`);
    }
    r[key] = { ...o, ...i } as never;
  }
  if (inner.container) {
    const o = outer.container ?? {};
    for (const n of Object.keys(inner.container)) if (n in o) return repeated(["container", n], `the container ${n}`, "write one range for it ({ min, max })");
    r.container = { ...o, ...inner.container };
  }
  if (inner.at) {
    if (outer.at) return repeated(["at"], "a breakpoint range", 'write one range in a when: { if: { at: { min: "md", max: "lg" } } }');
    r.at = inner.at;
  }
  if (inner.env) {
    const o = outer.env ?? [];
    const keys = o.map(envKey);
    for (const e of inner.env) {
      const k = envKey(e);
      if (keys.includes(k)) return repeated(["env"], `env ${k}`, "drop the inner one");
      const pair = ENV_PAIRS.find((p) => p.includes(k));
      if (pair && keys.includes(pair[0] === k ? pair[1] : pair[0])) return contra(["env"], `env ${k}`);
    }
    r.env = [...o, ...inner.env];
  }
  for (const key of ["has", "within"] as const) {
    if (!inner[key]) continue;
    if (outer[key]) return repeated([key], `a ${key} read`, `write one ${key} holding both reads`);
    r[key] = inner[key] as never;
  }
  if (inner.pseudo !== undefined) {
    if (outer.pseudo !== undefined) return repeated(["pseudo"], "a pseudo-element", "drop the inner one");
    r.pseudo = inner.pseudo;
  }
  return canonicalize(r as Condition);
}

// ---- the axes registry (A0004.1)

/** One axis as written: its values in order, its default (absent for an on/off axis: off), its carrier parts, and its value map's content. */
export interface AxisRead {
  values: (string | true)[];
  default?: string;
  carriers: string[];
  carrierList: boolean;
  /** The key that names the carriers (`$part`, or `part` in the long form), when written. */
  carrierKey?: string;
  /** `$responsive` (`responsive` in the long form) is written: the responsive pass lowers it. */
  responsive?: string;
  content: [string, Dict][];
}
export function readAxis(a: unknown): AxisRead {
  if (Array.isArray(a)) {
    if (a.length === 1 && a[0] === true) return { values: [true], carriers: ["root"], carrierList: false, content: [] };
    const values = a.map(String);
    return { values, default: values[0], carriers: ["root"], carrierList: false, content: [] };
  }
  const o = isPlain(a) ? a : {};
  const carrierOf = (p: unknown): [string[], boolean] => (Array.isArray(p) ? [p.map(String), true] : typeof p === "string" ? [[p], false] : [["root"], false]);
  const long = "values" in o;
  const pk = long ? "part" : "$part";
  const rk = long ? "responsive" : "$responsive";
  const [carriers, carrierList] = carrierOf(o[pk]);
  const extra = { carriers, carrierList, ...(o[pk] !== undefined && { carrierKey: pk }), ...(o[rk] !== undefined && o[rk] !== false && { responsive: rk }) };
  if (long) {
    const vs = Array.isArray(o["values"]) ? (o["values"] as unknown[]) : [];
    if (vs.length === 1 && vs[0] === true) return { values: [true], ...extra, content: [] };
    const values = vs.map(String);
    return { values, default: o["default"] !== undefined ? String(o["default"]) : values[0], ...extra, content: [] };
  }
  const keys = Object.keys(o).filter((k) => !k.startsWith("$"));
  const content = keys.map((k): [string, Dict] => [k, isPlain(o[k]) ? (o[k] as Dict) : {}]);
  if (keys.length === 1 && keys[0] === "true") return { values: [true], ...extra, content };
  return { values: keys, default: o["$default"] !== undefined ? String(o["$default"]) : keys[0], ...extra, content };
}

/** `context.axes`: owner path (`components.button`) → axis → values, default and order (the later axis wins a tie). */
export function axesRegistry(raw: Dict): Record<string, Record<string, AxisInfo>> {
  const out: Record<string, Record<string, AxisInfo>> = {};
  const comps = isPlain(raw["components"]) ? (raw["components"] as Dict) : {};
  for (const [name, c] of Object.entries(comps)) {
    if (name === "mixins" || !isPlain(c) || !isPlain(c["axes"])) continue;
    out[`components.${name}`] = Object.fromEntries(
      Object.entries(c["axes"] as Dict).map(([a, v], order) => {
        const r = readAxis(v);
        return [a, { values: r.values, ...(r.default !== undefined && { default: r.default }), order }];
      }),
    );
  }
  // a global element with `name` and `axes` (ADR 0004 decision 9): its owner path is `globals.elements.<key>`
  for (const [key, el] of globalElements(raw)) {
    if (!isPlain(el["axes"])) continue;
    out[`globals.elements.${key}`] = Object.fromEntries(
      Object.entries(el["axes"] as Dict).map(([a, v], order) => {
        const r = readAxis(v);
        return [a, { values: r.values, ...(r.default !== undefined && { default: r.default }), order }];
      }),
    );
  }
  return out;
}

/** The global elements of a raw theme, in key order. */
const globalElements = (raw: Dict): [string, Dict][] => {
  const g = raw["globals"];
  const els = isPlain(g) && isPlain(g["elements"]) ? (g["elements"] as Dict) : {};
  return Object.entries(els).filter((e): e is [string, Dict] => isPlain(e[1]));
};

// ---- lowering

interface Ctx {
  owner: Owner;
  part?: string;
  /** The component a condition is read in (qualifies `within.part` / `has.part`); absent in a mixin. */
  component?: string;
  nests: boolean;
  out: Entry[];
  messages: Message[];
  /** Each component's parts and axes, for the checks of a part's own `if`; absent in a mixin (checked where it is used). */
  names?: Names;
  /** The part is an `instance`: it reads its parent's axis from the parent's root, so it is no carrier to judge. */
  instance?: boolean;
}
interface Names {
  parts: Map<string, string[]>;
  axes: Record<string, Record<string, AxisInfo>>;
  /** Component → axis → the parts that carry its attribute. */
  carriers: Record<string, Record<string, { by: string[]; form: "array" | "long" | "map"; written: unknown }>>;
}

/** A `{ local }` name as the variable's path: a full path (a used component mixin's variable) as written, else under the owner's path. */
const localPath = (owner: Owner) => (n: string): string => (n.includes(".") ? n : `${owner.path}.${n}`);
const declarationsOf = (b: Dict, src: string, owner: Owner, messages: Message[]): Declaration[] => {
  const out: Declaration[] = [];
  const local = localPath(owner);
  const add = (prop: string, v: unknown, path: string): void => {
    if (v === undefined) return;
    try {
      out.push({ property: prop, value: cssExpr(v, local), source: path });
    } catch (e) {
      if (!(e instanceof ValueError)) throw e;
      messages.push(msg(e.code, path, e.problem, e.fix));
    }
  };
  if (isPlain(b["css"])) for (const [p, v] of Object.entries(b["css"] as Dict)) add(p, v, sub(src, "css", p));
  if (isPlain(b["vars"])) for (const [n, v] of Object.entries(b["vars"] as Dict)) add(`--${local(n)}`, v, sub(src, "vars", n));
  return out;
};
const setsOf = (v: unknown): SetsRef | undefined =>
  isPlain(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, x === true ? true : String(x)])) : undefined;

/** `@card/md` → the container condition; anything else is a breakpoint name (a minimum). */
const atKey = (k: string): Condition => {
  const m = /^@([^/]+)\/(.+)$/.exec(k);
  const max = maxKeyBound(k);
  return m ? { container: { [m[1]!]: { min: m[2]! } } } : max !== undefined ? { at: { max } } : { at: { min: canonBound(k) } };
};

/** The `cascade.has-nesting` note of a condition read in a `nests: true` component: a `has` or a `within.has` matches through any nested instance, whatever part it reads. */
function hasNesting(c: Condition, component: string): { keys: string[]; problem: string; fix: string } | undefined {
  const fix = "put the state on the part itself (an axis, state or aria on the part), or style the inner part with within; a has cannot be bounded to one instance. Or accept the leak";
  if (c.has !== undefined)
    return { keys: ["has"], problem: `a has read in ${component}, which is marked nests: true: the printed :has() also matches through a nested ${component} inside the element, so an outer part takes the style when only the inner instance holds the read part`, fix };
  if (c.within?.has !== undefined)
    return { keys: ["within", "has"], problem: `a has inside within in ${component}, which is marked nests: true: the has matches any nested instance, so the leak reaches the outer item, the inner item and the outer sibling alike, whichever instance holds the read part`, fix };
  return undefined;
}

/** A content block at accumulated condition `c`: its own entry, `states`, `at`, `when`, then (on a part or mixin) `pseudo`. */
type Origins = Readonly<Record<string, Origin>>;
function block(b: Dict, c: Condition, src: string, ctx: Ctx, pseudo: boolean, origins: Origins = {}): void {
  const declarations = declarationsOf(b, src, ctx.owner, ctx.messages);
  const use = Array.isArray(b["use"]) ? (b["use"] as unknown[]).map(String) : undefined;
  const sets = setsOf(b["sets"]);
  if (declarations.length > 0 || use || sets)
    ctx.out.push({ owner: ctx.owner, ...(ctx.part !== undefined && { part: ctx.part }), condition: c, declarations, ...(use && { use }), ...(sets && { sets }), source: src });
  const nest = (inner: Condition, at: (...keys: string[]) => string, child: Dict, childSrc: string, origin: (key: string) => string): void => {
    const joined = andCondition(c, inner, at, (k) => origins[k] ?? { path: src }, ctx.messages);
    if (!joined) return;
    const next = { ...origins, ...Object.fromEntries(Object.keys(inner).map((k) => [k, { path: origin(k) }])) };
    block(child, joined, childSrc, ctx, false, next);
  };
  if (isPlain(b["states"]))
    for (const [k, v] of Object.entries(b["states"] as Dict)) {
      const p = sub(src, "states", k);
      if (isPlain(v)) nest({ state: { all: [k] } }, () => p, v, p, () => p);
    }
  if (isPlain(b["at"]))
    for (const [k, v] of Object.entries(b["at"] as Dict)) {
      const p = sub(src, "at", k);
      if (isPlain(v)) nest(atKey(k), () => p, v, p, () => p);
    }
  if (Array.isArray(b["when"]))
    (b["when"] as unknown[]).forEach((e, i) => {
      if (!isPlain(e)) return;
      const at = sub(src, "when", i);
      let cond: Condition;
      try {
        cond = parseIf(e["if"] as never, ctx.component !== undefined ? { component: ctx.component } : {});
      } catch (err) {
        if (err instanceof ConditionError) ctx.messages.push({ ...err.info, path: `${at}.${err.info.path}` });
        return;
      }
      if (cond.within?.depth !== undefined && !ctx.nests)
        ctx.messages.push(
          msg(
            "condition.nests-only",
            sub(at, "if", "within", "depth"),
            `depth on a read in ${ctx.component ?? "this component"}, which is not marked nests: true: only a self-nesting component's reads print the child chain`,
            "add nests: true to the component, or drop depth",
          ),
        );
      // a `has` read in a self-nesting component: the printed `:has()` sees the inner instance's descendants too (ADR 0004 open point, question 87; Q908: whatever part it reads)
      if (ctx.nests && ctx.component !== undefined) {
        const n = hasNesting(cond, ctx.component);
        if (n) ctx.messages.push(msg("cascade.has-nesting", sub(at, "if", ...n.keys), n.problem, n.fix));
      }
      if (ctx.names && ctx.component !== undefined) ctx.messages.push(...readChecks(cond, ctx.component, ctx.names, (...keys) => sub(at, "if", ...keys), ctx.instance ? undefined : ctx.part));
      nest(cond, (...keys) => sub(at, "if", ...keys), e, at, (k) => sub(at, "if", k));
    });
  if (pseudo && isPlain(b["pseudo"]))
    for (const [n, v] of Object.entries(b["pseudo"] as Dict)) {
      const p = sub(src, "pseudo", n);
      if (isPlain(v)) nest({ pseudo: n }, () => p, v, p, () => p);
    }
}

/** A mixin group, to any depth: a node holding a mixin key is a mixin. */
function mixins(node: unknown, path: string, out: Entry[], messages: Message[]): void {
  if (!isPlain(node)) return;
  if (MIXIN_KEYS.some((k) => k in node)) {
    // a mixin's `depth` is judged where it is used (T5.S1 part 2): the component it lands in decides
    block(node, {}, path, { owner: { kind: "mixin", path }, nests: true, out, messages }, true);
    return;
  }
  for (const [k, v] of Object.entries(node)) mixins(v, sub(path, k), out, messages);
}

/** The paths of the theme's mixins, in written order. */
export function mixinPaths(raw: Dict): string[] {
  const under = (node: unknown, path: string): string[] => (!isPlain(node) ? [] : MIXIN_KEYS.some((k) => k in node) ? [path] : Object.entries(node).flatMap(([k, v]) => under(v, `${path}.${k}`)));
  return Object.entries(raw).flatMap(([d, x]) => (isPlain(x) ? under(x["mixins"], `${d}.mixins`) : []));
}

/**
 * Lowers the components and mixins of a merged, shape-checked raw theme. Mixins first (every domain's `mixins` in written order, then
 * `components.mixins`), then the components in written order, each part's block followed by the axis-value content addressed to it.
 */
export function lowerComponents(raw: Dict): Lowered {
  const carriers: Names["carriers"] = {};
  for (const [n, c] of Object.entries(isPlain(raw["components"]) ? (raw["components"] as Dict) : {}))
    if (n !== "mixins" && isPlain(c) && isPlain(c["axes"])) carriers[n] = Object.fromEntries(Object.entries(c["axes"] as Dict).map(([a, v]) => [a, { by: readAxis(v).carriers, form: Array.isArray(v) ? "array" : isPlain(v) && "values" in v ? "long" : "map", written: v }]));
  const registry: Names = { parts: partsOf(raw), axes: axesRegistry(raw), carriers };
  const out: Entry[] = [];
  const messages: Message[] = [];
  const responsive: string[] = [];
  for (const [domain, slice] of Object.entries(raw)) {
    if (NOT_DOMAINS.has(domain) || !isPlain(slice) || !isPlain(slice["mixins"])) continue;
    mixins(slice["mixins"], sub(domain, "mixins"), out, messages);
  }
  const comps = isPlain(raw["components"]) ? (raw["components"] as Dict) : {};
  if (isPlain(comps["mixins"])) mixins(comps["mixins"], "components.mixins", out, messages);
  for (const [name, c] of Object.entries(comps)) {
    if (name === "mixins" || !isPlain(c)) continue;
    const base = sub("components", name);
    const nests = c["nests"] === true;
    const parts: [string, Dict, string][] = isPlain(c["parts"])
      ? Object.entries(c["parts"] as Dict).filter((e): e is [string, Dict] => isPlain(e[1])).map(([p, v]) => [p, v, sub(base, "parts", p)])
      : [["root", Object.fromEntries(Object.entries(c).filter(([k]) => !COMPONENT_OWN.includes(k))), base]];
    const names = parts.map(([p]) => p);
    const unknown = (p: string, path: string, what: string): void => {
      const near = nearest(p, names);
      messages.push(msg("build.part-unknown", path, `${q(p)} is ${what}, but ${name} has no such part (parts: ${names.join(", ")})`, near ? `did you mean ${q(near)}?` : `add the part ${q(p)}, or name one of ${names.join(", ")}`));
    };
    // the axis-value content, per part it is addressed to (S0 §1.2); `origin` is the implicit carrier read of a per-part block
    const byPart = new Map<string, [Dict, Condition, string, Origins][]>();
    const add = (p: string, b: Dict, cond: Condition, src: string, origins: Origins = {}): void => void byPart.set(p, [...(byPart.get(p) ?? []), [b, cond, src, origins]]);
    if (isPlain(c["axes"]))
      for (const [a, v] of Object.entries(c["axes"] as Dict)) {
        const r = readAxis(v);
        const apath = sub(base, "axes", a);
        if (r.responsive) responsive.push(sub(apath, r.responsive));
        const missing = r.carriers.filter((p) => !names.includes(p));
        if (missing.length > 0) {
          if (r.carrierKey) for (const p of missing) unknown(p, sub(apath, r.carrierKey), "the carrier of this axis");
          continue;
        }
        for (const [value, content] of r.content) {
          const own = { axis: { [a]: value } };
          const src = sub(apath, value);
          const parted = isPlain(content["parts"]) ? (content["parts"] as Dict) : {};
          if (r.carrierList) {
            for (const carrier of r.carriers) if (isPlain(parted[carrier])) add(carrier, parted[carrier] as Dict, own, sub(src, "parts", carrier));
            continue;
          }
          const carrier = r.carriers[0]!;
          const direct = Object.fromEntries(Object.entries(content).filter(([k]) => k !== "parts"));
          if (Object.keys(direct).length > 0) add(carrier, direct, own, src);
          for (const [p, pb] of Object.entries(parted)) {
            if (!isPlain(pb)) continue;
            const psrc = sub(src, "parts", p);
            if (!names.includes(p)) unknown(p, psrc, "addressed by this axis value");
            else if (p === carrier) add(p, pb, own, psrc);
            else add(p, pb, canonicalize({ within: { part: carrier, axis: { [a]: value } } }, { component: name }), psrc, { within: { path: src, implicit: true }, axis: { path: src } });
          }
        }
      }
    for (const [p, b, src] of parts) {
      const ctx: Ctx = { owner: { kind: "part", path: base }, part: p, component: name, nests, out, messages, names: registry, instance: typeof b["instance"] === "string" };
      const from = out.length;
      block(b, {}, src, ctx, true);
      for (const [cb, cond, csrc, origins] of byPart.get(p) ?? []) block(cb, cond, csrc, ctx, false, { axis: { path: csrc }, ...origins });
      // an instance part is never an axis carrier: an `axis` condition on it reads the parent's axis from the parent's root (ADR 0005 decision 4), so it lowers to `within: { part: "root", axis }`
      const inst = b["instance"];
      if (typeof inst === "string" && inst === name)
        messages.push(msg("build.part-unknown", sub(src, "instance"), `${name}.${p} is an instance of ${q(inst)}, its own component: a component cannot hold itself`, `remove the part ${q(p)}, or name another component`));
      else if (typeof inst === "string" && !registry.parts.has(inst)) {
        // the component it holds is not in the merged theme (a child theme removed it with `null`, or the name is wrong): the same code as a read of a part that is gone
        const near = nearest(inst, [...registry.parts.keys()].filter((k) => k !== name));
        messages.push(msg("build.part-unknown", sub(src, "instance"), `${name}.${p} is an instance of ${q(inst)}, but the theme has no component ${q(inst)} (it was removed, or the name is wrong)`, `${near ? `did you mean ${q(near)}? Otherwise remove` : "remove"} the part ${q(p)} from ${name} too (in the child theme: \`${name}: { parts: { ${p}: null } }\`), or keep the component ${q(inst)}`));
      }
      if (typeof inst === "string")
        for (let i = from; i < out.length; i++) {
          const { axis, ...rest } = out[i]!.condition;
          if (axis === undefined || (rest.within !== undefined && rest.within.part !== `${name}.root`)) continue;
          out[i] = { ...out[i]!, condition: canonicalize({ ...rest, within: { ...(rest.within ?? { part: "root" }), axis: { ...rest.within?.axis, ...axis } } } as Condition, { component: name }) };
        }
    }
  }
  return { entries: out, messages, responsive };
}


/**
 * Lowers `globals.elements`: each element is a part's shape without a part, so its own entry, `states`, `at`, `when` and `pseudo` lower as a
 * part's do, and the content of each axis value is an entry under that value's `axis` read. The owner is `{ kind: "global", path: "globals.elements.<key>" }`, with
 * the element's `name` when it has one.
 */
export function lowerGlobals(raw: Dict, tokens: readonly Pick<Token, "path" | "rawPath">[] = []): { entries: Entry[]; messages: Message[] } {
  const out: Entry[] = [];
  const messages: Message[] = [];
  const lower = (path: string, src: string, el: Dict, name?: string): void => {
    const owner: Owner = { kind: "global", path, ...(name !== undefined && { name }) };
    const ctx: Ctx = { owner, nests: false, out, messages };
    block(el, {}, src, ctx, true);
    if (isPlain(el["axes"]))
      for (const [a, v] of Object.entries(el["axes"] as Dict)) {
        const apath = sub(src, "axes", a);
        for (const [value, content] of readAxis(v).content) block(content, { axis: { [a]: value } }, sub(apath, value), ctx, false, { axis: { path: sub(apath, value) } });
      }
    // a `has` without `part` reads any descendant, on an element as on a part (Q944; Q895 withdrawn)
  };
  const g = isPlain(raw["globals"]) ? (raw["globals"] as Dict) : {};
  // the reset (Q411, Q925): 0.1's sets as zero-specificity rules in `refract.reset`, owner `globals.reset.<selector>`
  const reset = g["reset"];
  if (reset === true || typeof reset === "string") {
    const r = resetElements(reset === true ? "reset" : reset, tokens, headingsSized(raw), messages);
    for (const [key, el] of Object.entries(r)) lower(`globals.reset.${key}`, sub("globals", "reset"), el);
  }
  // the page surface (Q307, Q408): colour and background; the printer spells the subjects core finds (`core.surfaceSubjects`)
  if (isPlain(g["themeSurface"])) {
    const ts = g["themeSurface"] as Dict;
    lower("globals.themeSurface", sub("globals", "themeSurface"), { css: { color: ts["color"], backgroundColor: ts["background"] } });
  }
  // the reduced-motion floor (Q384, Q388, Q410): one accessibility entry, in the floor's sub-layer; `"scoped"` is limited to the theme root and its scopes by the printer
  const motion = g["reducedMotion"];
  if (motion === true || motion === "scoped")
    lower(motion === true ? "globals.reducedMotion" : "globals.reducedMotion.scoped", sub("globals", "reducedMotion"), { when: [{ if: { env: "reduced-motion" }, css: FLOOR }] });
  for (const [key, el] of globalElements(raw)) lower(`globals.elements.${key}`, sub("globals", "elements", key), el, typeof el["name"] === "string" ? el["name"] : undefined);
  return { entries: out, messages };
}

/** The floor: every animation and transition near zero, iteration count 1 (no `!important`). */
const FLOOR = { animationDuration: "0.01ms", animationIterationCount: "1", transitionDuration: "0.01ms", scrollBehavior: "auto" };

const HEADINGS = ["h1", "h2", "h3", "h4", "h5", "h6"];
/** The headings the theme's own element entries give a `fontSize`, directly or through `use`: when all six have one, the reset needs no sizes of its own. */
function headingsSized(raw: Dict): boolean {
  const sized = new Set<string>();
  for (const [key, el] of globalElements(raw)) {
    const has = (isPlain(el["css"]) && (el["css"] as Dict)["fontSize"] !== undefined) || (Array.isArray(el["use"]) && el["use"].length > 0);
    if (has) for (const item of splitSelector(key)) if (HEADINGS.includes(item.trim())) sized.add(item.trim());
  }
  return HEADINGS.every((h) => sized.has(h));
}

type ResetSet = readonly (readonly [string, Dict])[];
/** 0.1's static sets (`legacy/refract-0.1/src/subsystems/globals/presets.ts`: `RESET_STATIC`, `NORMALIZE_STATIC`, `PREFLIGHT_STATIC`), in order; the headings' weight is written by `resetElements`. */
const RESET_SETS: Record<string, (weight: unknown) => ResetSet> = {
  reset: (w) => [
    ["*, ::before, ::after", { boxSizing: "border-box" }],
    ["*", { margin: 0, padding: 0, border: 0, font: "inherit", verticalAlign: "baseline" }],
    ["h1, h2, h3, h4, h5, h6", { fontSize: "inherit", fontWeight: w }],
    ["ul, ol", { listStyle: "none" }],
    ["img, picture, video, canvas, svg", { display: "block", maxWidth: "100%" }],
  ],
  normalize: (w) => [
    ["*, ::before, ::after", { boxSizing: "border-box" }],
    ["body", { margin: 0 }],
    ["h1, h2, h3, h4, h5, h6", { fontWeight: w }],
    ["img, picture, video, canvas, svg", { maxWidth: "100%" }],
  ],
  preflight: (w) => [
    ["*, ::before, ::after", { boxSizing: "border-box", borderWidth: 0, borderStyle: "solid" }],
    ["body", { margin: 0, lineHeight: "inherit" }],
    ["h1, h2, h3, h4, h5, h6", { fontSize: "inherit", fontWeight: w, margin: 0 }],
    ["p, figure, blockquote, dl, dd", { margin: 0 }],
    ["ul, ol", { listStyle: "none", margin: 0, padding: 0 }],
    ["img, picture, video, canvas, svg", { display: "block", maxWidth: "100%" }],
    ["button, input, select, textarea", { font: "inherit", color: "inherit" }],
    ["a", { color: "inherit", textDecoration: "inherit" }],
  ],
};

/**
 * The reset as raw elements: 0.1's static set of that name, its headings at `typography.fontWeight.bold` (a literal 700 without that token) instead of inherit, then
 * h1–h6 on the generated `typography.fontSize` steps top-down, never below `md` (h1 the largest; h5 and h6 on a short scale take the floor). `normalize` maps no heading sizes. With no generated steps the
 * reset sets no sizes and warns, unless the theme's own element entries give all six headings a size.
 */
function resetElements(kind: string, tokens: readonly Pick<Token, "path" | "rawPath">[], sized: boolean, messages: Message[]): Record<string, Dict> {
  const weight = tokens.some((t) => t.path === "typography.fontWeight.bold") ? { ref: "typography.fontWeight.bold" } : 700;
  const out: Record<string, Dict> = {};
  for (const [key, css] of (RESET_SETS[kind] ?? RESET_SETS["reset"]!)(weight)) out[key] = { css };
  if (kind === "normalize") return out;
  const generated = tokens.filter((t) => t.rawPath === "typography.fontSize.scale").map((t) => t.path).reverse();
  // the floor is the step named `md`; a scale without one floors at the step in md's usual place (third from the smallest), or its last (Q407, step 157)
  const md = generated.indexOf("typography.fontSize.md");
  const floor = md >= 0 ? md : Math.min(generated.length - 1, Math.max(0, generated.length - 1 - 2));
  const steps = generated.slice(0, floor + 1);
  if (steps.length === 0 && !sized)
    messages.push(msg("build.reset-headings", "globals.reset", "the theme has no generated typography.fontSize steps, so the reset sets no heading sizes", "map the headings with globals.elements and use (globals.elements.h1: { use: [\"typography.mixins.text.h1\"] }), give fontSize a scale, or write reset: \"normalize\", which sets none"));
  if (steps.length > 0)
    HEADINGS.forEach((h, i) => {
      out[h] = { css: { fontSize: { ref: steps[Math.min(i, steps.length - 1)] } } };
    });
  return out;
}

/**
 * What a global element's key and name may not be: a selector the build can't read (`shape.selector`, a pseudo-class a state says better:
 * `shape.selector-state`); a `pseudo` block on a key that already ends in a pseudo-element (`build.pseudo-key`); a `name` that is a component's or another element's, or
 * a key holding a component's anchor class (`name.clash`). Names compare as printed (kebab-cased: `nav-link` and `navLink` are one).
 */
export function checkGlobalNames(raw: Dict, prefix: string | undefined): Message[] {
  const out: Message[] = [];
  const comps = isPlain(raw["components"]) ? (raw["components"] as Dict) : {};
  const names = Object.keys(comps).filter((n) => n !== "mixins" && isPlain(comps[n]));
  const printed = new Map<string, string>(names.map((n) => [kebab(n), `the component ${n}`] as const));
  const anchors = new Map(names.map((n) => [anchorName(n, { ...(prefix !== undefined && { prefix }) }), n] as const));
  for (const [key, el] of globalElements(raw)) {
    const at = sub("globals", "elements", key);
    out.push(...checkSelectorKey(key, at));
    const name = el["name"];
    if (typeof name === "string") {
      const other = printed.get(kebab(name));
      if (other !== undefined) out.push(msg("name.clash", sub(at, "name"), `the element ${q(key)} is named ${name}, which prints as ${other}'s name (${kebab(name)}), so its attribute would be that one's`, "name the element something no component or other element is named"));
      else printed.set(kebab(name), `the element ${q(sub("globals", "elements", key))}`);
    }
    if (isPlain(el["pseudo"]) && Object.keys(el["pseudo"] as Dict).length > 0 && splitSelector(key).some(endsInPseudoElement))
      out.push(msg("build.pseudo-key", sub(at, "pseudo"), `the element ${q(key)} ends in a pseudo-element, so a pseudo block on it would name two`, "write the pseudo-element in the key or in pseudo, not both"));
    for (const cls of key.match(/\.(-?[_a-zA-Z][\w-]*)/g) ?? []) {
      const comp = anchors.get(cls.slice(1));
      if (comp !== undefined) out.push(msg("name.clash", at, `the selector ${q(key)} holds ${cls}, the anchor class of the component ${comp}`, "style the component through its own parts, or use another selector"));
    }
  }
  return out;
}

// ---- mixin contributions (S0 §2, Q863, Q867; step 140b)

/** One entry of a part's composed list: the part's own entries and its mixins' contributions of one identity, folded. */
export interface Composed {
  readonly condition: Condition;
  /** Per property the last writer wins: contributions by use site, then mixins in list order depth-first, then the part's own declarations. Each keeps its source. */
  readonly declarations: readonly Declaration[];
  /** The part's own entry of this identity, else the use site that brought the contributions. */
  readonly source: Source;
  readonly sets?: SetsRef;
  /** A part's own entry is part of it (else it holds contributions only). */
  readonly own: boolean;
  /** The mixin entries that contributed, in fold order. */
  readonly from: readonly Source[];
}
export interface ComposedPart {
  readonly owner: Owner;
  readonly part: string;
  readonly entries: readonly Composed[];
}
export interface ComposeOptions {
  /** The order of a part's use sites by their own conditions: the comparator's. Default: fewer condition keys first, then identity. */
  readonly siteOrder?: (a: Condition, b: Condition) => number;
}

/** A condition's size for the default site order: each state, map entry, env item, range and pseudo. */
const condSize = (c: Condition): number =>
  (c.state?.all?.length ?? 0) + (c.state?.any ? 1 : 0) + (c.state?.not?.length ?? 0) +
  (["aria", "data", "axis", "mode", "container"] as const).reduce((n, k) => n + Object.keys(c[k] ?? {}).length, 0) +
  (c.env?.length ?? 0) + (c.at ? 1 : 0) + (c.pseudo !== undefined ? 1 : 0) + (c.has ? 1 : 0) + (c.within ? 1 : 0);

type Cut = Condition | "drop" | { readonly clash: string };

/** A range as its px interval, with the names it can be written with; undefined when a name is unknown. */
function interval(r: Range, names: readonly [string, number][]): [number, number] | undefined {
  const px = (n: string): number | undefined => widthPx(n) ?? names.find((x) => x[0] === n)?.[1];
  let lo = 0;
  let hi = Infinity;
  if (r.only !== undefined) {
    const i = names.findIndex((x) => x[0] === r.only);
    if (i < 0) return undefined;
    lo = names[i]![1];
    hi = names[i + 1]?.[1] ?? Infinity;
  }
  if (r.min !== undefined) lo = Math.max(lo, px(r.min) ?? NaN);
  if (r.max !== undefined) hi = Math.min(hi, px(r.max) ?? NaN);
  return Number.isNaN(lo) || Number.isNaN(hi) ? undefined : [lo, hi];
}
/** Two ranges' intersection, written with the tighter bound of each side ("drop" when empty; the inner range when a name is unknown: the build reports it). */
function cutRange(a: Range, b: Range, names: readonly [string, number][]): Range | "drop" {
  const ia = interval(a, names);
  const ib = interval(b, names);
  if (!ia || !ib) return "drop"; // an unknown name: the build reports it (build.breakpoint-unknown / build.container-unknown)
  const lo = Math.max(ia[0], ib[0]);
  const hi = Math.min(ia[1], ib[1]);
  if (lo >= hi) return "drop";
  if (ia[0] === lo && ia[1] === hi) return a;
  if (ib[0] === lo && ib[1] === hi) return b;
  const at = names.findIndex((x) => x[1] === lo);
  // one band is written { only } (Q497), so it folds with an own { only } entry
  if (at >= 0 && names[at + 1]?.[1] === hi) return { only: names[at]![0] };
  const literal = (v: number): string | undefined => [a.min, a.max, b.min, b.max].find((x) => x !== undefined && widthPx(x) === v);
  const name = (v: number): string | undefined => names.find((x) => x[1] === v)?.[0] ?? literal(v);
  return { ...(lo > 0 && { min: name(lo)! }), ...(hi < Infinity && { max: name(hi)! }) };
}
type Map1 = Readonly<Record<string, string | true>>;
/** Two maps ANDed as an intersection: a repeat collapses, bare data beside valued data gives the valued, two values drop. */
function cutMap(a: Map1 | undefined, b: Map1 | undefined, data: boolean): Map1 | "drop" | undefined {
  if (!a || !b) return a ?? b;
  const r: Record<string, string | true> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const w = r[k];
    if (w === undefined || w === v) r[k] = v;
    else if (data && (w === "" || v === "")) r[k] = w === "" ? v : w;
    else return "drop";
  }
  return r;
}
function cutState(a: StateSet | undefined, b: StateSet | undefined): StateSet | "any" | "drop" | undefined {
  if (!a || !b) return a ?? b;
  if (a.any && b.any && (a.any.length !== b.any.length || a.any.some((x) => !b.any!.includes(x)))) return "any";
  const u = (x?: readonly string[], y?: readonly string[]) => (x || y ? [...new Set([...(x ?? []), ...(y ?? [])])] : undefined);
  const all = u(a.all, b.all);
  const any = a.any ?? b.any;
  const not = u(a.not, b.not);
  if (not && all && all.some((x) => not.includes(x))) return "drop";
  return { ...(all && { all }), ...(any && { any }), ...(not && { not }) };
}
function cutSubject<S extends Subject>(a: S | undefined, b: S | undefined): S | "drop" | { clash: string } | undefined {
  if (!a || !b) return a ?? b;
  if (a.part !== b.part) return { clash: `reads of two parts (${a.part ?? "this part"}, ${b.part ?? "this part"})` };
  const state = cutState(a.state, b.state);
  if (state === "any") return { clash: "two state: { any } lists" };
  if (state === "drop") return "drop";
  const aria = cutMap(a.aria, b.aria, false);
  const axis = cutMap(a.axis, b.axis, false);
  if (aria === "drop" || axis === "drop") return "drop";
  const r: Record<string, unknown> = { ...(a as Record<string, unknown>), ...(b as Record<string, unknown>), ...(state && { state }), ...(aria && { aria }), ...(axis && { axis }) };
  const wa = a as Partial<Within>;
  const wb = b as Partial<Within>;
  if (wa.depth !== undefined) r["depth"] = wa.depth; // the use site's depth wins over the mixin's (Q875)
  if (wa.has || wb.has) {
    const has = cutSubject(wa.has, wb.has);
    if (has === "drop" || (has && "clash" in has)) return has as "drop" | { clash: string };
    r["has"] = has;
  }
  return r as S;
}

/** U ∧ M for a use site and a mixin entry: an intersection that drops what can't match and names what one condition can't hold. */
export function cutCondition(u: Condition, m: Condition, context: Context, component?: string): Cut {
  const r: Record<string, unknown> = { ...u, ...m };
  const state = cutState(u.state, m.state);
  if (state === "any") return { clash: "two state: { any } lists" };
  if (state === "drop") return "drop";
  if (state) r["state"] = state;
  for (const k of ["aria", "data", "axis", "mode"] as const) {
    const v = cutMap(u[k] as Map1 | undefined, m[k] as Map1 | undefined, k === "data");
    if (v === "drop") return "drop";
    if (v) r[k] = v;
  }
  const bps = context.breakpoints.map((b): [string, number] => [b.name, b.px]);
  if (u.at && m.at) {
    const at = cutRange(u.at, m.at, bps);
    if (at === "drop") return "drop";
    r["at"] = at;
  }
  if (u.container && m.container) {
    const cs: Record<string, Range> = { ...u.container };
    for (const [n, range] of Object.entries(m.container)) {
      const def = context.containers.find((c) => c.name === n);
      const names = Object.entries(def?.sizes ?? {}).map(([k, l]): [string, number] => [k, l.unit === "px" ? l.value : l.value * context.rootSize]).sort((x, y) => x[1] - y[1]);
      const c = cs[n] ? cutRange(cs[n]!, range, names) : range;
      if (c === "drop") return "drop";
      cs[n] = c;
    }
    r["container"] = cs;
  }
  if (u.env || m.env) {
    const env = [...(u.env ?? [])];
    for (const e of m.env ?? []) {
      const k = envKey(e);
      if (env.some((x) => envKey(x) === k)) continue;
      const pair = ENV_PAIRS.find((p) => p.includes(k));
      if (pair && env.some((x) => envKey(x) === (pair[0] === k ? pair[1] : pair[0]))) return "drop";
      env.push(e);
    }
    r["env"] = env;
  }
  for (const k of ["has", "within"] as const) {
    const q2 = (s: Subject | undefined) => (s && component !== undefined ? (canonicalize({ [k]: s } as Condition, { component })[k] as Subject) : s);
    const v = cutSubject(q2(u[k]), q2(m[k]));
    if (v === "drop") return "drop";
    if (v && "clash" in v) return v;
    if (v) r[k] = v;
  }
  if (u.pseudo !== undefined && m.pseudo !== undefined && u.pseudo !== m.pseudo) return "drop";
  return canonicalize(r as Condition, component !== undefined ? { component } : {});
}

/** The parts of each component, from the raw theme (the one-part shorthand is `root`). */
function partsOf(raw: Dict): Map<string, string[]> {
  const comps = isPlain(raw["components"]) ? (raw["components"] as Dict) : {};
  return new Map(
    Object.entries(comps)
      .filter(([n, c]) => n !== "mixins" && isPlain(c))
      .map(([n, c]) => [n, isPlain((c as Dict)["parts"]) ? Object.keys((c as Dict)["parts"] as Dict) : ["root"]]),
  );
}
/** The axis names a condition reads: component, axis, where it is read, and (for `within`/`has`) the part that is read (`within`/`has` of a qualified part read that part's component). */
function axesRead(c: Condition, here: string): [string, string, string, string?][] {
  const out: [string, string, string, string?][] = Object.keys(c.axis ?? {}).map((a) => [here, a, "axis"]);
  const subj = (s: Subject | undefined, key: string): void => {
    if (!s) return;
    const comp = s.part?.includes(".") ? s.part.split(".")[0]! : here;
    const part = s.part === undefined ? undefined : s.part.includes(".") ? s.part.slice(s.part.indexOf(".") + 1) : s.part;
    for (const a of Object.keys(s.axis ?? {})) out.push([comp, a, `${key}.axis`, part]);
    subj((s as Within).has, `${key}.has`);
  };
  subj(c.has, "has");
  subj(c.within, "within");
  return out;
}
/** The parts a condition names (`within.part`, `has.part`, nested), as `component.part`. */
function partsRead(c: Condition): [string, string][] {
  const out: [string, string][] = [];
  const subj = (s: Subject | undefined, key: string): void => {
    if (!s) return;
    if (s.part !== undefined) out.push([s.part, `${key}.part`]);
    subj((s as Within).has, `${key}.has`);
  };
  subj(c.has, "has");
  subj(c.within, "within");
  return out;
}
/** The fix for an unknown part: the near name in its component, or the component's parts. */
function partFix(qp: string, here: string, parts: Map<string, string[]>): string {
  const c = qp.includes(".") ? qp.slice(0, qp.indexOf(".")) : here;
  const names = parts.get(c);
  if (!names) return `there is no component ${q(c)}: name one of ${[...parts.keys()].join(", ")}`;
  const near = nearest(qp.slice(qp.indexOf(".") + 1), names);
  return near ? `did you mean ${q(`${c}.${near}`)}?` : `name one of ${c}'s parts: ${names.join(", ")}`;
}
const partKnown = (qp: string, here: string, parts: Map<string, string[]>): boolean => {
  const [c, p] = qp.includes(".") ? [qp.slice(0, qp.indexOf(".")), qp.slice(qp.indexOf(".") + 1)] : [here, qp];
  return parts.get(c)?.includes(p) ?? false;
};
const axisFix = (comp: string, a: string, axes: Record<string, Record<string, AxisInfo>>): string => {
  const have = Object.keys(axes[`components.${comp}`] ?? {});
  const near = nearest(a, have);
  return near ? `did you mean ${q(near)}?` : `declare it in components.${comp}.axes${have.length ? `, or read one of: ${have.join(", ")}` : ""}`;
};
/** A part's own condition, where it is written: the axes and parts it reads must exist (`build.axis-unknown`, `build.part-unknown`, P13). */
function readChecks(c: Condition, here: string, names: Names, at: (...keys: string[]) => string, part?: string): Message[] {
  const out: Message[] = [];
  for (const [comp, a, key, read] of axesRead(c, here)) {
    if (!(a in (names.axes[`components.${comp}`] ?? {}))) {
      out.push(msg("build.axis-unknown", at(...key.split("."), a), `${comp} has no axis ${q(a)}`, axisFix(comp, a, names.axes)));
      continue;
    }
    // an own `if: { axis }` reads the part's own attribute, and `within`/`has` read the named part's: a part that does not carry the axis never has it (ADR 0004: read it with `within` on the carrier)
    const at_ = key === "axis" ? part : read;
    const info = names.carriers[comp]?.[a];
    if (at_ === undefined || info === undefined || info.by.includes(at_)) continue;
    const via = key === "axis" ? "on itself" : `through ${key.startsWith("has") || key.includes(".has") ? "has" : "within"} on ${at_}`;
    const where = key === "axis" ? `${comp}.${part}` : `${comp}.${at_}`;
    const first = q(info.by[0]!);
    const carry = info.form === "array" ? `rewrite the axis as { values: ${JSON.stringify(info.written)}, part: ${q(at_)} }` : info.form === "long" ? `set part: ${q(at_)} in the axis` : `add $part: ${q(at_)} to the axis`;
    out.push(
      msg(
        "build.axis-not-carried",
        at(...key.split("."), a),
        `${where} reads the axis ${q(a)} ${via}, but ${q(a)} is carried by ${info.by.map(q).join(", ")}: the attribute is never on ${at_}, so this rule never matches`,
        `read it through within: { part: ${first}, axis: { ${a}: … } }; or make ${at_} the carrier: ${carry} (the attribute then moves to ${at_} in markup)`,
      ),
    );
  }
  for (const [qp, key] of partsRead(c)) if (!partKnown(qp, here, names.parts)) out.push(msg("build.part-unknown", at(...key.split(".")), `${q(qp)} names no part`, partFix(qp, here, names.parts)));
  return out;
}

/**
 * The composed list of every component part: the part's own entries and the contributions of the mixins its use sites name, folded
 * per identity. Reports `build.mixin-cycle`, `build.axis-unknown`, `build.part-unknown`, `condition.use-merge` and a mixin's `depth` in a
 * component without `nests: true`; the attribute clashes are `checkComponentNames`'s. An unknown mixin is `ref.unknown-mixin` (validate-refs): skipped here.
 */
export function composeEntries(entries: readonly Entry[], raw: Dict, context: Context, options: ComposeOptions = {}): { composed: ComposedPart[]; messages: Message[] } {
  const messages: Message[] = [];
  const parts = partsOf(raw);
  const order = options.siteOrder ?? ((a: Condition, b: Condition) => condSize(a) - condSize(b) || (conditionKey(a) < conditionKey(b) ? -1 : conditionKey(a) > conditionKey(b) ? 1 : 0));
  const mixinsBy = new Map<string, Entry[]>();
  const partsBy = new Map<string, Entry[]>();
  for (const e of entries) {
    const key = e.owner.kind === "mixin" ? e.owner.path : `${e.owner.path}\u0000${e.part}`;
    const into = e.owner.kind === "mixin" ? mixinsBy : partsBy;
    into.set(key, [...(into.get(key) ?? []), e]);
  }
  // cycles, before any merge (S0 §2): each ring once, at the `use` that leaves its first mixin in written order; nothing in a ring is applied
  const cyclic = new Set<string>();
  const rings = new Set<string>();
  const written = [...mixinsBy.keys()];
  type Edge = { from: string; entry: Entry; index: number };
  const walk = (m: string, stack: Edge[]): void => {
    for (const e of mixinsBy.get(m) ?? [])
      (e.use ?? []).forEach((u, index) => {
        if (!mixinsBy.has(u)) return;
        const edge: Edge = { from: m, entry: e, index };
        const back = stack.findIndex((x) => x.from === u);
        if (back >= 0 || u === m) {
          const ring = [...stack.slice(back >= 0 ? back : stack.length), edge];
          const members = ring.map((x) => x.from);
          for (const x of members) cyclic.add(x);
          const id = [...members].sort().join("\u0000");
          if (rings.has(id)) return;
          rings.add(id);
          const first = members.reduce((x, y) => (written.indexOf(y) < written.indexOf(x) ? y : x));
          const k = members.indexOf(first);
          const ordered = [...ring.slice(k), ...ring.slice(0, k)];
          messages.push(
            msg("build.mixin-cycle", sub(ordered[0]!.entry.source, "use", ordered[0]!.index), `the mixins use each other in a ring: ${[...ordered.map((x) => x.from), first].join(" → ")}`, `remove one use from the ring (this one names ${ordered[1]?.from ?? first})`),
          );
          return;
        }
        if (stack.length < written.length) walk(u, [...stack, edge]);
      });
  };
  for (const m of written) walk(m, []);

  const composed: ComposedPart[] = [];
  for (const own of partsBy.values()) {
    const { owner, part } = own[0]!;
    const component = owner.path.slice("components.".length);
    const nests = isPlain((raw["components"] as Dict)?.[component]) && ((raw["components"] as Dict)[component] as Dict)["nests"] === true;
    const known = (comp: string, a: string): boolean => a in (context.axes[`components.${comp}`] ?? {});
    // contributions, by use site
    const contributions: { condition: Condition; declarations: readonly Declaration[]; site: Entry; from: Source }[] = [];
    const reported = new Set<string>();
    const report = (site: Entry, i: number, code: Code, problem: string, fix: string): void => {
      const path = sub(site.source, "use", i);
      if (reported.has(`${code}\u0000${path}\u0000${problem}`)) return;
      reported.add(`${code}\u0000${path}\u0000${problem}`);
      messages.push(msg(code, path, problem, fix));
    };
    const expand = (site: Entry, i: number, path: string, at: Condition, trail: string[]): void => {
      const list = mixinsBy.get(path);
      if (!list || cyclic.has(path) || trail.includes(path)) return;
      const cut = (m: Entry): Condition | undefined => {
        if (m.condition.within?.depth !== undefined && !nests)
          report(site, i, "condition.nests-only", `${m.source} reads within with depth, and ${component} is not marked nests: true`, "add nests: true to the component, or use a mixin without depth");
        for (const [comp, a] of axesRead(m.condition, component))
          if (!known(comp, a)) report(site, i, "build.axis-unknown", `the mixin entry ${m.source} reads the axis ${q(a)}, which ${comp} does not have`, `fix the mixin, declare ${q(a)} in components.${comp}.axes, or use another mixin`);
        for (const [qp] of partsRead(canonicalize(m.condition, { component })))
          if (!partKnown(qp, component, parts)) report(site, i, "build.part-unknown", `the mixin entry ${m.source} reads the part ${q(qp)}, which ${component} does not have`, `fix the mixin (${partFix(qp, component, parts)}), or use another mixin`);
        if (nests) {
          const n = hasNesting(m.condition, component);
          if (n) report(site, i, "cascade.has-nesting", `the mixin entry ${m.source}: ${n.problem}`, n.fix);
        }
        const c = cutCondition(at, m.condition, context, component);
        if (c === "drop") return undefined;
        if ("clash" in c) {
          report(site, i, "condition.use-merge", `the mixin entry ${m.source} and this use site's condition hold ${c.clash}, and one entry can't hold both`, "move the use, or write the combined entry on the part");
          return undefined;
        }
        return c;
      };
      // a mixin's used mixins before its own entries (depth-first)
      for (const m of list.filter((x) => x.use).sort((x, y) => order(x.condition, y.condition))) {
        const c = cut(m);
        if (c) for (const u of m.use!) expand(site, i, u, c, [...trail, path]);
      }
      for (const m of list) if (m.declarations.length > 0) { const c = cut(m); if (c) contributions.push({ condition: c, declarations: m.declarations, site, from: m.source }); }
    };
    const sites = own.filter((e) => e.use).sort((a, b) => order(a.condition, b.condition));
    for (const site of sites) site.use!.forEach((path, i) => expand(site, i, path, site.condition, []));
    // fold per identity
    const byKey = new Map<string, { condition: Condition; decl: Map<string, Declaration>; source: Source; sets?: SetsRef; own: boolean; from: Source[] }>();
    const slot = (c: Condition, source: Source) => {
      const k = conditionKey(c);
      let s = byKey.get(k);
      if (!s) byKey.set(k, (s = { condition: c, decl: new Map(), source, own: false, from: [] }));
      return s;
    };
    for (const c of contributions) {
      const s = slot(c.condition, c.site.source);
      for (const d of c.declarations) { s.decl.delete(d.property); s.decl.set(d.property, d); }
      s.from.push(c.from);
    }
    for (const e of own) {
      const s = slot(e.condition, e.source);
      if (!s.own) {
        s.source = e.source;
        s.condition = e.condition; // the own entry's condition carries its `depth`
      }
      s.own = true;
      if (e.sets) s.sets = e.sets;
      for (const d of e.declarations) { s.decl.delete(d.property); s.decl.set(d.property, d); }
    }
    composed.push({
      owner,
      part: part!,
      entries: [...byKey.values()].filter((s) => s.decl.size > 0 || s.sets).map((s) => ({ condition: s.condition, declarations: [...s.decl.values()], source: s.source, ...(s.sets && { sets: s.sets }), own: s.own, from: s.from })),
    });
  }
  return { composed, messages };
}

/** The classes a component prints, without the theme prefix: its own and each part's, with the path that makes it. */
export const componentClasses = (name: string, c: Dict): [string, string][] => [[kebab(name), sub("components", name)], ...(isPlain(c["parts"]) ? Object.keys(c["parts"] as Dict).filter((k) => k !== "root").map((k): [string, string] => [`${kebab(name)}-${kebab(k)}`, sub("components", name, "parts", k)]) : [])];

/** The class of every component and part of a theme, without the theme prefix, with the path that makes it. */
export const classesOf = (raw: Dict): [string, string][] => Object.entries((raw["components"] ?? {}) as Dict).flatMap(([n, c]) => (n !== "mixins" && isPlain(c) ? componentClasses(n, c) : []));

/** One attribute of the page: its name as written (`button-sizeMd`), who prints it (kind `t`, `own`er, `axis`) and where. */
interface Printed { t: number; raw: string; own: string; axis: string; path: string }
// the kinds, in the order the list is made: what nobody can rename, a mode, a component's axis, a global element's, a responsive axis at a breakpoint
const FIXED = 0, MODE = 1, AXIS = 2, ELEMENT = 3, AT = 4;

/**
 * Every attribute a theme prints, compared by its printed name (kebab-case, without the prefix), one message per later name. A pair written with the same letters, between modes and component axes, is
 * `name.clash` (an error since 0.2.0); a pair found only as printed, or with another owner, is `name.attribute-twice`, a warning until 0.3. A name is compared with what another path of the theme prints.
 */
function attributeClashes(raw: Dict, context: Context, structures: readonly Rule[], prefix: string | undefined): Message[] {
  const list: Printed[] = [];
  const add = (t: number, own: string, axis: string, path: string, name = axis === "" ? own : `${own}-${axis}`): void => void list.push({ t, raw: name, own, axis, path });
  // the mark `retheme.apply` sets on an element
  add(FIXED, "retheme", "", "retheme.apply");
  // the columns' spans and offsets, per breakpoint, and the container's variants, as the structures' rules read them (`layout.structures.columns.col`, `….container`)
  for (const { owner, condition } of structures) {
    const [, , kind, leaf = kind] = owner.path.split(".") as [string, string, string, string?];
    for (const a in condition.axis) add(FIXED, leaf, (owner as { responsive?: string[] }).responsive?.includes(a) && condition.at ? `${a}-${condition.at.min}` : a, `layout.${kind}`);
  }
  for (const m of Object.keys(context.modes)) add(MODE, m, "", `modes.${m}`);
  const comps = Object.entries(isPlain(raw["components"]) ? (raw["components"] as Dict) : {}).filter((e): e is [string, Dict] => e[0] !== "mixins" && isPlain(e[1]));
  for (const [name, c] of comps) for (const a of Object.keys(isPlain(c["axes"]) ? (c["axes"] as Dict) : {})) add(AXIS, name, a, sub("components", name, "axes", a));
  // an element named as a component or an earlier element is `name.clash` already (`checkGlobalNames`): no second message
  const named = new Set(comps.map(([n]) => kebab(n)));
  for (const [key, el] of globalElements(raw)) {
    const name = el["name"];
    if (typeof name === "string" && !named.has(kebab(name)) && named.add(kebab(name))) for (const a of Object.keys(isPlain(el["axes"]) ? (el["axes"] as Dict) : {})) add(ELEMENT, name, a, sub("globals", "elements", key, "axes", a));
  }
  const order = context.breakpoints.map((b) => b.name);
  for (const [name, c] of comps) for (const x of responsiveAxes(c, sub("components", name), order)) for (const bp of x.bps) add(AT, name, x.name, x.path, `${name}-${x.name}-${bp}`);

  const out: Message[] = [];
  const seen = new Map<string, Printed[]>();
  for (const b of list) {
    const k = kebab(b.raw);
    const before = seen.get(k);
    if (before === undefined) { seen.set(k, [b]); continue; }
    const other = before.filter((a) => a.path !== b.path);
    before.push(b);
    // what 0.2.0 refused: the same letters
    const refused = other.find((a) => a.raw === b.raw && (b.t === AXIS ? a.t === MODE || a.t === AXIS : b.t === AT && a.t === AXIS && a.own === b.own));
    const a = refused ?? other[0];
    if (a === undefined) continue;
    if (refused === undefined) out.push(msg("name.attribute-twice", b.path, `${a.path} and ${b.path} both print the attribute data-${prefix === "" ? "" : `${prefix ?? "<prefix>"}-`}${k}, so setting it in the page switches both; an error from 0.3`, "rename one of the two"));
    else if (b.t === AT) out.push(msg("name.clash", a.path, `the axis ${q(a.axis)} and the responsive axis ${q(b.axis)} would both write the attribute data-…-${b.own}-${a.axis}`, `rename ${q(a.axis)}, or limit ${q(b.axis)}'s $responsive to the other breakpoints`));
    else out.push(msg("name.clash", b.path, `the axis ${b.axis} of ${b.own} prints data-${b.raw}, which ${a.t === MODE ? `the mode ${a.own}` : `the axis at ${a.path}`} prints too`, "rename the axis or the component"));
  }
  return out;
}

/** The attribute names (`attributeClashes`) and the class names: two that print one class, a part among them, warn. */
export function checkComponentNames(raw: Dict, context: Context, structures: readonly Rule[] = [], prefix?: string): Message[] {
  const out = attributeClashes(raw, context, structures, prefix);
  const comps = isPlain(raw["components"]) ? (raw["components"] as Dict) : {};
  /** The class of each component and part so far → what prints it. */
  const classes = new Map<string, string>();
  // a part's class against a container's anchor class (`<prefix>-cq-<name>`, Q429, Q922): the prefix is the same on both sides
  const anchors = new Map(context.containers.map((x) => [`cq-${kebab(x.name)}`, x.name]));
  for (const [name, c] of Object.entries(comps)) {
    if (name === "mixins" || !isPlain(c)) continue;
    // `g` is the segment of a global element's mode variable (`--_<prefix>-g-<hash>-<property>`, C39)
    if (name === "g") out.push(msg("name.reserved", sub("components", name), "the component name g is reserved: a global element's mode variable is --_<prefix>-g-<hash>-<property>, which a part of g would meet", "name the component something else"));
    for (const [cls, path] of componentClasses(name, c)) {
      const hit = anchors.get(cls);
      if (hit !== undefined) out.push(msg("name.clash", path, `the class of ${path} is .<prefix>-${cls}, which is also the anchor class of the container ${hit} (containers.${hit})`, "rename the component or part, or the container"));
      // two spellings of one name (`navLink`, `nav-link`) are the names' own error
      const was = classes.get(cls);
      if (was === undefined) classes.set(cls, path);
      else if (kebab(was) !== kebab(path)) out.push(msg("name.class-twice", path, `the class .<prefix>-${cls} is printed for ${was} and for ${path}, so an element with it takes both styles`, "rename one of the two"));
    }
  }
  return out;
}

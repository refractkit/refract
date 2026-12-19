// Components to entries (ADR 0004 d1–d4, d6; plan M1.T5.S1; spec docs/steps/139-m1-t5-s0-components-spec.md §1): every component part,
// component mixin and foundation mixin of the merged theme is lowered to flat entries, each with its owner, part, one canonical condition
// (every enclosing `states`, `at`, `when`, `pseudo` and axis-value key ANDed in), its declarations, `use`, `sets` and the raw path that wrote it.
// The order of the entries is the S0 expansion order: it fixes `source` paths and diagnostics, never a winner (A0004.6; the order pass decides).
// Shape is the grammar's; this pass reports what the shape can't hold: a key repeated or contradicted on a nested path (Q866), `depth` outside a `nests: true` component (Q553). Band, `not`, order, tier and
// the `Rule`s are T5.S2/S3's; mixin contributions are T5.S1 part 2's (`composeEntries`).
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { isPlain, nearest } from "../schema/builder.js";
import { formatPath } from "../schema/path.js";
import { canonicalize, ConditionError, parseIf } from "./condition.js";
import { cssExpr, ValueError } from "./tokens.js";
import type { AxisInfo, Condition, Declaration, Env, Mut, Owner, SetsRef, Source, StateSet } from "./types.js";

type Dict = Record<string, unknown>;

/** One lowered entry (S0 §1.1). `condition` is canonical and component-qualified; `within.depth` stays in it (identity drops it). */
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
  /** The `$responsive` keys written (responsive axes are M1.T5.S13's): the build notes each as not supported yet. */
  readonly responsive: readonly string[];
}

const msg = (code: Code, path: string, problem: string, fix: string): Message => ({ code, level: CODES[code].level, path, problem, fix });
/** A raw path with more keys, each written as C9 writes it (`at["@card/md"]`, `when[0]`). */
const q = (s: string): string => JSON.stringify(s);
const sub = (base: string, ...keys: (string | number)[]): string => base + formatPath(["_", ...keys]).slice(1);

/** The keys of a part, a mixin and a content block that are not condition groups; `pseudo` is a part's and a mixin's only. */
const COMPONENT_OWN = ["axes", "nests", "parts", "$description", "$extensions"];
const MIXIN_KEYS = ["css", "use", "when", "vars", "pseudo", "states", "at", "$description", "$extensions"];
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
  /** Written by no key: the `within` of the carrier a per-part axis block reads (S0 §1.2). */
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
interface AxisRead {
  values: (string | true)[];
  default?: string;
  carriers: string[];
  carrierList: boolean;
  /** The key that names the carriers (`$part`, or `part` in the long form), when written. */
  carrierKey?: string;
  /** `$responsive` (`responsive` in the long form) is written: S13's. */
  responsive?: string;
  content: [string, Dict][];
}
function readAxis(a: unknown): AxisRead {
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

/** `context.axes`: owner path (`components.button`) → axis → values, default and order (the later axis wins a tie, Q288). */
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
  return out;
}

// ---- lowering

interface Ctx {
  owner: Owner;
  part?: string;
  /** The component a condition is read in (qualifies `within.part` / `has.part`); absent in a mixin. */
  component?: string;
  nests: boolean;
  out: Entry[];
  messages: Message[];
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
  return m ? { container: { [m[1]!]: { min: m[2]! } } } : { at: { min: k } };
};

/** A content block at accumulated condition `c` (S0 §1.2): its own entry, `states`, `at`, `when`, then (on a part or mixin) `pseudo`. */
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

/**
 * Lowers the components and mixins of a merged, shape-checked raw theme (S0 §1). Mixins first (every domain's `mixins` in written order, then
 * `components.mixins`), then the components in written order, each part's block followed by the axis-value content addressed to it.
 */
export function lowerComponents(raw: Dict): Lowered {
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
      const ctx: Ctx = { owner: { kind: "part", path: base }, part: p, component: name, nests, out, messages };
      block(b, {}, src, ctx, true);
      for (const [cb, cond, csrc, origins] of byPart.get(p) ?? []) block(cb, cond, csrc, ctx, false, { axis: { path: csrc }, ...origins });
    }
  }
  return { entries: out, messages, responsive };
}


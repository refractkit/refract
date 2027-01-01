// The reference walk: every place the grammar holds a name that lives elsewhere in the theme, found by the nodes' own `reads` marks
// (`schema/builder.ts`), never by key names, and the facts a theme holds to answer "does it still exist" (`factsOf`, `resolves`).
// M1.T2.S3 (the child-theme merge) uses it to find what a removal leaves dangling; M1.T2.S5's "every reference resolves" check
// (with did-you-mean) reuses this walk and these facts.
import { ALIAS } from "../grammar/values.js";
import { CORE_STATES } from "../grammar/conditions.js";
import { isPlain, testHolds } from "../schema/builder.js";
import type { AnyNode, ObjNode } from "../schema/index.js";
import { STANDARD_BREAKPOINTS } from "./context.js";
import { isWidth } from "../grammar/width.js";
import { maxKeyBound } from "../grammar/width-key.js";

type Seg = string | number;
type Dict = Record<string, unknown>;

export type ReferenceKind = "token" | "mixin" | "breakpoint" | "container" | "mode" | "state" | "pair" | "local" | "var" | "scope";
/**
 * One place a theme names something: `target` is the name (a token path, a breakpoint, a container, a mode, a state; `*` for every breakpoint, or a mode value that names no mode), `part` a container's size or a mode's value.
 * Three kinds are about component variables, not names to resolve here (`validateReferences` checks them): `local` a read (`{ local: "gap" }`), `var` a variable a `vars` map sets, `scope` the node that owns them (a component, a component mixin; `target` is its path).
 */
export interface Reference {
  kind: ReferenceKind;
  target: string;
  part?: string;
  /** Where the name is written. */
  path: Seg[];
  /** A mode named by a token's `modes` table (`part` is the table's value): a use that declares the value, as a condition does not. */
  table?: boolean;
  /** A token name that may be relative to a utility family's domain (`ink`): resolved by the family, so only a full path is checked here. */
  scoped?: true;
  /** The name is a map key (a state block's name): dropping the reader is deleting the key, not the entry it sits in. */
  key?: boolean;
}

const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const STATE_NAME = /^[a-z][A-Za-z0-9]*$/;

function collect(kind: NonNullable<AnyNode["reads"]>, v: unknown, path: Seg[], key: boolean, out: Reference[]): void {
  if (kind === "literal" || kind === "literal-escaped" || kind === "var-name" || kind === "css-property") return; // a string a value holds, a foreign variable's name: `valuesOf` reads them, they name nothing to resolve
  const push = (r: Omit<Reference, "path" | "key">, at = path): void => void out.push({ ...r, path: at, ...(key && { key }) });
  const rangeSizes = (r: unknown): string[] => (typeof r === "string" ? [r] : isPlain(r) ? Object.values(r).filter((x): x is string => typeof x === "string") : []);
  if (kind.startsWith("link:")) {
    if (typeof v === "string" && v !== "" && !ALIAS.test(v)) push({ kind: "token", target: `${kind.slice(5)}.${v}` });
    return;
  }
  switch (kind) {
    case "token":
      if (typeof v === "string" && v !== "") push({ kind: "token", target: v });
      return;
    case "family-token":
      if (typeof v === "string" && v !== "") push({ kind: "token", target: v, scoped: true });
      return;
    case "alias": {
      const m = typeof v === "string" ? ALIAS.exec(v) : null;
      if (m) push({ kind: "token", target: m[1]! });
      return;
    }
    case "mixin":
      if (typeof v === "string") push({ kind: "mixin", target: v });
      return;
    case "breakpoint":
      // a literal width is no name: nothing to resolve (ADR 0002 decision 13)
      if (typeof v === "string" && !isWidth(v)) push({ kind: "breakpoint", target: v });
      return;
    case "at-key": {
      if (typeof v !== "string") return;
      if (v.startsWith("@")) {
        const [container, size] = v.slice(1).split("/");
        if (container) push({ kind: "container", target: container, ...(size !== undefined && { part: size }) });
      } else {
        const bound = maxKeyBound(v) ?? v;
        if (!isWidth(bound)) push({ kind: "breakpoint", target: bound });
      }
      return;
    }
    case "container-size": {
      if (typeof v !== "string") return;
      const [container, size] = v.split("/");
      if (container) push({ kind: "container", target: container, ...(size !== undefined && { part: size }) });
      return;
    }
    case "container":
      if (isPlain(v)) for (const [name, r] of Object.entries(v)) {
        const sizes = rangeSizes(r);
        if (sizes.length === 0) push({ kind: "container", target: name }, [...path, name]);
        for (const s of sizes) push({ kind: "container", target: name, part: s }, [...path, name]);
      }
      return;
    case "mode":
      if (isPlain(v)) for (const [mode, x] of Object.entries(v)) {
        if (typeof x === "string") push({ kind: "mode", target: mode, part: x }, [...path, mode]);
        else if (isPlain(x)) for (const value of Object.keys(x)) push({ kind: "mode", target: mode, part: value, table: true }, [...path, mode, value]);
        else push({ kind: "mode", target: mode }, [...path, mode]);
      }
      return;
    case "pair":
      push({ kind: "pair", target: "*" });
      return;
    case "local":
      if (typeof v === "string") push({ kind: "local", target: v });
      return;
    case "var-def":
      if (typeof v === "string") push({ kind: "var", target: v });
      return;
    case "scope":
      push({ kind: "scope", target: path.join(".") });
      return;
    case "every-breakpoint":
      if (v === true || v === "fixed") push({ kind: "breakpoint", target: "*" });
      return;
    case "mode-value":
      if (typeof v === "string") {
        const eq = v.indexOf("=");
        if (eq > 0) push({ kind: "mode", target: v.slice(0, eq), part: v.slice(eq + 1) });
        else push({ kind: "mode", target: "*", part: v });
      }
      return;
    case "state": {
      const name = typeof v === "string" ? v.replace(/^group-/, "") : "";
      if (STATE_NAME.test(name)) push({ kind: "state", target: name });
    }
  }
}

/** The key node of a map, looked through its defs. */
function readsOf(n: AnyNode | undefined): NonNullable<AnyNode["reads"]> | undefined {
  let x = n;
  while (x) {
    if (x.reads) return x.reads;
    if (x.tag !== "def") return undefined;
    x = x.get();
  }
  return undefined;
}

type Visit = (kind: NonNullable<AnyNode["reads"]>, v: unknown, path: Seg[], key: boolean) => void;

function walk(n0: AnyNode, v: unknown, path: Seg[], on: Visit): void {
  if (v === undefined || v === null) return;
  let n = n0;
  for (;;) {
    if (n.reads) on(n.reads, v, path, false);
    if (n.tag === "def") n = n.get();
    else break;
  }
  switch (n.tag) {
    case "choice": {
      const branch = n.cases.find(([t]) => testHolds(t, v))?.[1];
      if (branch) walk(branch, v, path, on);
      return;
    }
    case "arr":
      if (Array.isArray(v)) v.forEach((x, i) => walk(n.item, x, [...path, i], on));
      return;
    case "obj": {
      if (!isPlain(v)) return;
      const o = n as ObjNode;
      const keyReads = readsOf(o.opts.rest?.key);
      for (const [k, x] of Object.entries(v)) {
        const prop = o.props[k]?.node;
        if (prop) walk(prop, x, [...path, k], on);
        else if (o.opts.rest) {
          if (keyReads) on(keyReads, k, [...path, k], true);
          walk(o.opts.rest.value, x, [...path, k], on);
        }
      }
      return;
    }
    default:
  }
}

/**
 * Every name a theme reads, in document order: token paths (`{ ref }`, derivation operands and modifiers, contrast candidates, JSON alias
 * strings, utilities' `include`), mixin paths (`use`), breakpoints (`at` conditions and keys, utilities' `at`), containers and their sizes
 * (`if.container`, `@card/md` keys, utilities' `containers`), modes and values (`if.mode`, a token's `modes` table, `sets`, utilities'
 * `modes`) and state names (`if.state`, a state block's key). `grammar` is the full raw-theme grammar. `variables: true` adds the component
 * variables (`local` reads, `var` sets, `scope` owners): names the owner checks, not names that can dangle.
 */
export function referencesOf(theme: object, grammar: AnyNode, options: { variables?: true } = {}): Reference[] {
  const out: Reference[] = [];
  walk(grammar, theme, [], (kind, v, path, key) => collect(kind, v, path, key, out));
  return options.variables ? out : out.filter((r) => r.kind !== "local" && r.kind !== "var" && r.kind !== "scope");
}

/**
 * One string the theme writes as a value, found by the grammar's marks: `literal` a string a value holds (a token's value, a `css`
 * declaration, a join part, `{ literal }`'s text: `text` says that one, the author's escape), `var-name` the name of a `{ var }`. A JSON
 * alias string (`"{colors.accent}"`) is a reference, so it is not here.
 */
export interface ValuePlace {
  kind: "literal" | "var-name";
  text: string;
  /** The string is the text of `{ literal }`: the author's escape. */
  escaped: boolean;
  /** The node reads JSON's alias string (so the theme is JSON's grammar). */
  alias: boolean;
  path: Seg[];
}
export function valuesOf(theme: object, grammar: AnyNode): ValuePlace[] {
  const out: ValuePlace[] = [];
  walk(grammar, theme, [], (kind, v, path, key) => {
    if (key || typeof v !== "string") return;
    if (kind === "var-name") out.push({ kind, text: v, escaped: false, alias: false, path });
    else if (kind === "literal-escaped") out.push({ kind: "literal", text: v, escaped: true, alias: false, path });
    else if ((kind === "literal" || kind === "alias") && !ALIAS.test(v)) out.push({ kind: "literal", text: v, escaped: false, alias: kind === "alias", path });
  });
  return out;
}

/** A block of `css` declarations the grammar marks (`reads: "css"`): where it is written, and its property → value map. */
export function cssOf(theme: object, grammar: AnyNode): { path: Seg[]; value: Dict }[] {
  const out: { path: Seg[]; value: Dict }[] = [];
  walk(grammar, theme, [], (kind, v, path, key) => {
    if (kind === "css" && !key && isPlain(v)) out.push({ path, value: v });
  });
  return out;
}

/** Every CSS property name the theme writes: a `css` key, a keyframe step's, a transition's `property`. `"all"` and `"none"` are words of `property`, not names. */
export function cssPropertiesOf(theme: object, grammar: AnyNode): { path: Seg[]; name: string; key: boolean }[] {
  const out: { path: Seg[]; name: string; key: boolean }[] = [];
  walk(grammar, theme, [], (kind, v, path, key) => {
    if (kind === "css-property" && typeof v === "string" && (key || (v !== "all" && v !== "none"))) out.push({ path, name: v, key: key === true });
  });
  return out;
}

/** A token read in a `css` value: the property, how it sits there (`direct`: the value, a list item or a derivation's head; else inside a join or a fallback), and where the reference is written. */
export interface CssRead {
  property: string;
  target: string;
  direct: boolean;
  path: Seg[];
}
/** The token references (`refs`, from `referencesOf`) that sit in a `css` declaration, by the property they are written for. A derivation's operands and modifiers are not read as the value. */
export function cssReads(refs: readonly Reference[], decls: readonly { path: Seg[] }[]): CssRead[] {
  const at = new Set(decls.map((d) => d.path.join("\0")));
  const out: CssRead[] = [];
  for (const r of refs) {
    if (r.kind !== "token") continue;
    for (let k = 1; k < r.path.length; k++) {
      if (!at.has(r.path.slice(0, k).join("\0"))) continue;
      const rest = r.path.slice(k + 1);
      if (rest.includes("modifiers")) break;
      out.push({ property: String(r.path[k]), target: r.target, direct: rest.every((x) => typeof x === "number" || x === "ref"), path: r.path });
      break;
    }
  }
  return out;
}

// ---- facts

/** What a theme holds that a reference can resolve to. */
export interface Facts {
  theme: Dict;
  grammar: AnyNode;
  breakpoints: Set<string>;
  containers: Map<string, string[]>;
  modes: Map<string, string[]>;
  states: Set<string>;
}

/** A state a preset declares, beside the theme's own aliases: a preset is a fragment of the `states` registry. */
const aliasKeys = (states: unknown): string[] => (isPlain(states) ? Object.keys(states).filter((k) => !(CORE_STATES as readonly string[]).includes(k)) : []);

export function factsOf(theme: Dict, grammar: AnyNode): Facts {
  const bp = theme["breakpoints"];
  const breakpoints = new Set(bp === true ? Object.keys(STANDARD_BREAKPOINTS) : isPlain(bp) ? Object.keys(bp) : []);
  const containers = new Map<string, string[]>();
  const cs = theme["containers"];
  if (isPlain(cs)) {
    const shared = isPlain(cs["$sizes"]) ? Object.keys(cs["$sizes"]) : [];
    for (const [name, c] of Object.entries(cs)) if (name !== "$sizes") containers.set(name, isPlain(c) && isPlain(c["sizes"]) ? Object.keys(c["sizes"]) : shared);
  }
  const modes = new Map<string, string[]>();
  if (isPlain(theme["modes"]))
    for (const [name, e] of Object.entries(theme["modes"])) {
      const vs = Array.isArray(e) ? e : isPlain(e) && Array.isArray(e["values"]) ? e["values"] : [];
      modes.set(name, vs.filter((x): x is string => typeof x === "string"));
    }
  const states = new Set<string>(aliasKeys(theme["states"]));
  if (isPlain(theme["presets"])) for (const p of Object.values(theme["presets"])) if (isPlain(p)) for (const k of aliasKeys(p["states"])) states.add(k);
  return { theme, grammar, breakpoints, containers, modes, states };
}

const unwrapDefs = (n: AnyNode): AnyNode => {
  let x = n;
  while (x.tag === "def") x = x.get();
  return x;
};
const TOKEN_FORM_KEYS = ["base", "modes", "when", "at", "$description", "$extensions"];

/**
 * Whether a path leads to something a token can read: each segment is a key of the theme (read through the grammar), or lies under a token
 * that generates its children (a ladder, a scale: a key of the token form beyond `base`, `modes`, `when` and `at`). A token written with
 * only children (no value of its own, no generator) has nothing to print at its own path: `{ base: null }` leaves it so.
 */
export function hasPath(f: Facts, path: string, valued = true): boolean {
  const segs = path.split(".");
  if (!segs.every((s) => SEGMENT.test(s))) return false;
  let node: AnyNode = f.grammar;
  let value: unknown = f.theme;
  for (const seg of segs) {
    let n = unwrapDefs(node);
    if (n.tag === "choice") {
      const b = n.cases.find(([t]) => testHolds(t, value))?.[1];
      if (!b) return false;
      n = unwrapDefs(b);
    }
    if (n.tag !== "obj" || !isPlain(value)) return false;
    const o = n as ObjNode;
    if (value[seg] !== undefined) {
      node = o.props[seg]?.node ?? o.opts.rest?.value ?? n;
      value = value[seg];
      continue;
    }
    // under a generator: the token form has a key beyond its core ones and the value holds it
    return "base" in o.props && Object.keys(value).some((k) => k in o.props && !TOKEN_FORM_KEYS.includes(k));
  }
  if (!valued) return true;
  // the end is a token with no value of its own and no generator: a group of children only
  let n = unwrapDefs(node);
  if (n.tag === "choice") {
    const b = n.cases.find(([t]) => testHolds(t, value))?.[1];
    n = b ? unwrapDefs(b) : n;
  }
  if (n.tag === "obj" && "base" in (n as ObjNode).props && isPlain(value)) {
    const o = n as ObjNode;
    return Object.keys(value).some((k) => k in o.props && !["$description", "$extensions"].includes(k));
  }
  return true;
}

/** Whether a reference resolves against the facts of a theme. A mode read with no mode registered (implied by a table) and a bare `mode-value` are looked up in every mode. */
export function resolves(f: Facts, r: Reference): boolean {
  switch (r.kind) {
    case "token":
      return hasPath(f, r.target);
    case "mixin":
      return hasPath(f, r.target, false);
    case "breakpoint":
      return r.target === "*" || f.breakpoints.has(r.target);
    case "container": {
      const sizes = f.containers.get(r.target);
      return sizes !== undefined && (r.part === undefined || sizes.includes(r.part));
    }
    case "mode": {
      if (r.target === "*") return [...f.modes.values()].some((vs) => r.part === undefined || vs.includes(r.part));
      const vs = f.modes.get(r.target);
      return vs !== undefined && (r.part === undefined || vs.includes(r.part));
    }
    case "pair":
    case "local": // a variable read or set belongs to its component: `validateReferences` checks it
    case "var":
    case "scope":
      return true;
    case "state":
      return (CORE_STATES as readonly string[]).includes(r.target) || f.states.has(r.target);
  }
}

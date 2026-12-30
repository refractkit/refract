// layout's `structures` hook (ADR 0008 decision 3, A0002.13, spec 72 section 6): the settings `columns`, `grids`, `stacks` and `container` as
// owners in core's rule shape, one owner per anchor, printed in the base band's parts layer. A setting prints no variable (Q533); a value
// reads its token. An owner's rules are in A0004.7's order (base, `at` entries, values, `at` + value), and a `when` entry is one rule.
import { parseAlias } from "../../core/grammar/values.js";
import { message } from "../../core/messages/make.js";
import { classesOf } from "../../core/model/components.js";
import { conditionKey, parseIf } from "../../core/model/condition.js";
import type { Condition, Declaration, Expr, LengthUnit, Rule, TypedValue } from "../../core/model/types.js";
import { isPlain } from "../../core/schema/builder.js";
import { kebab } from "../../core/names/index.js";
import type { Message } from "../../core/messages/index.js";
import type { CheckQuery, StructuresHook } from "../../core/subsystem.js";

type D = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Put = (c: Condition, d: Declaration[], source: string) => void;

const table = (t: string): [string, string][] => t.split(" ").map((x) => x.split(":") as [string, string]);
const FLEX = table("direction:flex-direction align:align-items justify:justify-content");
const STACK = [...FLEX, ...table("wrap:flex-wrap gap:gap")];
const GRID = table(
  "templateColumns:grid-template-columns templateRows:grid-template-rows autoRows:grid-auto-rows autoColumns:grid-auto-columns justifyItems:justify-items alignItems:align-items justifyContent:justify-content alignContent:align-content gap:gap",
);
const KNOWN = ["base", "inset", "maxWidth", "when", ...FLEX.map(([k]) => k)];
const LEN = /^(-?(?:\d+\.?\d*|\.\d+))([a-z%]*)$/;

const lit = (value: TypedValue): Expr => ({ kind: "literal", value });
const txt = (v: string): Expr => lit(v.includes("(") ? { kind: "css", text: v } : { kind: "string", value: v });
/** A setting's value: a number is px, `ref()` and its alias a reference, a length string a length (as written), the rest text. */
const val = (v: unknown): Expr => {
  if (typeof v === "number") return lit({ kind: "length", value: v, unit: "px" });
  if (isPlain(v)) {
    const o = v as D;
    if (o["join"] !== undefined) return { kind: "derive", fn: "join", args: (o["join"] as unknown[]).map((x) => (typeof x === "string" ? txt(x) : val(x))) };
    if (o["local"] !== undefined) return { kind: "local", path: o["local"] };
    return o["ref"] !== undefined ? { kind: "ref", path: o["ref"] } : o["var"] !== undefined ? { kind: "var", name: o["var"], ...(o["fallback"] !== undefined && { fallback: val(o["fallback"]) }) } : o["external"] !== undefined ? { kind: "external", name: o["external"] } : txt(String(o["literal"]));
  }
  const s = String(v);
  const a = parseAlias(s);
  const m = LEN.exec(s);
  return a !== undefined ? { kind: "ref", path: a } : m && (m[2] || !Number(m[1])) ? lit({ kind: "length", value: Number(m[1]), unit: (m[2] || "px") as LengthUnit, from: "string" }) : txt(s);
};
const dec = (property: string, value: Expr, source: string): Declaration => ({ property, value, source });
/** The declarations of the settings a table names that `o` writes, in the table's order. */
const pick = (o: D, t: [string, string][], src: string): Declaration[] =>
  t.filter(([k]) => o[k] !== undefined).map(([k, p]) => dec(p, k === "gap" ? val(o[k]) : txt(o[k]), `${src}.${k}`));
const flex = (o: D, src: string): Declaration[] => (FLEX.some(([k]) => o[k] !== undefined) ? [dec("display", txt("flex"), src), ...pick(o, FLEX, src)] : []);

export const structures: StructuresHook = (slice, ctx) => {
  const s = slice as D;
  const out: Rule[] = [];
  const bps = ctx.breakpoints;
  const px = (n: string): number | undefined => bps.find((b) => b.name === n)?.px;
  const err = (path: string, problem: string, fix: string): void => ctx.report(message("build.structure-max-width", path, problem, fix));
  /** One owner: `add` puts its rules; same-condition puts are one rule; the rules are sorted into the printed order. */
  const own = (path: string, src: string, add: (put: Put) => void, responsive?: readonly string[]): void => {
    const m = new Map<string, { c: Condition; d: Declaration[]; source: string }>();
    add((c, d, source) => {
      const e = m.get(conditionKey(c));
      if (e) for (const x of d) { const i = e.d.findIndex((y) => y.property === x.property); if (i < 0) e.d.push(x); else e.d[i] = x; }
      else if (d.length) m.set(conditionKey(c), { c, d: [...d], source });
    });
    const g = (c: Condition): number => (c.axis ? 2 : 0) + (c.at ? 1 : 0);
    // an `at` is sorted by width: a `max` range first (the wider first), then `min` ranges, an `only` after the `min` of its breakpoint
    const w = (c: Condition): number => { const a = c.at; return !a ? 0 : a.min !== undefined ? (px(a.min) ?? 0) : a.only !== undefined ? (px(a.only) ?? 0) + 0.5 : -1e6 - (px(a.max ?? "") ?? 0); };
    [...m.values()].sort((a, b) => g(a.c) - g(b.c) || w(a.c) - w(b.c)).forEach((e, order) => out.push({ owner: { kind: "structural", path: `layout.structures.${path}`, ...(responsive && { responsive }) }, condition: e.c, band: "base", order, tier: order, declarations: e.d, source: e.source || src }));
  };
  /** The `when` entries of a structure: one rule each, of the settings the entry writes. */
  const when = (put: Put, o: D, src: string, f: (e: D, src: string) => Declaration[]): void =>
    (o["when"] ?? []).forEach((e: D, i: number) => put(parseIf(e["if"]), f(e, `${src}.when[${i}]`), `${src}.when[${i}]`));

  if (s["columns"] !== undefined) {
    const src = "layout.columns";
    const c: D = typeof s["columns"] === "number" ? { size: s["columns"] } : s["columns"];
    const n: number = c["size"];
    const g = c["gap"];
    const xy = isPlain(g) && ("x" in g || "y" in g);
    own("columns.row", src, (put) =>
      put({}, [
        dec("display", txt("grid"), src),
        dec("grid-template-columns", txt(`repeat(${n}, minmax(0, 1fr))`), `${src}.size`),
        ...(g === undefined ? [] : [["column-gap", "x"], ["row-gap", "y"]].flatMap(([p, k]) => ((xy ? (g as D)[k!] : g) === undefined ? [] : [dec(p!, val(xy ? (g as D)[k!] : g), `${src}.gap${xy ? `.${k}` : ""}`)]))),
      ], src),
    );
    own("columns.col", src, (put) => {
      put({}, [dec("grid-column-end", txt(`span ${n}`), `${src}.size`)], src);
      for (const b of [undefined, ...bps]) {
        const at = b && { at: { min: b.name } };
        for (let i = 1; i <= n; i++) put({ axis: { span: `${i}` }, ...at }, [dec("grid-column-end", txt(`span ${i}`), `${src}.size`)], src);
        for (let i = 0; i < n; i++) put({ axis: { offset: `${i}` }, ...at }, [dec("grid-column-start", i ? lit({ kind: "number", value: i + 1 }) : txt("auto"), `${src}.size`)], src);
      }
    }, ["span", "offset"]);
  }
  for (const [name, o] of Object.entries<D>(s["grids"] ?? {})) {
    const src = `layout.grids.${name}`;
    own(`grids.${name}`, src, (put) => {
      put({}, [dec("display", txt("grid"), src), ...pick(o, GRID, src)], src);
      when(put, o, src, (e, p) => pick(e, GRID, p));
    });
  }
  for (const [name, o] of Object.entries<D>(s["stacks"] ?? {})) {
    const src = `layout.stacks.${name}`;
    const f = (e: D, p: string): Declaration[] => [...(e["inline"] === undefined ? [] : [dec("display", txt(e["inline"] ? "inline-flex" : "flex"), `${p}.inline`)]), ...pick(e, STACK, p)];
    own(`stacks.${name}`, src, (put) => {
      put({}, f({ direction: "column", inline: false, ...o }, src), src);
      when(put, o, src, f);
    });
  }
  const c: D | undefined = s["container"] ?? (s["columns"] === undefined ? undefined : { base: "fluid" });
  if (c) {
    const src = s["container"] ? "layout.container" : "layout.columns";
    const sizes = s["sizes"] ?? {};
    /** A cap as one value: `none`, a breakpoint's width, or the value written. */
    const one = (m: unknown, at: string): Expr => {
      // a bare name that is no breakpoint (and no keyword) would print as `max-inline-size: 2xl`
      if (typeof m === "string" && px(m) === undefined && /^(-?[a-z][\w-]*|\d+x[sl])$/i.test(m) && !/^(none|inherit|initial|unset|revert(-layer)?|(max|min|fit)-content|stretch)$/.test(m))
        err(at, `maxWidth ${JSON.stringify(m)} is not a breakpoint (declared: ${bps.map((b) => b.name).join(", ") || "none"})`, "write a breakpoint, a length or none");
      return m === "none" ? txt("none") : typeof m === "string" && px(m) !== undefined ? lit(bps.find((b) => b.name === m)!.min) : val(m);
    };
    /** The `max-inline-size` of an owner that is `fixed` (a step from each breakpoint up, at the cap) or `fluid` (the cap itself, or `none` over a fixed parent). */
    const caps = (o: D, fixed: boolean, p: string, lift: boolean): [string | undefined, Declaration[]][] => {
      const m = o["maxWidth"];
      const both = typeof m === "string" && px(m) !== undefined && (m in sizes || m in (sizes["scale"] ?? {}));
      const n = typeof m === "number" ? m : typeof m === "string" ? (px(m) ?? (/^\d+(\.\d+)?px$/.test(m) ? parseFloat(m) : undefined)) : undefined;
      if (both) err(`${p}.maxWidth`, `maxWidth ${JSON.stringify(m)} names both a breakpoint and a size`, 'write the size as ref("layout.sizes.<name>"), or a length, or the breakpoint\'s width in px');
      if (!fixed) return m === undefined ? (lift ? [[undefined, [dec("max-inline-size", txt("none"), p)]]] : []) : [[undefined, [dec("max-inline-size", one(m, `${p}.maxWidth`), `${p}.maxWidth`)]]];
      if (m !== undefined && m !== "none" && n === undefined) {
        err(`${p}.maxWidth`, `a fixed container's maxWidth is a breakpoint name or a px width (900, "900px"), not ${typeof m === "object" ? "a token" : JSON.stringify(m)}`, 'write a breakpoint name or a px width, or make the container "fluid" (it takes a token or any length)');
        return [];
      }
      let last = 0;
      return bps.flatMap((b) => {
        const wd = Math.min(b.px, n ?? Infinity);
        const r: [string, Declaration[]][] = wd === last ? [] : [[b.name, [dec("max-inline-size", lit(wd === b.px ? b.min : { kind: "length", value: wd, unit: "px" }), `${p}.maxWidth`)]]];
        last = wd;
        return r;
      });
    };
    /** The rules of an owner of the container (the container itself or a variant): `at` carries the variant's condition. */
    const rules = (put: Put, o: D, p: string, axis?: D, cap = true): void => {
      const fixed = (o["base"] ?? "fluid") === "fixed";
      const lift = axis !== undefined && o["base"] === "fluid" && c["base"] === "fixed" && o["maxWidth"] === undefined;
      const [flat, steps] = (cap ? caps(o, fixed, p, lift) : []).reduce<[Declaration[], [string, Declaration[]][]]>((a, [at, d]) => (at ? a[1].push([at, d]) : a[0].push(...d), a), [[], []]);
      put({ ...(axis && { axis }) }, [...(axis ? [] : [dec("box-sizing", txt("border-box"), p), dec("inline-size", txt("100%"), p), dec("margin-inline", txt("auto"), p)]), ...(o["inset"] === undefined ? [] : [dec("padding-inline", val(o["inset"]), `${p}.inset`)]), ...flat, ...flex(o, p)], p);
      for (const [at, d] of steps) put({ ...(axis && { axis }), at: { min: at } }, d, p);
    };
    own("container", src, (put) => {
      rules(put, c, src);
      when(put, c, src, (e, p) => {
        const fixed = c["base"] === "fixed" && e["maxWidth"] !== undefined;
        if (fixed) err(`${p}.maxWidth`, "a fixed container's maxWidth steps through the breakpoints: a when entry can't change it", "write it on the container, or on a variant");
        return [...(e["inset"] === undefined ? [] : [dec("padding-inline", val(e["inset"]), `${p}.inset`)]), ...(e["maxWidth"] === undefined || fixed ? [] : [dec("max-inline-size", one(e["maxWidth"], `${p}.maxWidth`), `${p}.maxWidth`)]), ...flex(e, p)];
      });
      for (const [name, v] of Object.entries<D>(c)) if (!KNOWN.includes(name) && !name.startsWith("$") && isPlain(v)) rules(put, { ...v, base: v["base"] ?? c["base"], maxWidth: v["maxWidth"] ?? (v["base"] && v["base"] !== c["base"] ? undefined : c["maxWidth"]) }, `${src}.${name}`, { variant: name }, v["base"] !== undefined || v["maxWidth"] !== undefined);
    });
  }
  // a component variable is not a token value (the walk's `value.local-place`)
  const local = (e: Expr): boolean => e.kind === "local" || (e.kind === "derive" && e.args.some(local));
  for (const r of out) for (const d of r.declarations) if (local(d.value)) ctx.report(message("value.local-place", d.source, "a component variable is not a token value", "write the value, or ref() a token"));
  return out;
};

/** A component whose anchor class prints as a structure's (`row`, `col`, `container`, `stack-<name>`, `grid-<name>`): both rules would print on one class. `name.clash`, at the component; a part's class warns. */
export function structureClash(query: CheckQuery): Message[] {
  if (query.brand !== undefined) return [];
  const anchors = new Map<string, string>();
  for (const r of query.model.rules) {
    if (r.owner.kind !== "structural") continue;
    const [, , kind, leaf] = r.owner.path.split(".") as [string, string, string, string | undefined];
    anchors.set(kebab(kind === "columns" ? (leaf ?? kind) : leaf === undefined ? kind : `${kind.replace(/s$/, "")}-${leaf}`), `layout.${kind === "columns" ? kind : r.owner.path.slice(18)}`);
  }
  return classesOf(query.theme as D).flatMap(([cls, path]) => {
    const s = anchors.get(cls);
    const [, c, , part] = path.split(".");
    const what = part === undefined ? "component" : "part";
    return s === undefined ? [] : [message(part === undefined ? "name.clash" : "name.class-twice", path, `the ${what} ${part === undefined ? c : `${part} of ${c}`} prints the class of the structure ${s}`, `rename the ${what}`)];
  });
}

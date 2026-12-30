// A stand-in for an adapter whose target has no cascade (M2.1.T3.S4): it prints each part's `core.entries()` as data beside the token values, and its reader filters and merges them on its own. It calls neither `resolve` nor `mergeEntries`, so the
// suite's oracle and this merge are two implementations. It knows what the fixtures use and throws on anything else.
import { defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import type { AdapterUnderTest, PartContext, ReadValue, ResolveRead } from "../src/index.ts";

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Modes = Record<string, string | boolean>;
/** A printed value: read as it is, a token's (by the modes it varies with), another variable's, or one the stub cannot say. */
type Val = { v: ReadValue } | { token: string } | { local: string } | { open: true };
interface Decl { property: string; /** What the declaration resets first: a shorthand's longhands, and the logical twins of what it sets, by direction. */ resets: Record<"ltr" | "rtl", string[]>; sets: string[]; value?: Val; varying?: { suffix: string; cells: { mode: Modes; value: Val }[]; base?: Val; fallback?: string } }
export interface Entry { when: Json; noDisabledAncestor: boolean; layer: string; sets?: Modes; declarations: Decl[] }
export interface Doc {
  parts: Record<string, Entry[]>;
  tokens: Record<string, { modes: string[]; cells: { modes: Modes; value: ReadValue; /** The value from each width on, narrow to wide. */ steps: { from: number; value: ReadValue }[] }[] }>;
  /** Every mode at its default. */
  modes: Modes;
  axes: Record<string, Modes>;
  breakpoints: Record<string, number>;
  containers: Record<string, Record<string, number>>;
}

const sides = (f: (side: string) => string): string[] => ["Top", "Right", "Bottom", "Left"].map(f);
/** The shorthands the fixtures use with one value, and what each sets. */
const SHORT: Record<string, string[]> = {
  gap: ["rowGap", "columnGap"], paddingInline: ["paddingInlineStart", "paddingInlineEnd"], background: ["backgroundColor"],
  borderWidth: sides((s) => `border${s}Width`), borderStyle: sides((s) => `border${s}Style`), borderColor: sides((s) => `border${s}Color`),
  borderRadius: ["TopLeft", "TopRight", "BottomRight", "BottomLeft"].map((c) => `border${c}Radius`),
};
const combos = (modes: readonly string[], info: Json): Modes[] => modes.reduce<Modes[]>((acc, m) => acc.flatMap((c) => (info[m].kind === "values" ? info[m].values : [false, true]).map((v: string | boolean) => ({ ...c, [m]: v }))), [{}]);

/** The adapter; `break_` changes what it prints (a seeded fault). */
export const stub = (break_: (doc: Doc) => void = () => {}, capabilities: Json = {}): AdapterUnderTest =>
  defineAdapter({
    name: "stub",
    capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "resolve", utilities: false, ...capabilities },
    print(model, core, ctx) {
      if (ctx.brand !== undefined) return []; // an island: not read by the form
      const read = (v: Json): ReadValue => {
        if (v.kind === "color" && typeof v.value === "object") return { type: "color", text: core.spell(v.value, "oklch") };
        if (v.kind === "length") return { type: "length", value: v.value, unit: v.unit };
        if (v.kind === "number") return { type: "number", value: v.value };
        if (v.kind === "time") return { type: "time", value: v.value };
        if (v.kind === "css") return { type: "text", text: v.text };
        if (v.kind === "shadow") {
          const n = (f: Json): number => (f === undefined ? 0 : typeof f === "number" ? f : f.value);
          return { type: "shadow", layers: v.value.map((l: Json) => ({ inset: l.inset === true || l.inset?.value === true, offsetX: n(l.offsetX), offsetY: n(l.offsetY), blur: n(l.blur), spread: n(l.spread), color: core.spell(l.color.value, "oklch") })) };
        }
        return { type: "text", text: String(v.value) };
      };
      const tokens: Doc["tokens"] = {};
      const whens = new Map(core.values(model).map((t) => [t.path, t.when] as const));
      const val = (e: Json): Val => {
        if (e.kind === "literal") return { v: read(e.value) };
        if (e.kind === "local") return { local: e.path };
        if (e.kind !== "ref") return { open: true };
        const token = model.tokens.find((t) => t.path === e.path)!;
        const modes = [...(token.vary ?? [])];
        const edges = [...new Set((whens.get(e.path) ?? []).flatMap((w) => [w.condition.min, w.condition.max]).filter((x) => x !== undefined))].sort((a, b) => a - b);
        tokens[e.path] ??= { modes, cells: combos(modes, model.context.modes).map((c) => ({ modes: c, value: read(core.valueAt(model, e.path, c)), steps: (edges.length === 0 ? [] : [0, ...edges]).map((from) => ({ from, value: read(core.valueAt(model, e.path, c, { width: from })) })) })) };
        return { token: e.path };
      };
      const declarations = (d: Json): Decl[] => {
        const { property } = d;
        const sets = SHORT[property] ?? [property];
        if (property === "outline" && d.value?.value?.value === "none")
          return [["outlineStyle", "none"], ["outlineWidth", "medium"], ["outlineColor", "currentcolor"]].map(([p, text]) => ({ property: p!, resets: { ltr: [], rtl: [] }, sets: [p!], value: { v: { type: "text", text: text! } } }));
        if (SHORT[property] !== undefined && /\s/.test(String(d.value?.value?.value ?? "").trim())) throw new Error(`stub: ${property} with several values`);
        const resetsIn = (dir: "ltr" | "rtl"): string[] => [...new Set([...(SHORT[property] === undefined ? [] : core.longhandsOf(property)), ...sets.flatMap((p) => [...core.twinsOf(p, dir)])])].filter((p) => !sets.includes(p));
        const resets = { ltr: resetsIn("ltr"), rtl: resetsIn("rtl") };
        if (d.varying === undefined) return [{ property, resets, sets, value: val(d.value) }];
        const { suffix, cells, base, fallback } = d.varying;
        return [{ property, resets, sets, varying: { suffix, cells: cells.map((c: Json) => ({ mode: c.mode, value: val(c.value) })), ...(base !== undefined && { base: val(base) }), ...(fallback !== undefined && { fallback }) } }];
      };
      const doc: Doc = {
        parts: Object.fromEntries(core.parts(model).map((p) => [p, core.entries(model, p).map((e): Entry => {
          const rule = model.rules.find((r) => r.source === e.source && r.order === e.order)!;
          if (e.negatesDisabled) throw new Error("stub: negatesDisabled");
          return { when: e.when, noDisabledAncestor: e.excludesDisabled === true, layer: (e.when.env ?? []).length > 0 ? "env" : e.band, ...(rule.sets !== undefined && { sets: rule.sets as Modes }), declarations: e.declarations.flatMap(declarations) };
        })])),
        tokens,
        modes: Object.fromEntries(Object.entries(model.context.modes).map(([m, i]) => [m, i.kind === "values" ? i.default : false])),
        axes: Object.fromEntries(Object.entries(model.context.axes).map(([c, axes]) => [c.replace("components.", ""), Object.fromEntries(Object.entries(axes).flatMap(([a, x]) => (x.default === undefined ? [] : [[a, x.default as string | boolean]])))])),
        breakpoints: Object.fromEntries(model.context.breakpoints.map((b) => [b.name, b.px])),
        containers: Object.fromEntries(model.context.containers.map((c) => [c.name, Object.fromEntries(Object.entries(c.sizes).map(([n, l]) => [n, l.value]))])),
      };
      break_(doc);
      return [{ path: "styles.json", contents: JSON.stringify(doc) }];
    },
  });

const INHERITED = new Set(["color", "cursor", "fontFamily", "fontSize", "fontWeight", "lineHeight", "whiteSpace"]);
interface Won { value: Val; layer: string; modes: Modes }

/** The reader: the hook of a target with no cascade. `change` sees each style before the suite does. */
export const readStub = (o: { drops?: readonly string[]; /** What the reader makes of the context it is asked about (a fault: a field it does not look at). */ see?: (context: PartContext) => PartContext; change?: (style: Record<string, ReadValue | undefined>, part: string, context: PartContext) => void } = {}): ResolveRead => (files) => {
  const doc = JSON.parse(String(files["styles.json"])) as Doc;
  const componentOf = (part: string): string => part.split(".")[0]!;
  const within = (r: Json, w: number | undefined, names: Record<string, number>): boolean => {
    if (r.only !== undefined) throw new Error("stub: only");
    const px = (n: string): number => names[n] ?? Number(n.replace("px", ""));
    return w !== undefined && (r.min === undefined || w >= px(r.min)) && (r.max === undefined || w < px(r.max));
  };
  const subject = (s: Json, part: string, f: Json): boolean => {
    if (s.state?.any !== undefined) throw new Error("stub: any");
    const axes: Modes = { ...doc.axes[componentOf(part)], ...f.axes };
    const states: string[] = f.states ?? [];
    return Object.entries(s.aria ?? {}).every(([k, v]) => f.aria?.[k] === v) && Object.entries(s.axis ?? {}).every(([a, v]) => String(axes[a]) === String(v)) && (s.state?.all ?? []).every((x: string) => states.includes(x)) && !(s.state?.not ?? []).some((x: string) => states.includes(x));
  };
  const holds = (e: Entry, part: string, c: PartContext, modes: Modes): boolean => {
    const w = e.when;
    return subject(w, part, c)
      && Object.entries(w.mode ?? {}).every(([m, v]) => modes[m] === v)
      && w.pseudo === c.pseudo
      && Object.entries(w.data ?? {}).every(([k, v]) => c.data?.[k] === v)
      && (w.env ?? []).every((x: string | { dir: string }) => (typeof x === "string" ? (c.env ?? []).includes(x) : (c.dir ?? "ltr") === x.dir))
      && (w.at === undefined || within(w.at, c.width, doc.breakpoints))
      && Object.entries(w.container ?? {}).every(([n, r]) => within(r, c.containers?.[n], doc.containers[n]!))
      && (w.within === undefined || (c.ancestors ?? []).some((a) => a.part === w.within.part && subject(w.within, a.part, a) && !(e.noDisabledAncestor && (a.states ?? []).includes("disabled"))))
      && (w.has === undefined || (c.has ?? []).some((d) => d.part === w.has.part && subject(w.has, d.part, d)));
  };
  /** One element: the modes it is under and what wins on it. */
  const element = (part: string, c: PartContext, outer: Modes): { modes: Modes; won: Map<string, Won> } => {
    const list = doc.parts[part] ?? [];
    const modes = { ...outer };
    for (const e of list) if (e.sets !== undefined && holds(e, part, c, modes)) Object.assign(modes, e.sets);
    const stacks = new Map<string, Won[]>();
    for (const e of list.filter((x) => holds(x, part, c, modes)))
      for (const d of e.declarations) {
        let value = d.value;
        for (let v = d.varying; v !== undefined; ) {
          const cell = v.cells.filter((x) => Object.entries(x.mode).every(([m, y]) => modes[m] === y)).sort((a, b) => Object.keys(b.mode).length - Object.keys(a.mode).length)[0];
          value = cell?.value ?? v.base;
          const next: string | undefined = value === undefined ? v.fallback : undefined;
          v = next === undefined ? undefined : list.flatMap((x) => x.declarations).find((x) => x.property === d.property && x.varying?.suffix === next)?.varying;
        }
        // no value under these modes: back to what the layers below give
        if (value === undefined) { for (const p of d.sets) stacks.set(p, (stacks.get(p) ?? []).filter((w) => w.layer !== e.layer)); continue; }
        for (const p of d.resets[c.dir ?? "ltr"]) stacks.delete(p);
        for (const p of d.sets) stacks.set(p, [...(stacks.get(p) ?? []), { value, layer: e.layer, modes }]);
      }
    return { modes, won: new Map([...stacks].flatMap(([p, ws]) => (ws.length > 0 ? [[p, ws[ws.length - 1]!] as const] : []))) };
  };
  return {
    parts: () => Object.keys(doc.parts),
    ...(o.drops !== undefined && { drops: o.drops }),
    style(part, asked) {
      const context = o.see?.(asked) ?? asked;
      if (doc.parts[part] === undefined) return undefined;
      const root = `${componentOf(part)}.root`;
      const ancestors = [...(context.ancestors ?? [])];
      if (part !== root && !ancestors.some((a) => a.part === root)) ancestors.push({ part: root });
      const { axes: _a, states: _s, aria: _r, data: _d, has: _h, pseudo: _p, ...page } = context;
      let modes: Modes = { ...doc.modes, ...context.modes };
      const inherited = new Map<string, Won>();
      for (const [i, a] of ancestors.entries()) {
        const up = element(a.part, { ...page, ...a, ancestors: ancestors.slice(0, i) } as PartContext, modes);
        modes = up.modes;
        for (const [p, w] of up.won) if (INHERITED.has(p) || p.startsWith("--")) inherited.set(p, w);
      }
      const all = new Map([...inherited, ...element(part, { ...context, ancestors }, modes).won]);
      const say = (w: Won): ReadValue | undefined => {
        if ("v" in w.value) return w.value.v;
        if ("local" in w.value) { const x = all.get(`--${w.value.local}`); return x && say(x); }
        if (!("token" in w.value)) return undefined;
        const t = doc.tokens[w.value.token]!;
        const cell = t.cells.find((c) => t.modes.every((m) => c.modes[m] === w.modes[m]));
        const width = context.width;
        return (width === undefined ? undefined : cell?.steps.filter((x) => x.from <= width).pop()?.value) ?? cell?.value;
      };
      const style = Object.fromEntries([...all].map(([p, w]) => [p, say(w)]));
      o.change?.(style, part, asked);
      return style;
    },
  };
};

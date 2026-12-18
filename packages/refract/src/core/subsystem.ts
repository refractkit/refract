// The subsystem hook (ADR 0008 decisions 1-3): a subsystem is `defineSubsystem({ key, schema })`, and `schema` names its
// slots and their kinds. Core composes the slices it is given into the raw theme's grammar (`rawThemeOf`, in
// `grammar/top.ts`) and holds no domain name: a domain is closed to its slots, unless its schema has the `"*"` slot (any
// other name, as the colour domain). Hooks are pure; this file only describes slots and resolves them for a source.
import { foundationMixins } from "./grammar/component.js";
import { fluid, fluidEntry } from "./grammar/fluid.js";
import { scale } from "./grammar/scale.js";
import type { Rounding } from "./grammar/scale.js";
import type { LiteralResult } from "./grammar/literals.js";
import { BASE_KINDS } from "./kinds.js";
import { META } from "./grammar/meta.js";
import { name, RESERVED, tokenName } from "./grammar/names.js";
import type { ReservedRow } from "./grammar/names.js";
import { tokenNodes } from "./grammar/token.js";
import type { Props, Slot, StepSpec } from "./grammar/token.js";
import { registerStructured } from "./grammar/values.js";
import type { Source } from "./grammar/values.js";
import { bool, choice, nearest, nil, obj, oneOf, opt } from "./schema/builder.js";
import type { AnyNode, Case, DefNode, IssueText, Path, Prop } from "./schema/builder.js";

/**
 * A kind: what a value of it is (ADR 0008 d2, d3). A subsystem declares its kinds once (`defineSubsystem({ kinds })`);
 * core ships the base ones (`kinds.ts`). A slot names its kind (`token("fontWeight")`) and adds only what differs per
 * slot: its generator and setting keys. M1.T3.S1 adds `check`, `print`, `fold` and `normalize` to the same entry.
 */
export interface KindSpec {
  /** The name the model gives this kind's tokens, when it is not the kind's own (`colour` is `color`, as `TypedValue` spells it). */
  model?: string;
  /**
   * The kind's own plain cases for a source (`"none"`, a list of layers, a keyword list, a number range), replacing the
   * string, number and list cases of the shared forms; the light/dark pair is built from them (`LiteralResult`).
   */
  literal?: (source: Source) => LiteralResult;
  /** Object cases read as a value before the token form: the shape of a structured kind (a shadow layer), for a source. Atomic when it names a def. */
  structured?: (source: Source) => readonly Case[];
  /** Rows of reserved names for a slot's child and entry names, beside the grammar's own. */
  reserved?: readonly ReservedRow[];
  /** Rows of reserved names for a slot's child and entry names only. */
  childReserved?: readonly ReservedRow[];
  /** The kind's values are strings: a `join` builds one. Absent (a keyword, a number, a structured value): a `join` is an error. */
  join?: true;
  /** How a scale of this kind rounds its steps, for the message that denies `precision` (a length scale takes `precision`). */
  rounding?: Rounding;
  /** The message for a child holding only keys that are the kind's own fields or offsets, instead of "one level too deep". */
  childHint?: (keys: string[], path: Path) => IssueText | undefined;
}

/** The props of a slot's token form for a source and its kind (value forms differ between a TS and a JSON theme). */
export type PropsFn = (source: Source, kind: KindSpec) => Props;

export interface TokenOptions {
  /** The prefix of the slot's type names (`Length` → `LengthToken`). Default: the kind in PascalCase; a later slot of the kind whose keys differ takes its own slot name in PascalCase (`LetterSpacing`). */
  name?: string;
  /** Keys of the token form beside `base`, `modes`, `when` (a kind's generator and setting keys). */
  extras?: PropsFn;
  /** Keys of a child token in token form beside its five. */
  childExtras?: PropsFn;
  /** Keys of a mode entry beside `base`, `modes`, `when`. */
  entryExtras?: PropsFn;
  /** The token key that holds the slot's seed (`ladder` for a colour): a bare value over it re-seeds in a child theme instead of setting `base`. */
  seed?: string;
  /** The key of the seed's settings object that holds the parent's first seed when a child re-seeds (the merge writes it; the kind's generator reads it). */
  seedKeep?: string;
  /** The slot's values may be steps of a named scale (`{ step }`, and a number inside a token that names it, A0002.5): what the token needs, and the message when it doesn't. */
  steps?: StepSpec;
  /** Extras that are child tokens (`on`): a value, or `{ base, modes?, when?, at? }`, in the token and in a mode entry. */
  asChild?: readonly string[];
  /** Rows of reserved names for the slot's token, child and entry names, beside its kind's (typography: `fontFaces` is the domain's, never a child). */
  reserved?: readonly ReservedRow[];
}

/** A token slot: a token (a value, or the token form) of a kind. */
export interface TokenSlot extends TokenOptions {
  readonly tag: "token";
  readonly kind: string;
}

/** A key of the slice that is not a token: structure settings, or a loose placeholder until its step types it. */
export interface Setting {
  readonly tag: "setting";
  readonly make: (source: Source) => AnyNode | Prop;
  /** A setting of the theme root (typography's `fontFaces`): a brand may not write it (Q462). */
  readonly root?: true;
}

export type SlotSpec = TokenSlot | Setting;
/** Slot name → spec; the key `"*"` is the slot for any other name. */
export type Schema = Readonly<Record<string, SlotSpec>>;

/** Kind name → its entry. */
export type Kinds = Readonly<Record<string, KindSpec>>;

export interface Subsystem<K extends string = string, S extends Schema = Schema> {
  readonly key: K;
  readonly schema: S;
  /** The kinds this subsystem declares; a slot's kind is looked up here, then in core's base kinds. */
  readonly kinds?: Kinds;
}

/** `token("shadow")` names the slot's kind (ADR 0008 d2). */
export const token = (kind: string, options: TokenOptions = {}): TokenSlot => ({ tag: "token", kind, ...options });

/** A non-token key of the slice. */
export const setting = (make: (source: Source) => AnyNode | Prop, o: { root?: true } = {}): Setting => ({ tag: "setting", make, ...(o.root && { root: true as const }) });

export interface KeyOptions {
  /** The scale key: `"length"` slots take `precision`, the others round by their kind (`KindSpec.rounding`). */
  scale?: "length" | "other";
  unit?: readonly string[];
  live?: boolean;
  /** `true`: the `fluid` key of a token; `"entry"`: of a mode entry (it may also be `null`). */
  fluid?: boolean | "entry";
}

const NO_FLUID: ReservedRow = { names: ["fluid"], why: "a scaled length slot's key" };

const keySets = new Map<string, PropsFn>();
/**
 * The generator and setting keys a kind takes beside `base`, `modes`, `when`, as one function made once per option set,
 * so slots written with equal options share one set of type names. `fluid` is `grammar/fluid.ts`'s. `at` is core's (every slot takes it, M1.T1.S14).
 */
export const keys = (o: KeyOptions): PropsFn => {
  const id = JSON.stringify([o.scale, o.unit, o.live, o.fluid]);
  let fn = keySets.get(id);
  if (!fn) {
    const byKind = new Map<KindSpec, Record<string, Prop>>();
    fn = (_source, kind) => {
      let props = byKind.get(kind);
      if (!props) {
        props = {};
        if (o.scale) props["scale"] = opt(scale(o.scale === "length", kind.rounding));
        if (o.unit) props["unit"] = opt(oneOf([...o.unit]));
        if (o.live) props["live"] = opt(bool());
        if (o.fluid) props["fluid"] = opt(o.fluid === "entry" ? fluidEntry : fluid);
        byKind.set(kind, props);
      }
      return props;
    };
    keySets.set(id, fn);
  }
  return fn;
};

const pascal = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const slotName = (k: string, nameNode = name({ reserved: [RESERVED.mixins] })): void => {
  const issues: unknown[] = [];
  if (k === "mixins") throw new Error('defineSubsystem: "mixins" is reserved in every slice (core owns it)');
  if (k.startsWith("$")) throw new Error(`defineSubsystem: "${k}" is a metadata key, not a slot`);
  nameNode.check(k, [], issues as never);
  if (issues.length > 0) throw new Error(`defineSubsystem: "${k}" is not a valid slot name`);
};

/** Declares a subsystem. Returns its argument, typed with its literal key and slots. A bad schema is a programming error, so it throws. */
export function defineSubsystem<const K extends string, const S extends Schema>(subsystem: { key: K; kinds?: Kinds; schema: S }): Subsystem<K, S> {
  slotName(subsystem.key);
  for (const k of Object.keys(subsystem.schema)) if (k !== "*") slotName(k);
  return subsystem;
}

/** The entry of a kind: the subsystem's own, then core's base kinds. An unknown kind is a programming error, found when the grammar is composed. */
export function kindOf(sub: Subsystem, kind: string, where: string): KindSpec {
  const own = sub.kinds && Object.prototype.hasOwnProperty.call(sub.kinds, kind) ? sub.kinds[kind] : undefined;
  const found = own ?? (Object.prototype.hasOwnProperty.call(BASE_KINDS, kind) ? BASE_KINDS[kind as keyof typeof BASE_KINDS] : undefined);
  if (found) return found;
  const near = nearest(kind, [...Object.keys(sub.kinds ?? {}), ...Object.keys(BASE_KINDS)]);
  throw new Error(`${where}: unknown kind ${JSON.stringify(kind)}${near ? ` (did you mean ${JSON.stringify(near)}?)` : ""}; declare it in the subsystem's kinds, or use one of core's: ${Object.keys(BASE_KINDS).join(", ")}`);
}

const same = (a: TokenSlot, b: TokenSlot): boolean => a.kind === b.kind && a.extras === b.extras && a.childExtras === b.childExtras && a.entryExtras === b.entryExtras && a.steps === b.steps && a.asChild === b.asChild && a.reserved === b.reserved && a.seed === b.seed && a.seedKeep === b.seedKeep;

interface Variant {
  spec: TokenSlot;
  name: string;
  bySource: Map<string, Slot>;
}

/** Resolves slot specs for a source, one `Slot` per type-name prefix (slots with the same kind and options share their defs). */
export class SlotTable {
  private readonly variants = new Map<string, Variant[]>();
  /** Key → the slots that take it (their key, or the domain's for a `"*"` slot), in schema order: the composed slices say which slot takes which key. */
  private readonly takers = new Map<string, string[]>();
  /** The domains whose `"*"` slot holds their tokens (`colors`). */
  private readonly stars = new Set<string>();

  /** The message for a generator or setting key written on a slot that doesn't take it (`typography.fontWeight.scale`); undefined elsewhere. */
  private readonly denied = (v: string, path: Path): IssueText | undefined => {
    const takers = this.takers.get(v);
    if (!takers || path.length !== 3) return undefined;
    const domain = String(path[0]);
    const star = this.stars.has(domain);
    const label = star ? domain : String(path[1]);
    if (takers.includes(label)) return undefined;
    const list = `${takers.slice(0, 4).join(", ")}${takers.length > 4 ? ", …" : ""}`;
    if (v === "fluid") return { problem: `${label} takes no fluid`, fix: `fluid needs a scaled length slot (${list}); write the child under another name`, code: "name.reserved" };
    return {
      problem: star ? `${domain} tokens take no ${v}` : `${label} takes no ${v}`,
      fix: `${v} belongs to ${list}; remove it from ${star ? "this token" : label}, or write the child under another name`,
      code: "name.reserved",
    };
  };

  /** `key` is the slot's own key in its schema (`letterSpacing`): a slot whose keys differ from an earlier slot of its kind takes it as its type-name prefix (`LetterSpacingToken`). */
  slot(spec: TokenSlot, kind: KindSpec, source: Source, where: string, key: string, domain: string, lengths = false): Slot {
    const base = spec.name ?? pascal(spec.kind);
    const list = this.variants.get(base) ?? [];
    this.variants.set(base, list);
    let hit = list.find((v) => same(v.spec, spec));
    if (!hit) {
      // Same kind, different keys (two length slots with another `unit`): the later one takes its slot's own name as the prefix, never a number. An explicit name may not clash.
      if (list.length > 0 && spec.name) throw new Error(`${where}: two slots with different options would both emit the type names "${base}…"; pass a distinct name to token()`);
      const own = key === "" || key === "*" ? "" : pascal(key);
      if (list.length > 0 && (own === "" || [...this.variants.values()].some((vs) => vs.some((v) => v.name === own)))) throw new Error(`${where}: two slots of kind "${spec.kind}" with different options need distinct slot names for their type names`);
      list.push((hit = { spec, name: list.length === 0 ? base : own, bySource: new Map() }));
    }
    const memoKey = `${source}:${lengths}`;
    let slot = hit.bySource.get(memoKey);
    const label = key === "*" ? domain : key;
    if (key === "*") this.stars.add(domain);
    if (!slot) {
      const extras = spec.extras?.(source, kind);
      slot = {
        name: hit.name,
        kind: spec.kind,
        ...(kind.model && { model: kind.model }),
        // keys of the token that set how it reads, not generators: the core ones (`live`, `unit`) and the one that names the palette steps
        settings: [...Object.keys(extras ?? {}).filter((k) => k === "live" || k === "unit"), ...(spec.steps ? [spec.steps.needs] : [])],
        ...(!kind.join && { noJoin: true as const }),
        ...(extras && { extras }),
        ...(extras && "fluid" in extras && { fluid: true as const }),
        ...(spec.childExtras && { childExtras: spec.childExtras(source, kind) }),
        ...(spec.entryExtras && { entryExtras: spec.entryExtras(source, kind) }),
        ...(spec.steps && { steps: spec.steps }),
        ...(spec.seed && { seed: spec.seed }),
        ...(spec.seedKeep && { seedKeep: spec.seedKeep }),
        ...(spec.asChild && { asChild: spec.asChild }),
        // In a domain with a fluid slot, a slot with no `fluid` key reserves the name (`colors.fluid` stays a name; ADR 0002 d4), so `fluid` there says where it goes (`denied`) instead of being a child.
        reserved: [...(kind.reserved ?? []), ...(spec.reserved ?? []), ...(lengths && !(extras && "fluid" in extras) ? [NO_FLUID] : [])],
        ...(kind.childReserved && { childReserved: kind.childReserved }),
        ...(kind.structured && { structured: kind.structured(source) }),
        ...(kind.literal && { literal: kind.literal(source) }),
        ...(kind.childHint && { childHint: kind.childHint }),
        denied: this.denied,
      };
      hit.bySource.set(memoKey, slot);
    }
    for (const k of Object.keys(slot.extras ?? {})) {
      const list = this.takers.get(k) ?? [];
      this.takers.set(k, list);
      if (!list.includes(label)) list.push(label);
    }
    return slot;
  }
}

/**
 * One subsystem's domain for a source: `{ mixins?, <slots and settings>, $description?, $extensions? }`. Closed to its
 * slots, unless the schema has `"*"` (every other name is a token of that slot).
 */
export function domainOf(source: Source, sub: Subsystem, table: SlotTable): ObjNodeOf {
  const props: Record<string, AnyNode | Prop> = { mixins: opt(foundationMixins(source)) };
  let rest: Slot | undefined;
  // A domain with a scaled length slot (one that takes `fluid`) is a length domain.
  const lengths = Object.entries(sub.schema).some(([k, sp]) => sp.tag === "token" && "fluid" in (sp.extras?.(source, kindOf(sub, sp.kind, `${sub.key}.${k}`)) ?? {}));
  for (const [k, spec] of Object.entries(sub.schema)) {
    const where = `${sub.key}.${k}`;
    if (spec.tag === "setting") {
      if (k === "*") throw new Error(`${where}: the "*" slot is a token slot`);
      props[k] = opt(spec.make(source) as AnyNode); // `opt` takes a node or a prop
    } else if (k === "*") rest = table.slot(spec, kindOf(sub, spec.kind, where), source, where, "*", sub.key, lengths);
    else {
      const slot = table.slot(spec, kindOf(sub, spec.kind, where), source, where, k, sub.key, lengths);
      props[k] = opt(tokenNodes(slot, source).token as DefNode);
      for (const r of slot.reserved ?? []) if (r.field) registerStructured({ where, noun: r.noun ?? slot.kind ?? k, names: r.names, fields: Object.keys(r.messages ?? {}) });
    }
  }
  const listed = ["mixins", ...Object.keys(sub.schema).filter((k) => k !== "*")];
  return obj(
    { ...props, ...META },
    rest
      ? { rest: { key: tokenName(rest.reserved), value: tokenNodes(rest, source).token }, kebabUnique: true, where: sub.key, what: `the ${sub.key} domain` }
      : { where: `${sub.key} (keys: ${listed.join(", ")})`, what: `the ${sub.key} domain` },
  );
}
type ObjNodeOf = ReturnType<typeof obj>;

/** The token slots of a domain that have a `fluid` field (the scaled length slots; `*` is the domain's token slot): where a brand may write `fluid: null` (Q585, Q587). */
export function fluidSlotsOf(source: Source, sub: Subsystem): string[] {
  return Object.entries(sub.schema)
    .filter(([k, sp]) => sp.tag === "token" && "fluid" in (sp.extras?.(source, kindOf(sub, sp.kind, `${sub.key}.${k}`)) ?? {}))
    .map(([k]) => k);
}

/** What a brand says of a key it may not write (Q575): `root` settings are the theme root's, the rest are rules. */
const BRAND_TOKENS_ONLY: IssueText = { problem: "a brand changes token values only", fix: "make it a child file with a themes entry" };
const brandRoot = (domain: string, key: string): IssueText => ({
  problem: `"${key}" is set once, at the theme root (${domain}.${key})`,
  fix: `move it to ${domain}.${key} in the theme; a brand changes which values tokens take, not what the root declares`,
});

/**
 * One subsystem's domain as a brand writes it (Q575): its token slots in their child (partial) form, nothing else. `mixins` and
 * the settings are refused with the rule (so the types hold only the slots). Run on the slots `domainOf` made, so a slot-name clash is found there.
 */
export function brandDomainOf(source: Source, sub: Subsystem, table: SlotTable): ObjNodeOf {
  const props: Record<string, AnyNode | Prop> = {};
  const deny: Record<string, IssueText> = { mixins: BRAND_TOKENS_ONLY };
  let rest: Slot | undefined;
  // null is read here so the brand's refine can say why it is refused (a brand changes values, Q575); the type admits it.
  const child = (slot: Slot): AnyNode => choice([[{ type: "null" }, nil()], [{ else: true }, tokenNodes(slot, source).token.partial()]]);
  const lengths = Object.entries(sub.schema).some(([k, sp]) => sp.tag === "token" && "fluid" in (sp.extras?.(source, kindOf(sub, sp.kind, `${sub.key}.${k}`)) ?? {}));
  for (const [k, spec] of Object.entries(sub.schema)) {
    const where = `${sub.key}.${k}`;
    if (spec.tag === "setting") deny[k] = spec.root ? brandRoot(sub.key, k) : BRAND_TOKENS_ONLY;
    else if (k === "*") rest = table.slot(spec, kindOf(sub, spec.kind, where), source, where, "*", sub.key, lengths);
    else props[k] = opt(child(table.slot(spec, kindOf(sub, spec.kind, where), source, where, k, sub.key, lengths)));
  }
  const common = { deny, tsDeny: [] as string[] };
  return obj(
    { ...props, ...META },
    rest
      ? { ...common, rest: { key: tokenName(rest.reserved), value: child(rest) }, kebabUnique: true, where: sub.key, what: `the ${sub.key} domain of a brand` }
      : { ...common, where: `${sub.key} of a brand (keys: ${Object.keys(props).join(", ")})`, what: `the ${sub.key} domain of a brand` },
  );
}

// The DTCG composites (ADR 0008 decision 3, Q376; step 205): a foundation mixin whose `css` properties are exactly a composite's fields exports as that composite, one more token at the mixin's path, its members aliases to the
// tokens the mixin reads or literal values, marked `origin: "composite"` in the profile so the importer does not create it twice (ADR 0009 decision 2). Any other mixin exports nothing here (the profile carries them, as owners).
import type { Core, ThemeModel } from "@theme-registry/refract/adapter";
import { dtcgLiteral } from "./shapes.js";

type Dict = Record<string, unknown>;
const PROFILE = "com.refractkit.profile";

/**
 * A composite: its DTCG type, and per mixin property its DTCG member name and the type the member holds. Order is the order members print in. A `fill` is the value DTCG needs when the mixin leaves the property out
 * (DTCG's typography has all five members; an absent letter spacing is none, 0 px): the profile lists it under `filled`, so import does not write it (Q1119).
 */
const COMPOSITES: Record<string, Record<string, { member: string; type: string; fill?: unknown }>> = {
  typography: {
    fontFamily: { member: "fontFamily", type: "fontFamily" },
    fontSize: { member: "fontSize", type: "dimension" },
    fontWeight: { member: "fontWeight", type: "fontWeight" },
    lineHeight: { member: "lineHeight", type: "number" },
    letterSpacing: { member: "letterSpacing", type: "dimension", fill: { value: 0, unit: "px" } },
  },
  border: {
    borderColor: { member: "color", type: "color" },
    borderWidth: { member: "width", type: "dimension" },
    borderStyle: { member: "style", type: "strokeStyle" },
  },
};

export interface Composites {
  /** The composite tokens to write, at the mixin's path. */
  tokens: { path: string; token: Dict }[];
  /** A mixin that has a composite's shape but cannot be written, and why (`reads <path>`, `invalid <type>.<member>`). */
  left: { path: string; why: string; fix: string }[];
  /** A mixin that is three or four of a composite's members and nothing else, one short of exporting: what it lacks. */
  near: { path: string; type: string; missing: string[] }[];
}

/**
 * @param printed the tokens the files hold, path to DTCG type (what a member may alias).
 * @param ref the printer's alias rewrite (a token that is also a group is read at its `$root`).
 */
export const compositesOf = (model: ThemeModel, _core: Core, o: { printed: ReadonlyMap<string, string>; ref: (v: unknown) => unknown; profile: boolean }): Composites => {
  const out: Composites = { tokens: [], left: [], near: [] };
  const byOwner = new Map<string, ThemeModel["rules"][number][]>();
  for (const r of model.rules) if (r.owner.kind === "mixin") (byOwner.get(r.owner.path) ?? byOwner.set(r.owner.path, []).get(r.owner.path)!).push(r);
  for (const [path, rules] of byOwner) {
    const rule = rules[0]!;
    // one unconditioned entry, no `use`, nothing that varies: anything else is not a composite
    if (rules.length !== 1 || Object.keys(rule.condition).length > 0 || (rule.use?.length ?? 0) > 0 || (rule.varying?.length ?? 0) > 0) continue;
    const props = rule.declarations.map((d) => d.property);
    if (new Set(props).size !== props.length) continue;
    // the composite whose members the mixin sets, all of them or all but the ones DTCG can be given a default for
    const found = Object.entries(COMPOSITES).find(([, f]) => props.every((p) => p in f) && Object.entries(f).every(([k, m]) => props.includes(k) || m.fill !== undefined));
    if (found === undefined) {
      // three or four members of one composite and nothing else: say what is missing
      const near = Object.entries(COMPOSITES).find(([, f]) => props.length >= 3 && props.length < Object.keys(f).length && props.every((p) => p in f));
      if (near !== undefined) out.near.push({ path, type: near[0], missing: Object.keys(near[1]).filter((k) => !props.includes(k)) });
      continue;
    }
    const [type, fields] = found;
    const members: Dict = {};
    const filled: string[] = [];
    let why: string | undefined;
    for (const [prop, f] of Object.entries(fields)) {
      const d = rule.declarations.find((x) => x.property === prop);
      if (d === undefined) {
        members[f.member] = f.fill;
        filled.push(prop);
        continue;
      }
      const expr = d.value;
      if (expr.kind === "ref") {
        const kind = o.printed.get(expr.path);
        if (kind === undefined) why ??= `reads ${expr.path}`;
        else if (kind !== f.type) why ??= `invalid ${type}.${f.member}`;
        members[f.member] = `{${expr.path}}`;
      } else {
        const lit = expr.kind === "literal" ? dtcgLiteral(f.type, expr.value) : undefined;
        if (lit === undefined) why ??= `invalid ${type}.${f.member}`;
        members[f.member] = lit;
      }
    }
    if (why !== undefined) {
      out.left.push({ path, why, fix: why.startsWith("reads ") ? `it reads ${why.slice(6)}, which is not in the token files; fix that token and this one prints` : `${why.slice(8)} is not a value DTCG 2025.10 accepts for it (px and rem lengths only, a colour as hex or rgb(), a weight and a stroke style from DTCG's lists, a reference to a token of that type)` });
      continue;
    }
    out.tokens.push({ path, token: { $type: type, $value: o.ref(members), ...(o.profile && { $extensions: { [PROFILE]: { origin: "composite", written: { default: o.ref(members) }, ...(filled.length > 0 && { filled }) } } }) } });
  }
  return out;
};

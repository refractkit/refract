// Reading a 0.1 recipe (step 217): its declarations as 0.2 `css`, its `states` and `responsive` as condition entries, and its `variants` as 0.1 desugars them (a sibling recipe `<recipe>-<variant>`,
// the delta merged onto the base: a field replaces and `null` drops it, `css` merges by property, states by condition, `responsive` appends; 0.1's "Variants — modifiers on a recipe").
// A domain recipe's fields are read with 0.1's `PROPERTY_CSS_MAP` of that domain (`recipe-fields.ts`); a component recipe's own `css` and `vars` are 0.2's already (literal-first, `ref`, `local`, `join`).
import { clone, isObj } from "../path.js";
import { BORDER_ASPECTS, borderProperty, FIELD_CSS, FIELD_TOKEN, LITERAL_FIELDS } from "./recipe-fields.js";
import type { FieldReader } from "./recipe-fields.js";
import { CONDITION_KEYS, entryCondition } from "./conditions.js";
import type { CondOpts } from "./conditions.js";
import type { Dict } from "../types.js";

/** The keys a component recipe composes from: a domain's recipe each (0.1's composition fields), in the order 0.1 printed the domains (a later class wins at equal specificity). */
export const COMPOSITION = ["colors", "typography", "layout", "effects", "borders", "animation"] as const;

/** One condition entry of a recipe: the 0.2 condition (no axis yet), what it sets, and where it came from. */
export interface Entry {
  cond: Dict;
  /** A 0.1 `target`: the variant of the recipe the entry scopes to. */
  target?: string;
  /** A pseudo-element the entry styles (a 0.1 `pseudo` block, or the `placeholder` state). */
  pseudo?: string;
  /** A responsive `variant` swap: the sibling recipe (or `recipe.variant`) the entry adopts at its breakpoint. */
  swap?: string;
  /** Where 0.1 sorted the entry's own state (a lone state). */
  order?: number;
  /** Where 0.1 sorted its `has`, when it has a state too. */
  order2?: number;
  css: Dict;
  vars: Dict;
  use: string[];
  /** The 0.1 path of the entry, for the report. */
  from: (string | number)[];
}
/** An entry 0.2 has no condition for here: left out and listed. */
export interface Unread {
  from: (string | number)[];
  why: string;
  /** What the author does about it (default: a later release converts it). */
  fix?: string;
}
/** A 0.1 recipe read: its base content, its entries and what could not be read. */
export interface ReadRecipe {
  css: Dict;
  vars: Dict;
  /** Composition fields (component recipes): domain → the 0.1 recipe reference, `null` dropped. */
  fields: Record<string, string | null>;
  sets?: Dict;
  entries: Entry[];
  unread: Unread[];
}

const camel = (s: string): string => (s.startsWith("--") ? s : s.replace(/-+([a-z0-9])/g, (_, c: string) => c.toUpperCase()));

/** A domain recipe's declarations (a base, a state entry or a responsive entry) as 0.2 `css`. */
export function domainCss(domain: string, block: Dict, reader: FieldReader, from: (string | number)[], unread: Unread[], inherit?: { as: string; side?: string }): Dict {
  const css: Dict = {};
  const as = typeof block["as"] === "string" ? block["as"] : (inherit?.as ?? "border");
  const side = typeof block["side"] === "string" ? block["side"] : inherit?.side;
  for (const [k, v] of Object.entries(block)) {
    if (CONDITION_KEYS.has(k) || k === "states" || k === "responsive" || k === "variants" || k === "as" || k === "side") continue;
    if (v === null || v === undefined || v === "") continue;
    if (domain === "colors") {
      css[camel(k)] = typeof v === "string" ? (reader.colour(v) !== undefined ? { ref: reader.colour(v)! } : v) : v;
      continue;
    }
    if (domain === "borders") {
      if (!BORDER_ASPECTS.includes(k) || typeof v !== "string") {
        unread.push({ from: [...from, k], why: `the borders recipe key ${JSON.stringify(k)} is not a border aspect` });
        continue;
      }
      const token = reader.token("borders", k, v);
      css[borderProperty(as, side, k)] = { ref: token ?? (k === "color" ? v : `borders.${k}.${v}`) };
      continue;
    }
    const props = FIELD_CSS[domain]?.[k];
    if (props === undefined) {
      unread.push({ from: [...from, k], why: `the ${domain} recipe key ${JSON.stringify(k)} is not one 0.1 read` });
      continue;
    }
    let value: unknown;
    if ((LITERAL_FIELDS[domain] ?? []).includes(k) || typeof v !== "string") value = v;
    else {
      const token = reader.token(domain, k, v) ?? (FIELD_TOKEN[domain]?.[k] !== undefined ? (v === "base" ? FIELD_TOKEN[domain]![k]! : `${FIELD_TOKEN[domain]![k]!}.${v}`) : undefined);
      // a token the theme does not hold is kept as 0.1 named it, so the check flags it (0.1 failed the build there too)
      value = token === undefined ? v : k === "blur" ? { join: ["blur(", { ref: token }, ")"] } : { ref: token };
    }
    for (const p of props) css[p] = value;
  }
  return css;
}

/** A 0.1 `states` value (the list, or the deprecated map) as a list of entries. */
export function stateList(states: unknown): Dict[] {
  if (Array.isArray(states)) return states.filter(isObj);
  if (isObj(states)) return Object.entries(states).filter(([, d]) => isObj(d)).map(([s, d]) => ({ state: s, ...(d as Dict) }));
  return [];
}

/** A recipe's own entries (`states`, `responsive`, and, for a component, `pseudo` blocks), read with `body` for each entry's declarations. */
function readEntries(item: Dict, from: (string | number)[], body: (e: Dict, at: (string | number)[]) => Pick<Entry, "css" | "vars" | "use">, unread: Unread[], opts: CondOpts, pseudo?: string): Entry[] {
  const out: Entry[] = [];
  const one = (e: Dict, at: (string | number)[]): void => {
    if (opts.aliases !== undefined) opts.aliases.at = at;
    const c = entryCondition(e, opts);
    if (!c.ok) {
      unread.push({ from: at, why: c.why, ...(c.fix !== undefined && { fix: c.fix }) });
      return;
    }
    if (c.pseudo !== undefined && pseudo !== undefined) {
      unread.push({ from: at, why: "a pseudo-element state inside a pseudo block" });
      return;
    }
    out.push({ cond: c.cond, ...(c.target !== undefined && { target: c.target }), ...((c.pseudo ?? pseudo) !== undefined && { pseudo: (c.pseudo ?? pseudo)! }), ...(c.swap !== undefined && { swap: c.swap }), ...(c.order !== undefined && { order: c.order }), ...(c.order2 !== undefined && { order2: c.order2 }), ...body(e, at), from: at });
  };
  const states = item["states"];
  stateList(states).forEach((e, i) => one(e, Array.isArray(states) ? [...from, "states", i] : [...from, "states", e["state"] as string]));
  if (Array.isArray(item["responsive"])) item["responsive"].forEach((e, i) => (isObj(e) ? one(e, [...from, "responsive", i]) : undefined));
  return out;
}

/** A domain recipe read (its base, entries, and with `inherit` the borders `as`/`side` of the recipe a variant sits on). */
export function readDomainRecipe(domain: string, item: Dict, reader: FieldReader, from: (string | number)[], opts: CondOpts = {}): ReadRecipe {
  const unread: Unread[] = [];
  const as = { as: typeof item["as"] === "string" ? item["as"] : "border", ...(typeof item["side"] === "string" && { side: item["side"] }) };
  const css = domainCss(domain, item, reader, from, unread);
  const entries = readEntries(item, from, (e, at) => ({ css: domainCss(domain, e, reader, at, unread, as), vars: {}, use: [] }), unread, opts);
  return { css, vars: {}, fields: {}, entries, unread };
}

/** A component recipe read: its composition fields, own `css`/`vars`, `modes` (→ `sets`), entries and `pseudo` blocks. */
export function readComponentRecipe(item: Dict, from: (string | number)[], opts: CondOpts = {}): ReadRecipe {
  const unread: Unread[] = [];
  const fields: Record<string, string | null> = {};
  for (const d of COMPOSITION) if (item[d] !== undefined) fields[d] = typeof item[d] === "string" ? (item[d] as string) : null;
  const body = (e: Dict): Pick<Entry, "css" | "vars" | "use"> => ({ css: isObj(e["css"]) ? clone(e["css"]) : {}, vars: isObj(e["vars"]) ? clone(e["vars"]) : {}, use: [] });
  const entries = readEntries(item, from, body, unread, opts);
  if (isObj(item["pseudo"])) {
    for (const [p, block] of Object.entries(item["pseudo"])) {
      if (!isObj(block)) continue;
      const at = [...from, "pseudo", p];
      if (p === "range-thumb" || p === "range-track") {
        unread.push({ from: at, why: `the pseudo-element ${p} has no one selector in 0.2 (each browser needs its own, and they cannot share a rule)`, fix: `write its declarations under globals.elements as "input[type=range]::-webkit-slider-${p.slice(6)}" and "input[type=range]::-moz-range-${p.slice(6)}" (the track's webkit name is ::-webkit-slider-runnable-track)` });
        continue;
      }
      entries.push({ cond: {}, pseudo: p, ...body(block), from: at });
      entries.push(...readEntries(block, at, body, unread, opts, p));
    }
  }
  for (const k of Object.keys(item))
    if (!["css", "vars", "states", "responsive", "variants", "pseudo", "modes", ...COMPOSITION].includes(k)) unread.push({ from: [...from, k], why: `the component recipe key ${JSON.stringify(k)} is not one 0.1 read` });
  return { css: body(item).css, vars: body(item).vars, fields, ...(isObj(item["modes"]) && { sets: clone(item["modes"]) }), entries, unread };
}

/**
 * 0.1's variant merge on the raw recipe (`<recipe>-<variant>`): a field replaces and `null` drops it, `css` and `vars` merge by key, `states` append (a later entry with the same condition wins per property,
 * as 0.1 merged states by name), `responsive` appends; the base's entries scoped to this variant (`target`) apply to it unscoped, and those scoped to another variant do not.
 */
export function rawVariant(base: Dict, delta: Dict, variant: string): Dict {
  const out: Dict = {};
  for (const [k, v] of Object.entries(base)) if (k !== "variants" && k !== "states" && k !== "responsive") out[k] = clone(v);
  for (const [k, v] of Object.entries(delta)) {
    if (k === "states" || k === "responsive") continue;
    if (v === null) delete out[k];
    else if ((k === "css" || k === "vars") && isObj(v) && isObj(out[k])) out[k] = { ...(out[k] as Dict), ...clone(v) };
    else out[k] = clone(v);
  }
  // 0.1 printed the base's untargeted entries, then the variant's own, then the base's entries targeted at this variant
  const untargeted = (list: Dict[]): Dict[] => list.filter((e) => e["target"] === undefined);
  const targeted = (list: Dict[]): Dict[] => list.filter((e) => e["target"] === variant).map(({ target: _t, ...e }) => e);
  const baseStates = stateList(base["states"]);
  const states = [...untargeted(baseStates), ...stateList(delta["states"]), ...targeted(baseStates)];
  if (states.length > 0) out["states"] = states;
  const baseResp = Array.isArray(base["responsive"]) ? base["responsive"].filter(isObj) : [];
  const resp = [...untargeted(baseResp), ...(Array.isArray(delta["responsive"]) ? delta["responsive"].filter(isObj) : []), ...targeted(baseResp)];
  if (resp.length > 0) out["responsive"] = resp;
  return out;
}

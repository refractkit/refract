// `brands` (ADR 0003, Q277, Q456-Q462, Q575): brand-mode values in the theme file. An entry is a values-only child that changes
// existing tokens: the token slots of each domain in their child form, plus `route: "island"`. Everything else is refused with the rule.
import { def, isPlain, obj, oneOf, opt, rec } from "../schema/builder.js";
import type { AnyNode, DefNode, IssueText, Prop, RefineIssue } from "../schema/builder.js";
import { NO_MARKS_FLUID_REF, NO_MARKS_REF } from "../schema/emit-json.js";
import { META } from "./meta.js";
import { name } from "./names.js";

const keys = (names: readonly string[], text: IssueText): Record<string, IssueText> => Object.fromEntries(names.map((k) => [k, text]));

const DENY: Record<string, IssueText> = {
  ...keys(["globals"], { problem: "a brand holds values only", fix: "put element rules in the theme, or make the brand a child file" }),
  ...keys(["external"], { problem: "a brand holds values only: external is the theme's", fix: "set external in the theme, or make the brand a child file" }),
  ...keys(["extends"], { problem: "a brand extends this theme already", fix: "remove extends" }),
  ...keys(["modes"], { problem: "a brand holds values only: it can't change a mode's default (a brand that is dark by default is the app's attribute)", fix: 'set that mode\'s attribute beside the brand attribute (data-<prefix>-theme="dark" next to data-<prefix>-brand), or make it a child file with a themes entry' }),
  ...keys(["states", "components", "utilities", "brands", "presets"], { problem: "a brand holds values only", fix: "make it a child file with a themes entry" }),
  ...keys(["breakpoints", "rootSize", "queryUnit", "containers"], { problem: "a brand may not change breakpoints or container sizes", fix: "a media or container query can't read a variable: change them in the theme, or make the brand a child file" }),
};

const CHANGES_ONLY: IssueText = { problem: "a brand changes token values only", fix: "make it a child file with a themes entry" };
const EMPTY: IssueText = { problem: "an empty brand", fix: 'write what the brand changes (colors: { brand: "#2563eb" }), or remove it', code: "shape.empty" };

/** A brand changes existing tokens: no `$new`, `$replace` or `null` anywhere in its domains (Q575), but `fluid: null` (Q585). */
/** The slots of each domain that have a `fluid` field: the one place a brand may hold a null. */
type FluidSlots = Readonly<Record<string, readonly string[]>>;
/**
 * `fluid: null` removes a scale's fluid, a field of the token (A0002.6, Q478, Q585, Q587): it is a field only on a scaled length slot
 * (`layout.spacing.fluid`), or in a mode entry of one (`layout.spacing.modes.<mode>.<value>.fluid`, to any depth). A token named
 * `fluid` in a domain with no such slot is a token, and its `null` a removal (Q575).
 */
const isFluidField = (path: readonly (string | number)[], slots: FluidSlots): boolean => {
  const [domain, slot, ...tail] = path;
  if (typeof domain !== "string" || typeof slot !== "string" || tail[tail.length - 1] !== "fluid") return false;
  const mid = tail.slice(0, -1);
  if (mid.length % 3 !== 0 || !mid.every((x, i) => i % 3 !== 0 || x === "modes")) return false;
  const of = slots[domain] ?? [];
  return of.includes(slot) || of.includes("*");
};
const walk = (v: unknown, path: (string | number)[], out: RefineIssue[], slots: FluidSlots): void => {
  if (v === null && isFluidField(path, slots)) return;
  if (v === null) out.push({ path, kind: "type", text: CHANGES_ONLY });
  else if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...path, i], out, slots));
  else if (isPlain(v))
    for (const [k, x] of Object.entries(v)) {
      if (k === "$extensions" || x === undefined) continue;
      if (k === "$new" || k === "$replace") out.push({ path: [...path, k], kind: "unknown-key", text: CHANGES_ONLY });
      else walk(x, [...path, k], out, slots);
    }
};
/** A domain has something to change when it holds a key besides its metadata. */
const nonEmpty = (d: unknown): boolean => isPlain(d) && Object.keys(d).some((k) => d[k] !== undefined && k !== "$description" && k !== "$extensions");

/**
 * `brands: { <name>: <brand> }`. `domains` are the brand forms of the theme's domains (token slots only, in the child form);
 * the entry's own `partial()` is itself (a child theme writes the same entry or `null`, Q461), so its rules hold in both.
 */
export const brands = (domains: Readonly<Record<string, DefNode>>, suffix: string, fluidSlots: FluidSlots = {}): AnyNode => {
  const props: Record<string, Prop> = {};
  for (const [k, d] of Object.entries(domains)) props[k] = opt(d);
  const domainKeys = Object.keys(domains);
  // a domain with a scaled length slot also lets a field `fluid: null` through; the others take no null at all
  const noMarksOf = (k: string): string => ((fluidSlots[k]?.length ?? 0) > 0 ? NO_MARKS_FLUID_REF : NO_MARKS_REF);
  const entry = def(`Brand${suffix}`, () =>
    obj(
      {
        ...props,
        route: opt(oneOf(["island"], { msg: (v) => ({ problem: `route ${typeof v === "string" ? JSON.stringify(v) : "value"} is not a route of a brand`, fix: 'write route: "island" (a brand without route is a value of the brand mode)' }) })),
        ...META,
      },
      {
        what: "a brand",
        where: `a brand (the theme's domains: ${domainKeys.join(", ")}; route)`,
        typeHint: (v) => `write what the brand changes: { colors: { brand: ${typeof v === "string" ? JSON.stringify(v) : '"#2563eb"'} } }`,
        deny: DENY,
        tsDeny: [], // the type is closed already: completion offers the domains, route and metadata only
        minProps: { n: 1, msg: EMPTY },
        // the schema states the Q575 rule too: no $new, $replace or null anywhere below a domain (the runtime walk gives the message)
        jsonRules: [{ properties: Object.fromEntries(domainKeys.map((k) => [k, { $ref: noMarksOf(k) }])) }],
        partialJsonRules: [{ properties: Object.fromEntries(domainKeys.map((k) => [k, { $ref: noMarksOf(k) }])) }],
        refine: [
          // a brand holding only a key it may not hold is told that refusal and nothing more: it is not "empty" as well
          { reads: domainKeys, rule: (v) => { const held = Object.keys(v).filter((k) => v[k] !== undefined); return held.length > 0 && held.every((k) => domainKeys.includes(k) || k === "route" || k in META) && !domainKeys.some((k) => nonEmpty(v[k])) ? [{ kind: "missing" as const, text: EMPTY }] : []; } },
          {
            reads: domainKeys,
            rule: (v) => {
              const out: RefineIssue[] = [];
              for (const k of domainKeys) if (v[k] !== undefined) walk(v[k], [k], out, fluidSlots);
              return out;
            },
          },
        ],
      },
    ),
  );
  const own: DefNode = { ...entry, partial: () => own };
  const DEFAULT: IssueText = { problem: '"default" is the parent\'s value', fix: "name the brand (default is the parent's value: name the brand)" };
  return def(`Brands${suffix}`, () =>
    rec(name(), own, {
      kebabUnique: true,
      what: "brands (name → brand)",
      where: "brands",
      typeHint: (v) =>
        v === "island" ? 'brands: "island" is refract.config\'s key (or a themes entry\'s): here write brands: { <name>: { … } }' : "write brands: { <name>: { colors: { … } } }",
      deny: { default: DEFAULT },
      minProps: { n: 1, msg: { problem: "an empty brands map", fix: 'add a brand (brands: { blue: { colors: { brand: "#2563eb" } } }), or remove it', code: "shape.empty" }, inPartial: false },
    }),
  );
};

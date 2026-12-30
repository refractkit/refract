// `utilities` (A0002 decision 13, Q412-Q420): schema only; the build skips it until M2.5. Which breakpoint, container, mode or
// state a name refers to is the model's. Token paths are `string` in TS (a path typed by domain would cost more than it says).
import { arr, choice, def, lit, nil, obj, oneOf, opt, reads, rec, str } from "../schema/builder.js";
import type { AnyNode, DefNode, IssueText, Prop } from "../schema/builder.js";
import { cssProperty } from "./css.js";
import { META } from "./meta.js";
import { nearest } from "../schema/builder.js";
import { name } from "./names.js";
import { tokenPath } from "./values.js";

/** The catalogue's families. */
export const FAMILIES = ["spacing", "colors", "radii", "typography", "borders", "shadows", "filters", "opacity", "motion", "sizing", "layout", "interaction"] as const;
/** The families flagged `starter` (ADR 0002 decision 13, Q419): data on the family, published as the catalogue's `starter`; `utilities: true` prints them. */
const STARTER: Readonly<Partial<Record<(typeof FAMILIES)[number], true>>> = { spacing: true, colors: true };
export const STARTER_FAMILIES: readonly string[] = FAMILIES.filter((f) => STARTER[f]);
const ENV = ["reduced-motion", "forced-colors", "more-contrast", "print", "rtl", "ltr"] as const;
const ARIA_STATES = ["current", "selected", "expanded", "pressed"];

const camel = (v: string): string => v.replace(/-+([a-zA-Z0-9])/g, (_, c: string) => c.toUpperCase());
const envFix = (v: string): IssueText => ({ problem: `${JSON.stringify(v)} is an environment, not a state`, fix: `put it in env: [${JSON.stringify(v)}]` });

/** A state: a raw-theme name (camelCase), or a `data-`, `aria-` or `group-` form. */
const state = reads("state", str({
  what: "a state name",
  // A state (`hover`), a `data-` or `aria-` form (`data-open`, `data-state=open`), or `group-` before any of them (ADR 0007 decision 4).
  pattern: /^(?:group-)?(?:[a-z][A-Za-z0-9]*|(?:data|aria)-[A-Za-z0-9][A-Za-z0-9_-]*(?:=[^\s[\]=]+)?)$/,
  notIn: ["print", "rtl", "ltr", ...ARIA_STATES.map((s) => `aria-${s}`)],
  notInMsg: (v) =>
    v.startsWith("aria-")
      ? { problem: `${JSON.stringify(v)} is the state ${v.slice(5)}`, fix: `write ${JSON.stringify(v.slice(5))}` }
      : envFix(v),
  patternMsg: (v) =>
    v.startsWith("peer-")
      ? { problem: `${JSON.stringify(v)} is a peer variant`, fix: "peer is not carried into 0.2" }
      : /^(?:group-)?(?:data|aria)-\[/.test(v)
        ? { problem: `${JSON.stringify(v)} is Tailwind's arbitrary form`, fix: "write data-<name> or data-<name>=<value> (aria- likewise): data-open, data-state=open" }
        : (ENV as readonly string[]).includes(v)
      ? envFix(v)
      : /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/.test(v)
        ? { problem: `${JSON.stringify(v)} is a kebab state`, fix: `write ${JSON.stringify(camel(v))} (the class prints ${v}:)` }
        : { problem: `${JSON.stringify(v)} is not a state name`, fix: 'write a state in camelCase ("focusVisible"), or a data-, aria- or group- form' },
}));

const env = oneOf(ENV, { msg: (v) => ({ problem: `${typeof v === "string" ? JSON.stringify(v) : "value"} is not an environment`, fix: `write one of ${ENV.map((e) => JSON.stringify(e)).join(", ")}` }) });
const all = (what: string) => lit(true, { msg: () => ({ problem: `${what}: false is not a form`, fix: "write true (all), a list, or remove it" }) });
const container = reads("container-size", str({
  what: "a container size",
  pattern: /^[A-Za-z0-9][A-Za-z0-9_-]*\/[A-Za-z0-9][A-Za-z0-9_-]*$/,
  patternMsg: (v) => (v.startsWith("@") ? { problem: `${JSON.stringify(v)} has an @`, fix: `no @ here: write ${JSON.stringify(v.slice(1))}` } : { problem: `${JSON.stringify(v)} is not a container size`, fix: 'write "<container>/<size>" ("card/md")' }),
}));
const listHint = (v: unknown): string | undefined => (typeof v === "string" ? `write a list: [${JSON.stringify(v)}]` : undefined);
const list = (item: AnyNode) => arr(item, { typeHint: listHint });
const properties = cssProperty();
// a name inside the family's domain (`ink`, `fontSize: ["sm"]`) or a full path: which domain a family reads is the utilities hook's (M1.T3), so the reference pass resolves only a full path
const path = reads("family-token", tokenPath("a token path", false));

/** In a child theme a key may be `null`: it removes the parent's. */
const orNullProps = (props: Record<string, Prop>): Record<string, Prop> =>
  Object.fromEntries(Object.entries(props).map(([k, p]) => [k, opt(choice([[{ type: "null" }, nil()], [{ else: true }, p.node.partial?.() ?? p.node]]))]));

/** A mode in a family's `modes`: a value (`dark`), or `name=value` (`size=sm`), always allowed and needed when the bare value is also a breakpoint, a container size or another mode's value. */
const modeRef = (() => {
  const n = name();
  return reads("mode-value", str({
    ...n.opts,
    what: "a mode value or name=value",
    pattern: /^[A-Za-z0-9][A-Za-z0-9_-]*(?:=[A-Za-z0-9][A-Za-z0-9_-]*)?$/,
    patternMsg: (v) => {
      const eq = v.indexOf("=");
      const colon = /^([A-Za-z0-9][A-Za-z0-9_-]*):([A-Za-z0-9][A-Za-z0-9_-]*)$/.exec(v);
      if (colon) return { problem: `${JSON.stringify(v)} is not a mode value: name and value are joined by "="`, fix: `write ${JSON.stringify(`${colon[1]}=${colon[2]}`)}` };
      if (eq < 0) return n.opts.patternMsg!(v);
      const [mode, value] = [v.slice(0, eq), v.slice(eq + 1)];
      return /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(mode) && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value)
        ? { problem: `${JSON.stringify(v)} is not a mode value`, fix: 'write a value (dark) or name=value (size=sm)' }
        : { problem: `${JSON.stringify(v)} is not name=value`, fix: 'write one mode name, "=", one value (size=sm): letters, digits, - and _' };
    },
  }));
})();

const family = () =>
  def("UtilityFamily", () => {
    const tokens = choice([[{ type: "array" }, list(path)], [{ type: "object" }, rec(name(), list(path), { what: "tokens by group (slot or domain name → names)" })]], { expect: "a list of token paths or a map of slot or domain → names" });
    const include = choice(
      [
        [{ type: "array" }, list(path)],
        [{ type: "object" }, obj({ properties: opt(list(properties)), tokens: opt(tokens) }, { what: "an include", where: "include (keys: properties, tokens)" })],
      ],
      { expect: "a list of token paths, or { properties?, tokens? }" },
    );
    const props: Record<string, Prop> = {
        states: opt(list(state)),
        env: opt(list(env)),
        at: opt(choice([[{ type: "boolean" }, reads("every-breakpoint", all("at"))], [{ type: "array" }, list(reads("breakpoint", name()))]], { expect: "true or a list of breakpoint names", typeHint: listHint })),
        containers: opt(choice([[{ type: "boolean" }, all("containers")], [{ type: "array" }, list(container)]], { expect: 'true or a list of "<container>/<size>"', typeHint: listHint })),
        modes: opt(list(modeRef)),
        include: opt(include),
        exclude: opt(list(path)),
    };
    return obj(
      { ...props, ...META },
      {
        what: "a utility family",
        where: "a family (keys: states, env, at, containers, modes, include, exclude)",
        partialProps: orNullProps(props),
      },
    );
  });

const mixinPath = reads("mixin", str({
  what: "a mixin path",
  pattern: /^[A-Za-z0-9_-]+\.mixins(?:\.[A-Za-z0-9_-]+)+$/,
  patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a mixin path`, fix: 'write <domain>.mixins.<name> ("colors.mixins.solid")' }),
}));
const className = str({ what: "a class name", pattern: /^\S+$/, patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a class name`, fix: 'write one class, no spaces ("p-4")' }) });

/** `keep` and `mixins` only add, so a child theme's list joins its parent's. */
const adds = (item: AnyNode) => arr(item, { typeHint: listHint, union: true });
const keepList = adds(className);
const mixinList = adds(mixinPath);

const EMPTY_UTILITIES: IssueText = { problem: "an empty utilities block", fix: "write utilities: true (the starter set), the families you want, or remove it", code: "shape.empty" };

/** `utilities: true | { <family>?: true | null | Family, mixins?, keep? }`. A `tokens` map is keyed by a slot name (`fontSize`) or a domain name: which exist is the model's. */
export const utilities = (): AnyNode => {
  const full = def("Utilities", () => {
    const fam = choice([[{ type: "boolean" }, lit(true, { msg: () => ({ problem: "a family of false is not a form", fix: "write true, the family's settings, null to remove it, or remove the key" }) })], [{ type: "null" }, nil()], [{ type: "object" }, family()]], { expect: "true, null or a family's settings" });
    const props: Record<string, Prop> = { ...Object.fromEntries(FAMILIES.map((f) => [f, opt(fam)])), mixins: opt(mixinList), keep: opt(keepList) };
    return choice(
      [
        [{ type: "boolean" }, lit(true, { msg: () => ({ problem: "utilities: false is not a form", fix: "remove it, or write true" }) })],
        [
          { type: "object" },
          obj(
            { ...props, ...META },
            {
              what: "utilities",
              where: `utilities (families: ${FAMILIES.join(", ")}; mixins, keep)`,
              deny: { content: { problem: "content (globs) is the build config's", fix: "write it in refract.config: utilities.content" } },
              retired: { families: { problem: "0.1's families is include", fix: "write include inside the family (colors: { include: [...] })" } },
              minProps: { n: 1, msg: EMPTY_UTILITIES, inPartial: false },
              partialProps: { mixins: opt(choice([[{ type: "null" }, nil()], [{ else: true }, mixinList]])), keep: opt(choice([[{ type: "null" }, nil()], [{ else: true }, keepList]])) },
              unknownMsg: (k) => {
                const near = nearest(k, FAMILIES);
                return { problem: `${JSON.stringify(k)} is not a utility family`, fix: `${near ? `did you mean "${near}"? ` : ""}families: ${FAMILIES.join(", ")}` };
              },
            },
          ),
        ],
      ],
      { expect: "true or { <family>?, mixins?, keep? }" },
    );
  });
  // A child theme may remove the parent's utilities whole.
  let part: DefNode | undefined;
  return { ...full, partial: () => (part ??= def("UtilitiesOrNull", () => choice([[{ type: "null" }, nil()], [{ else: true }, full.partial()]]))) } as AnyNode;
};

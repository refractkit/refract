// The `layout` structure settings (A0002.13): `columns`, `stacks`, `grids` and `container`. A setting that holds a token is
// `ref()` here as everywhere: a bare name (`gap: "sm"`, 0.1's) is an error naming `ref()`. Each structure's `when` is a flat list
// `[{ if: { at }, …its settings }]` (`structureWhen`, built on the token condition: `at` only).
// Shape only: that a ref names a length token, `maxWidth` of a `fixed` container being a breakpoint name or px, and that an `at`
// names a breakpoint are M1.T2's; the set of keywords of a CSS string (`align`, `wrap`) is the build's.
import { bool, choice, def, num, obj, oneOf, opt, reads, rec, req, str } from "../schema/builder.js";
import type { DefNode, Prop } from "../schema/builder.js";
import { structureWhen } from "./conditions.js";
import { META } from "./meta.js";
import { name } from "./names.js";
import { stringLiteral, valueForms, VALUE_KEYS } from "./values.js";
import type { Source } from "./values.js";

const memo = <T>(make: (s: Source) => T): ((s: Source) => T) => {
  const m = new Map<Source, T>();
  return (s) => {
    let v = m.get(s);
    if (v === undefined) m.set(s, (v = make(s)));
    return v;
  };
};

/** A CSS length: a number and a unit (`0` has none), never a name that happens to start with a digit (`2xl`). */
const UNITS = "px|r?em|ch|ex|r?lh|vw|vh|vmin|vmax|[sld]?v[wh]|cq[whib]|cqmin|cqmax|cm|mm|in|pt|pc|%";
const LENGTH = `0|-?(?:\\d+\\.?\\d*|\\.\\d+)(?:${UNITS})`;
const FUNCTION = "(?:calc|min|max|clamp|var)\\(.*\\)";
const KEYWORDS: Record<string, string> = { Gap: "normal", Inset: "auto" };
const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const PATH_LIKE = /^[A-Za-z][A-Za-z0-9_-]*(?:\.[A-Za-z0-9][A-Za-z0-9_-]*)+$/;
const NUMERIC = /^-?(?:\d+\.?\d*|\.\d+)$/;

/** A length setting: a token (`ref()`), a number (px), a CSS length or function, or the setting's keyword; any other string is a bare name or not a length. */
const refOrLength = (s: Source, what: string): DefNode => {
  const forms = valueForms(s, "css");
  const domain = what === "Gap" ? "gutters" : "spacing";
  // A wholly braced string is left to stringLiteral (JSON: the alias; TS: the error naming ref()).
  const allowed = `${LENGTH}|${FUNCTION}|\\{[^{}]*\\}|${KEYWORDS[what]!}`;
  return def(`Setting${what}`, () =>
    choice(
      [
        [
          { type: "string" },
          stringLiteral(s, {
            not: new RegExp(`(?!(?:${allowed})$)[\\s\\S]*`),
            what: "a token (ref()) or a length",
            msg: (v) =>
              PATH_LIKE.test(v)
                ? { problem: `${JSON.stringify(v)} is a token path written as a string`, fix: `write ref(${JSON.stringify(v)})` }
                : NAME.test(v)
                  ? { problem: `${JSON.stringify(v)} is a bare name`, fix: `write a token as ref("layout.${domain}.${v}"), or a length ("1rem")` }
                  : NUMERIC.test(v)
                    ? { problem: `${JSON.stringify(v)} is a number written as a string`, fix: `write ${v} (px), or a length with its unit ("${v}rem")` }
                  : { problem: `${JSON.stringify(v)} is not a length`, fix: `write a token (ref("layout.${domain}.sm")), a length ("1rem"), calc(…) or ${KEYWORDS[what]!}` },
          }),
        ],
        [{ type: "number" }, num({ min: 0 })],
        [{ has: VALUE_KEYS }, forms.value],
      ],
      { expect: 'a token (ref("layout.gutters.sm")) or a length' },
    ),
  );
};

const keyword = <const V extends string>(what: string, values: readonly V[]) =>
  oneOf(values, { msg: (v) => ({ problem: `${what} ${typeof v === "string" ? JSON.stringify(v) : "value"} is not one of ${values.join(", ")}`, fix: `write ${values.map((x) => JSON.stringify(x)).join(" or ")}` }) });

/** A CSS string that reads no token: a wholly braced string is an error in both sources (F3). */
const text = (what: string) =>
  str({
    what: `${what} (a CSS string)`,
    pattern: /^(?!\{[^{}]*\}$)/,
    patternMsg: (v) => ({ problem: `${what} is a CSS string; it reads no token (${JSON.stringify(v)})`, fix: `write the CSS (${what.startsWith("template") ? '"repeat(3, 1fr)"' : '"center"'})` }),
  });

const columns = memo((s) => {
  const gap = refOrLength(s, "Gap");
  return def("Columns", () =>
    choice(
      [
        [{ type: "number" }, num({ int: true, min: 1, rangeMsg: (v) => ({ problem: `columns ${v} is not a whole number of 1 or more`, fix: "write the column count (12)" }) })],
        [
          { type: "object" },
          obj(
            {
              size: req(num({ int: true, min: 1, rangeMsg: (v) => ({ problem: `size ${v} is not a whole number of 1 or more`, fix: "write the column count (12)" }) }), "write the column count (size: 12)"),
              gap: opt(
                choice(
                  [
                    [{ has: ["x", "y"] }, def("ColumnsGapXY", () => obj({ x: opt(gap), y: opt(gap) }, { what: "a gap", where: "a gap (keys: x, y)" }))],
                    [{ else: true }, gap],
                  ],
                  { expect: "a token (ref()), a length, or { x?, y? }" },
                ),
              ),
              ...META,
            },
            { what: "columns", where: "columns (keys: size, gap)" },
          ),
        ],
      ],
      { expect: "a column count (12) or { size, gap? }" },
    ),
  );
});

const stack = memo((s) => {
  const settings: Record<string, Prop> = {
    direction: opt(keyword("direction", ["row", "column"])),
    gap: opt(refOrLength(s, "Gap")),
    align: opt(text("align")),
    justify: opt(text("justify")),
    wrap: opt(text("wrap")),
    inline: opt(bool()),
  };
  return def("Stack", () =>
    obj({ ...settings, when: opt(structureWhen(settings, "WhenEntryStack")), ...META }, { what: "a stack", where: "a stack (keys: direction, gap, align, justify, wrap, inline, when)" }),
  );
});

const grid = memo((s) => {
  const settings: Record<string, Prop> = {
    ...Object.fromEntries(["templateColumns", "templateRows", "autoRows", "autoColumns", "justifyItems", "alignItems", "justifyContent", "alignContent"].map((k) => [k, opt(text(k))])),
    gap: opt(refOrLength(s, "Gap")),
  };
  return def("Grid", () => obj({ ...settings, when: opt(structureWhen(settings, "WhenEntryGrid")), ...META }, { what: "a grid", where: `a grid (keys: ${Object.keys(settings).join(", ")}, when)` }));
});

const container = memo((s) => {
  const child = {
    base: opt(reads("every-breakpoint", keyword("base", ["fixed", "fluid"]))),
    inset: opt(refOrLength(s, "Inset")),
    maxWidth: opt(valueForms(s, "css").value),
    direction: opt(keyword("direction", ["row", "column"])),
    align: opt(text("align")),
    justify: opt(text("justify")),
  };
  // a `when` entry changes settings, never the kind
  const { base: _kind, ...entry } = child;
    return def("LayoutContainer", () =>
    obj(
      { ...child, base: req(reads("every-breakpoint", keyword("base", ["fixed", "fluid"])), 'write base: "fixed" (steps through the breakpoints) or "fluid"'), when: opt(structureWhen(entry, "WhenEntryContainer")), ...META },
      {
        rest: { key: name(), near: ["inset", "maxWidth", "direction", "align", "justify"], nearMsg: { problem: "a variant named like a container setting", fix: 'did you mean "<near>"? (a variant is an object of settings)' }, value: def("LayoutContainerVariant", () => obj({ ...child, ...META }, { what: "a container variant", typeHint: () => "a variant is an object of settings (base, inset, maxWidth, …); write a setting on the container itself", where: "a container variant (keys: base, inset, maxWidth, direction, align, justify)" })) },
        what: "the container",
        where: "container (keys: base, inset, maxWidth, direction, align, justify, when, and variants by name)",
        kebabUnique: true,
      },
    ),
  );
});

/** The four structure settings of `layout`, by key. */
export const structures = (s: Source): Record<"columns" | "stacks" | "grids" | "container", Prop> => ({
  columns: opt(columns(s)),
  stacks: opt(def("Stacks", () => rec(name(), stack(s), { what: "stacks", kebabUnique: true }))),
  grids: opt(def("Grids", () => rec(name(), grid(s), { what: "grids", kebabUnique: true }))),
  container: opt(container(s)),
});

// `globals` (A0002.13, A0004.9): the reset, the theme surface, the reduced-motion floor and the global elements. An element is a
// part's shape without `vars`, `sets`, `container` or `element`; its `when` takes every condition but `within` (an element has no
// part, Q405) and `axis` only when the element has `axes` (which need a `name`). Built per source (its declarations read values
// through `valueForms(source, "css")`), memoised per source.
// Shape only: that a selector parses and is no component's anchor class, that an element's `name` is free, that `use` paths exist
// and the printing are the build's / M1.T2's; a value map's rules and `$part` carriers are checked in component.ts (step 75b).
import { bool, choice, def, obj, oneOf, opt, rec, req, str } from "../schema/builder.js";
import type { DefNode, IssueText, Prop } from "../schema/builder.js";
import { applyList, declarations, elementAxes, globalPseudo, useList } from "./component.js";
import { groups, whenList, whenRules } from "./conditions.js";
import type { Props } from "./conditions.js";
import { META } from "./meta.js";
import { name } from "./names.js";
import { valueForms } from "./values.js";
import type { Source } from "./values.js";

const memo = <T>(make: (s: Source) => T): ((s: Source) => T) => {
  const m = new Map<Source, T>();
  return (s) => {
    let v = m.get(s);
    if (v === undefined) m.set(s, (v = make(s)));
    return v;
  };
};

const resetNode = choice(
  [
    [{ type: "boolean" }, bool()],
    [
      { type: "string" },
      oneOf(["reset", "normalize", "preflight"], {
        msg: (v) => ({
          problem: `reset ${typeof v === "string" ? JSON.stringify(v) : "value"} is not a reset`,
          fix: 'write "reset", "normalize" or "preflight" (true is the starter\'s "reset"), or false for none',
        }),
      }),
    ],
  ],
  { expect: 'a reset: true, "reset", "normalize", "preflight" or false' },
);

const motionNode = choice(
  [
    [{ type: "boolean" }, bool()],
    [{ type: "string" }, oneOf(["scoped"], { msg: (v) => ({ problem: `reducedMotion ${typeof v === "string" ? JSON.stringify(v) : "value"} is not a form`, fix: 'write true, "scoped" (inside the theme root only) or false' }) })],
  ],
  { expect: 'true, "scoped" or false' },
);

const NAME_FIRST: IssueText = { problem: "an element with axes is named", fix: 'add name (name: "link"); the axes are written as its attributes' };

type Content = Record<string, Prop>;
const content = memo((s): Content => ({ css: opt(declarations(s)), apply: opt(applyList), use: opt(useList) }));

/** An element: with `axes` (and its `name`) its `when` may read `axis`; without, it may not. */
const element = memo((s) => {
  const whenFor = (hasAxes: boolean) => whenList({ component: hasAxes, global: true }, content(s) as Props, "Element");
  const common = (hasAxes: boolean) => {
    const g = groups(hasAxes ? "ElementAxes" : "Element", content(s), whenFor(hasAxes));
    return { ...content(s), pseudo: opt(globalPseudo(s, hasAxes)), states: opt(g.states), at: opt(g.at), ...META };
  };
  const keys = (hasAxes: boolean) => ["name", ...(hasAxes ? ["axes"] : []), "css", "apply", "use", "when", "pseudo", "states", "at"].join(", ");
  const withAxes = def("GlobalElementAxes", () =>
    obj(
      { name: req(name(), NAME_FIRST.fix), axes: req(elementAxes(groups("ElementAxes", content(s), whenFor(true)))), ...common(true), when: opt(whenFor(true)) },
      { what: "a global element", where: `a global element (keys: ${keys(true)})`, refine: whenRules("element"), partialRefine: whenRules("element") },
    ),
  );
  const plain = def("GlobalElement", () =>
    obj(
      { name: opt(name()), ...common(false), when: opt(whenFor(false)) },
      { what: "a global element", where: `a global element (keys: ${keys(false)}; axes with a name)`, refine: whenRules("element"), partialRefine: whenRules("element") },
    ),
  );
  return def("GlobalElementOrAxes", () =>
    choice(
      [
        [{ has: ["axes"] }, withAxes],
        [{ else: true }, plain],
      ],
      { expect: "a global element: { css?, use?, when?, … } or one with name and axes" },
    ),
  );
});

const selector = str({
  pattern: /\S/,
  what: "a selector",
  patternMsg: () => ({ problem: "an empty selector", fix: 'write the selector ("a", "h1", ":root", "article p")' }),
});

export const globals = memo((s) =>
  def("Globals", () => {
    const css = valueForms(s, "css").value as DefNode;
    return obj(
      {
        reset: opt(resetNode),
        themeSurface: opt(
          obj({ color: req(css, 'write the text colour (color: ref("colors.text"))'), background: req(css, 'write the background (background: ref("colors.surface"))') }, {
            what: "a theme surface",
            where: "a theme surface (keys: color, background)",
          }),
        ),
        reducedMotion: opt(motionNode),
        elements: opt(rec(selector, element(s), { what: "global elements (selector → element)" })),
        ...META,
      },
      { what: "globals", where: "globals (keys: reset, themeSurface, reducedMotion, elements)" },
    );
  }),
);

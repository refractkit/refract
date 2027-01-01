// A key of a `css` object (A0002.4): a camelCase CSS property. Kebab-case, a leading capital and custom properties are errors with a fix.
import { arr, choice, def, obj, opt, reads, str } from "../schema/builder.js";
import type { AnyNode, Case, DefNode, IssueText, ObjNode, ObjOptions, Prop, StrNode } from "../schema/builder.js";
import { valueForms } from "./values.js";
import type { Source } from "./values.js";

/** Vendor prefixes and their camelCase form (as React writes them: `ms` stays lower-case). */
const VENDOR: Record<string, string> = { webkit: "Webkit", moz: "Moz", ms: "ms", o: "O" };
const KEBAB = /^-?[a-z][a-z0-9]*(-[a-z0-9]+)+$/;

const camel = (v: string): string => {
  const parts = v.split("-").filter((p) => p !== "");
  const lead = v.startsWith("-") ? VENDOR[parts[0]!] : undefined;
  const rest = lead === undefined ? parts : parts.slice(1);
  const first = lead ?? rest.shift()!;
  return first + rest.map((p) => p[0]!.toUpperCase() + p.slice(1)).join("");
};

const message = (v: string): IssueText => {
  if (v.startsWith("--"))
    return { problem: "a custom property is not a css key", fix: 'declare it under the part\'s vars (vars: { gap: "8px" }) and read it with local("gap")', code: "name.custom-property" };
  if (v.startsWith("-") && KEBAB.test(v) && VENDOR[v.split("-")[1]!] === undefined)
    return { problem: "CSS properties are camelCase", fix: "remove the vendor prefix or use a known one (Webkit, Moz, O, ms)", code: "name.kebab-property" };
  if (KEBAB.test(v)) return { problem: "CSS properties are camelCase", fix: `write ${JSON.stringify(camel(v))}`, code: "name.kebab-property", edit: { rename: camel(v) } };
  if (/^[A-Z][A-Za-z0-9]*$/.test(v))
    return { problem: "CSS properties start lower-case (vendor prefixes Webkit, Moz, O, ms excepted)", fix: `write ${JSON.stringify(v[0]!.toLowerCase() + v.slice(1))}`, code: "name.css-case" };
  return { problem: `${JSON.stringify(v)} is not a CSS property name`, fix: "write a camelCase property (minHeight)", code: "name.invalid" };
};

/** Lower-case first, or a vendor prefix `Webkit`, `Moz`, `O` followed by a capital. */
const propertyText = (o: { notIn?: readonly string[]; notInMsg?: (v: string) => IssueText; custom?: true } = {}): StrNode =>
  str({ pattern: o.custom ? /^([a-z][A-Za-z0-9]*|(Webkit|Moz|O)[A-Z][A-Za-z0-9]*|--[A-Za-z0-9_-]+)$/ : /^([a-z][A-Za-z0-9]*|(Webkit|Moz|O)[A-Z][A-Za-z0-9]*)$/, what: "a CSS property name", patternMsg: message, ...(o.notIn && { notIn: o.notIn, notInMsg: o.notInMsg }) });
/** A CSS property name the build checks against the ones it knows (`cssNameProblem`). */
export const cssProperty = (o?: Parameters<typeof propertyText>[0]): StrNode => reads("css-property", propertyText(o));
/** A name written like one that stands for a utility's properties (`p`, `bg`), which the family knows and CSS does not. */
export const utilityProperty = (): StrNode => propertyText();

// Two constant property sets from step 72 section 5 that the grammar needs before any subsystem is composed; the catalogue's rows must agree with them (a test says so).
/** Properties that also take a non-empty list of `css` values (P15), printed joined with `, `. */
export const CSS_LIST = ["boxShadow", "textShadow", "backgroundImage", "animation", "transition"] as const;
/** Function-valued properties: a number there is an error naming the function form. */
export const CSS_NO_NUMBER = { filter: "blur(4px)", backdropFilter: "blur(4px)", transform: "translateX(4px)" } as const;

const memo = <T>(make: (s: Source) => T): ((s: Source) => T) => {
  const m = new Map<Source, T>();
  return (s) => {
    let v = m.get(s);
    if (v === undefined) m.set(s, (v = make(s)));
    return v;
  };
};

const EMPTY_LIST: IssueText = { problem: "an empty list of values", fix: "write at least one value, or remove the property", code: "shape.empty" };

/** The value of a list property: one `css` value, or a non-empty list of them. */
const listValue = memo((s): DefNode =>
  def("CssListValue", () =>
    choice(
      [
        [{ type: "array" }, arr(valueForms(s, "css").value, { minItems: { n: 1, msg: EMPTY_LIST } })],
        [{ else: true }, valueForms(s, "css").value],
      ],
      { expect: "a css value or a list of them" },
    ),
  ),
);

/** The value of a function-valued property: any `css` value form but a number. */
const noNumberValue = memo((s) => {
  const make = (prop: string, example: string): DefNode =>
    def("CssNoNumberValue", () =>
      choice(valueForms(s, "css").cases.filter(([t]) => !("type" in t && t.type === "number")) as Case[], {
        expect: "a css value but a number",
        typeHint: (v) => (typeof v === "number" ? `${prop} takes a function, not a number: write ${prop}: ${JSON.stringify(example)}` : undefined),
      }),
    );
  return Object.fromEntries(Object.entries(CSS_NO_NUMBER).map(([k, ex]) => [k, make(k, ex)]));
});

/**
 * `css` declarations: camelCase property → value, with the list properties taking a list and the
 * function-valued ones taking no number. `o` adds object options (a keyframe's `minProps`).
 */
export const cssDeclarations = (s: Source, o: Omit<ObjOptions, "rest"> = {}): ObjNode<Record<string, unknown>> => {
  const props: Record<string, Prop> = {};
  for (const k of CSS_LIST) props[k] = opt(listValue(s));
  const plain = noNumberValue(s);
  for (const k of Object.keys(CSS_NO_NUMBER)) props[k] = opt(plain[k] as AnyNode);
  return reads("css", obj(props, { ...o, rest: { key: cssProperty(), value: valueForms(s, "css").value } }) as ObjNode<Record<string, unknown>>);
};

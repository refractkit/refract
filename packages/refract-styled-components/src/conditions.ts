// `styled/helpers`' `mode`, `state`, `alpha` and `mix` (ADR 0010 decision 3, "Helpers for app CSS"), the twins of SCSS's mixins and functions. What they mean (the setters of a mode, its queries, the nearest-setter
// selectors, a state's selectors, the colour text) is the shared printer's `app-css.ts`; here each value's rules are written out at build time, and a tag wraps its block in them.
import type { Core, PrintContext, ThemeModel } from "@refractkit/core/adapter";
import { alphaText, appModes, appStates, bindingSelector, mixText, nearestDefault, nearestValue, selectorItems, whereNotSet } from "@refractkit/css-print";
import type { AppMode, AppValue } from "@refractkit/css-print";
import { safeSelector } from "./stylis.js";

/** A rule as the block is wrapped in it: the queries, outermost first, then the selector. */
type Wrap = string[];
/** A value's rules under `&`, those at the top level of a global style, and `.selector`. */
type ModeData = [nested: Wrap[], global: Wrap[], selector: string];

const list = (selectors: readonly string[]): string => selectors.join(", ");
const one = (selectors: readonly string[]): string => (selectors.length === 1 ? selectors[0]! : `:where(${list(selectors)})`);
/** A state's guards (`:hover:not(:disabled, …)`) without weight, so each state counts as one pseudo-class and the later of two wins. A state that is only a `:not()` keeps it. */
function weightless(item: string): string {
  let out = "";
  for (let i = 0, depth = 0; i < item.length; i++) {
    if (depth === 0 && i > 0 && item.startsWith(":not(", i) && !item.startsWith(":not(:where(", i)) {
      let end = i + 5;
      for (let open = 1; open > 0; end++) open += item[end] === "(" ? 1 : item[end] === ")" ? -1 : 0;
      out += `:not(:where(${item.slice(i + 5, end - 1)}))`;
      i = end - 1;
      continue;
    }
    depth += item[i] === "(" || item[i] === "[" ? 1 : item[i] === ")" || item[i] === "]" ? -1 : 0;
    out += item[i];
  }
  return out;
}
/** Inside every query of the list negated. */
const unless = (queries: readonly string[]): string[] => queries.map((q) => `@media not all and ${q}`);

function modeData(mode: AppMode, value: AppValue, root: string): ModeData {
  const setters = (v: AppValue): string[] => [v.selector, ...v.sets].map(safeSelector);
  const own = setters(value);
  const others = mode.values.filter((v) => v !== value).flatMap(setters);
  const parts = mode.values.flatMap((v) => v.sets).map(safeSelector);
  const attribute = `[${mode.attribute}]`;
  const any = parts.length === 0 ? attribute : `:where(${list([attribute, ...parts])})`;
  // the query this value is bound to, those of the bound values after it (the later one wins), and all of them (they switch the default away)
  const queries = mode.values.flatMap((v) => v.media ?? []);
  const later = mode.values.slice(mode.values.indexOf(value) + 1).flatMap((v) => v.media ?? []);
  const isDefault = value.key === mode.default;
  const [d, o] = [one(own), others.length === 0 ? "" : one(others)];
  const nested: Wrap[] = [others.length === 0 ? ["&"] : isDefault && queries.length === 0 ? [nearestDefault(d, o)] : [list(nearestValue(d, o))]];
  const global: Wrap[] = [[list(isDefault && queries.length === 0 ? [...own, root] : own)]];
  const bound = (wrappers: string[]): void => {
    nested.push([...wrappers, whereNotSet(any)]);
    global.push([...wrappers, root]);
  };
  if (value.media !== undefined) bound([...unless(later), `@media ${value.media}`]);
  if (isDefault && queries.length > 0) bound(unless(queries));
  return [nested, global, value.selector];
}

const literal = (entries: readonly (readonly [string, string])[]): string => `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${v}`).join(",")}}`;

const runtime = (ts: boolean, note: (text: string) => string): string => {
  const t = (type: string): string => (ts ? type : "");
  return `${t("type Wraps = readonly (readonly string[])[];\ntype ModeData = readonly [nested: Wraps, global: Wraps, selector: string];\n")}const blocks = (wraps${t(": Wraps")}, what${t(": string")}) => ${t("<Props extends object>")}(strings${t(": TemplateStringsArray")}, ...values${t(": Interpolation<Props>[]")})${t(": RuleSet<Fixed<Props>>")} =>
  (block(strings, what, what), wraps.flatMap((w) => [\`\${w.join("{")}{\`, ...strings.flatMap((text, i) => [text, values[i]]), \`\\n;\${"}".repeat(w.length)}\`]));
const modeTag = ([nested, global, selector]${t(": ModeData")}, what${t(": string")}) => Object.assign(blocks(nested, what), { global: blocks(global, \`\${what}.global\`), selector });
const off = /*#__PURE__*/ modeTag([[], [], ""], "mode");
${note("// what the theme has not answers as a tag, to say so where it is used\n")}const missing = (say${t(": () => void")}) =>
  Object.defineProperties(() => (say(), []), { global: { get: () => (say(), off.global) }, selector: { get: () => (say(), "") } });
const named = ${t("<T extends object>")}(of${t(": T")}, other${t(": (key: string) => unknown")})${t(": T")} =>
  new Proxy(of, { get: (all, key) => (typeof key !== "string" || key in all || key === "toJSON" || key === "then" ? Reflect.get(all, key) : other(key)) });
const modes = (data${t(": Readonly<Record<string, Readonly<Record<string, ModeData>>>>")}) =>
  named(
    Object.fromEntries(Object.entries(data).map(([m, values]) => [m, named(Object.fromEntries(Object.entries(values).map(([v, d]) => [v, modeTag(d, \`mode.\${m}.\${v}\`)])), (v) => missing(() => unknown(\`mode.\${m}\`, "value", v, values, \`"\${m}" has\`)))])),
    (m) => new Proxy(missing(() => unknown("mode", "mode", m, data)), { get: (of, key) => (typeof key === "string" && key !== "then" ? of : undefined) }),
  );
const states = (data${t(": Readonly<Record<string, readonly [Wraps, string]>>")}) =>
  named(Object.fromEntries(Object.entries(data).map(([s, [wraps, selector]]) => [s, Object.assign(blocks(wraps, \`state.\${s}\`), { selector })])), (s) => missing(() => unknown("state", "state", s, data)));
`;
};

// in development a wrong colour or amount throws, in SCSS's words; a bundler drops it for production
const colourRuntime = (ts: boolean, note: (text: string) => string): string => {
  const t = (type: string): string => (ts ? type : "");
  return `let amounts${t(": (fn: \"alpha\" | \"mix\", colours: readonly unknown[], amount: unknown) => void")} = () => {};
${note("// development only: a bundler drops the block for production\n")}try {
  if (process.env.NODE_ENV !== "production") {
    amounts = (fn, colours, amount) => {
      for (const c of colours) if (typeof c === "string" && /^[\\d.]+%$/.test(c)) throw new Error(\`\${fn}(): the colour is \${c}; write the colours first: mix(a, b, "30%")\`);
      for (const c of colours) if (typeof c !== "string") throw new Error(\`\${fn}(): the colour is \${c === null || c === undefined ? c : typeof c}; a wrong key of vars gives undefined, a group is an object (its own value is under \\\`base\\\`)\`);
${note("      // a percentage is Sass's number with a unit; any other text its quoted string\n")}      const percent = typeof amount === "string" && /^[+-]?(\\d*\\.)?\\d+%$/.test(amount);
      const later = typeof amount === "string" && amount.includes("(");
      const ok = later || (fn === "alpha" ? percent || Number.isFinite(amount) : percent && parseFloat(amount${t(" as string")}) >= 0 && parseFloat(amount${t(" as string")}) <= 100);
      const said = typeof amount === "string" && !percent ? JSON.stringify(amount) : String(amount);
      if (!ok) throw new Error(fn === "alpha" ? \`alpha(): the alpha \${said} is no number or percentage; write 0.2 or 20%.\` : \`mix(): \${said} is no percentage from 0% to 100%; write 30%.\`);
    };
  }
} catch {}
`;
};

const ALPHA_DOC = "/** The colour with its alpha replaced by `a` (a number or a percentage), as relative colour: Chrome 131, Safari 18, Firefox 133. */\n";
const MIX_DOC = "/** `pct` of `a` mixed into `b`, as `color-mix()` in oklch: Chrome 111, Safari 16.2, Firefox 113. */\n";
const MODE_DOC = "/** `mode.<mode>.<value>` applies its block where the value is in force: the nearest element that sets the mode wins. `.global` is for the top level of a global style, `.selector` sets the value. */\n";
const STATE_DOC = "/** `state.<state>` applies its block in the state, as the theme's parts have it, at a real pseudo-class's specificity. `.selector` is the selector alone. */\n";

/** The types the tags of this module share with `QueryTag`, the runtime, and the declarations and values of `mode`, `state`, `alpha` and `mix`. */
export function conditionsModule(model: ThemeModel, core: Core, ctx: PrintContext, ts: boolean): { interfaces: string; module: string; dts: string } {
  const { prefix } = ctx;
  const min = ctx.minify === true;
  const note = (text: string): string => (min ? "" : text);

  const modes = appModes(model, core, prefix).map((m) => {
    const root = bindingSelector(core, prefix, m.name)!; // this adapter prints the page's sheet only
    return { key: core.camel(m.name), values: m.values.map((v) => [core.camel(v.key), JSON.stringify(modeData(m, v, root))] as const) };
  });
  const states = appStates(model, core, prefix).map(({ name, halves }) => {
    // the theme's selector without its `:where()`, so it has a pseudo-class's specificity: a list of alternatives keeps it as `:is()`
    const parts = halves.map(({ selector, media }) => {
      const inner = safeSelector(selector.slice(":where(".length, -1));
      const items = selectorItems(inner).map(weightless);
      return { own: items.length > 1 ? `:is(${list(items)})` : items[0]!, media };
    });
    const own = parts.map((p) => p.own);
    const wraps: Wrap[] = parts.map((p) => [...(p.media === null ? [] : [`@media ${p.media}`]), `&${p.own}`]);
    return [core.camel(name), JSON.stringify([wraps, own.length === 1 ? own[0] : `:is(${list(own)})`])] as const;
  });

  const shape = (fields: readonly string[]): string => (fields.length === 0 ? "{}" : `{ ${fields.join("; ")} }`);
  const modeType = shape(modes.map((m) => `readonly ${JSON.stringify(m.key)}: ${shape(m.values.map(([v]) => `readonly ${JSON.stringify(v)}: ModeTag`))}`));
  const stateType = shape(states.map(([s]) => `readonly ${JSON.stringify(s)}: StateTag`));
  const amount = "number | `${number}%` | `${string}(${string})`";
  const share = "`${number}%` | `${string}(${string})`";
  const alphaType = `(colour: string, a: ${amount}) => string`;
  const mixType = `(a: string, b: string, pct?: ${share}) => string`;

  const typed = (name: string, doc: string, type: string, value: string): string => `\n${note(doc)}export const ${name}${ts ? `: ${type}` : ""} = ${value};\n`;
  const t = (type: string): string => (ts ? type : "");
  const alphaBody = `(colour${t(": string")}, a${t(`: ${amount}`)}) => (amounts("alpha", [colour], a), \`${alphaText("${colour}", "${a}")}\`)`;
  const mixBody = `(a${t(": string")}, b${t(": string")}, pct${t(`: ${share}`)} = "50%") => (amounts("mix", [a, b], pct), \`${mixText("${a}", "${pct}", "${b}")}\`)`;

  const module = [
    runtime(ts, note),
    colourRuntime(ts, note),
    typed("mode", MODE_DOC, modeType, `/*#__PURE__*/ modes(${literal(modes.map((m) => [m.key, literal(m.values)]))})${t(` as unknown as ${modeType}`)}`),
    typed("state", STATE_DOC, stateType, `/*#__PURE__*/ states(${literal(states)})${t(` as unknown as ${stateType}`)}`),
    typed("alpha", ALPHA_DOC, alphaType, alphaBody),
    typed("mix", MIX_DOC, mixType, mixBody),
  ].join("");
  const interfaces = `export interface ModeTag extends BlockTag {\n${note("  /** The form for the top level of a `createGlobalStyle` block. */\n")}  readonly global: BlockTag;\n${note("  /** The selector that sets the value; it doesn't ask which value is in force. */\n")}  readonly selector: string;\n}\nexport interface StateTag extends BlockTag {\n${note("  /** The selector alone, without hover's media query. */\n")}  readonly selector: string;\n}\n`;
  const declare = (name: string, doc: string, type: string): string => `\n${note(doc)}export declare const ${name}: ${type};\n`;
  const dts = [declare("mode", MODE_DOC, modeType), declare("state", STATE_DOC, stateType), declare("alpha", ALPHA_DOC, alphaType), declare("mix", MIX_DOC, mixType)].join("");
  return { interfaces, module, dts };
}

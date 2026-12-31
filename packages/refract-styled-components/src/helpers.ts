// `styled/helpers`: the theme's own queries for an app's styled component (ADR 0010 decision 3, "Helpers for app CSS"), the twin of SCSS's `media-up()` and `container-up()`; modes, states and colours are in `conditions.ts`. A tag gives a
// flat list of strings and the caller's interpolations, which styled-components reads as `css`'s result, so the module imports nothing of it (only its types) and an app that reads `media.widths` ships none.
// Every width is the shared printer's text for a breakpoint or a size, and every query form is its `windowText`.
import { containerAnchorName } from "@refractkit/core/adapter";
import type { Condition, Core, PrintContext, Rule, ThemeModel } from "@refractkit/core/adapter";
import { containerDeclaration, printPartRule, windowText } from "@refractkit/css-print";
import { conditionsModule } from "./conditions.js";
import { PROCESS } from "./version.js";

const HEAD = `// The theme's queries, modes and states for your own styled components: \`\${media.up("md")\`…\`}\`. No directive, and no import of styled-components.\n`;
const FIXED_DOC = "/** Keeps the block around from choosing the props, as `css` does: without it they are `any` inside the block. */\n";
const BLOCK_DOC = "/** Wraps its block in the helper's query or selectors. */\n";
const TAG_DOC = "/** `.query` is the condition alone, for `matchMedia` or a query of your own. */\n";
const MEDIA_DOC = "/** The theme's breakpoints, with the edges of its own rules: `up` from the breakpoint, `down` below it, `only` up to the next one, `between` from the first up to the second. `widths` are in px. */\n";
const CONTAINER_DOC = "/** The theme's containers: `up` and `down` query one by its sizes, `establish` is the declaration that makes an element one, `anchor` the class that does. */\n";

const runtime = (ts: boolean, note: (text: string) => string): string => {
  const t = (type: string): string => (ts ? type : "");
  return `${t(`${PROCESS}type Size = readonly [at: string, up: string, down: string];\ntype Container = readonly [anchor: string, establish: string, sizes: Readonly<Record<string, Size>>];\ntype Query = (...names: string[]) => QueryTag;\n`)}${note("// `at` is \"\" where the query holds everywhere and null where there is nothing to print; the last piece keeps a declaration with no `;`, or a `//` comment, from taking what comes after the helper\n")}const tag = (at${t(": string | false | null")}, query${t(": string")})${t(": QueryTag")} =>
  Object.assign(${t("<Props extends object>")}(strings${t(": TemplateStringsArray")}, ...values${t(": Interpolation<Props>[]")})${t(": RuleSet<Fixed<Props>>")} => (block(strings, query), at === null ? [] : [at && \`\${at} \${query}{\`, ...strings.flatMap((text, i) => [text, values[i]]), at ? "\\n;}" : "\\n;"]), { query });
const none = /*#__PURE__*/ tag(null, "not all");
${note("// the widths from `lo` to `hi`, where an edge under 1 or at infinity is none; nothing for a name the theme has not (its width is no number) and for edges in the wrong order\n")}const win = (lo${t(": number")}, hi${t(": number")})${t(": QueryTag")} =>
  lo < hi ? tag((lo > 0 || hi < 1 / 0) && "@media", hi < 1 / 0 ? (lo > 0 ? span(lo, hi) : below(hi)) : above(lo)) : none;
${note("// development only: a bundler drops the block for production\n")}let unknown${t(": (fn: string, what: string, name: string, known: object, has?: string) => void")} = () => {};
let block${t(": (strings: unknown, helper: string, example?: string) => void")} = () => {};
try {
  if (process.env.NODE_ENV !== "production") {
    unknown = (fn, what, name, known, has = "this theme has") => {
      if (!Object.keys(known).includes(name)) throw new Error(\`\${fn}: unknown \${what} "\${name}": \${has} \${Object.keys(known).map((k) => \`"\${k}"\`).join(", ") || "none here"}\`);
    };
    block = (strings, helper, example = 'media.up("md")') => {
      if (!Array.isArray(strings)) throw new Error(\`the helper for \${helper} takes its block in backticks: \\\${\${example}\\\`color: red;\\\`}\`);
    };
  }
} catch {}
`;
};

/** The media query forms, from the printer's own writer: `lo` and `hi` are widths in px, written in the theme's query unit (`unit` over `${lo}`). */
const forms = (ts: boolean, unit: (name: string) => string): string => {
  const form = (name: string, lo: boolean, hi: boolean): string => {
    const args = [...(lo ? ["lo"] : []), ...(hi ? ["hi"] : [])];
    return `const ${name} = (${args.map((a) => `${a}${ts ? ": number" : ""}`).join(", ")})${ts ? ": string" : ""} => \`${windowText(lo ? 1 : undefined, hi ? 2 : undefined, (n) => unit(n === 1 ? "lo" : "hi"))!}\`;\n`;
  };
  return form("above", true, false) + form("below", false, true) + form("span", true, true);
};

// in development each call first says what is wrong; a bundler drops it all for production, so the object costs nothing more
const mediaChecks = (ts: boolean, note: (text: string) => string, unit: (name: string) => string): string => {
  const t = (type: string): string => (ts ? type : "");
  return `${note("// development only: a bundler drops the block for production\n")}try {
  if (process.env.NODE_ENV !== "production") {
    const methods = media${t(" as unknown as Record<string, Query>")};
    const width = (name${t(": string")}) => \`${unit(`BP[name]${t("!")}`)}\`;
    for (const edge of ["up", "down", "only", "between"]) {
      const real = methods[edge]${t("!")};
      methods[edge] = (...names) => {
        for (let i = 0; i < (edge === "between" ? 2 : 1); i++) unknown(\`media.\${edge}()\`, "breakpoint", String(names[i]), BP);
        const [a = "", b = ""] = names;
        if (edge === "between" && BP[a]${t("!")} >= BP[b]${t("!")}) throw new Error(\`media.between(): "\${a}" (\${width(a)}) is not below "\${b}" (\${width(b)}); write the lower breakpoint first\`);
        return real(...names);
      };
    }
  }
} catch {}
`;
};

const containerRuntime = (ts: boolean, note: (text: string) => string): string => {
  const t = (type: string): string => (ts ? type : "");
  return `const box = (key${t(": string")}, [anchor, establish, sizes]${t(": Container")}) => {
  const size = (edge${t(": string")}, name${t(": string")}) => {
    unknown(\`container.\${key}.\${edge}()\`, "size", name, sizes, \`"\${key}" has\`);
    return Object.prototype.hasOwnProperty.call(sizes, name) ? sizes[name] : undefined;
  };
  return {
    up: (name${t(": string")}) => {
      const found = size("up", name);
      return found ? tag(found[0], found[1]) : none;
    },
    down: (name${t(": string")}) => {
      const found = size("down", name);
      return found ? tag("@container", found[2]) : none;
    },
    establish,
    anchor,
  };
};
${note("// a container the theme has not answers as one, to say so where it is used\n")}const stub = (key${t(": string")}, all${t(": object")}) => {
  const say = (what${t(": string")}) => unknown(\`container.\${key}.\${what}\`, "container", key, all);
  return {
    up: () => (say("up()"), none),
    down: () => (say("down()"), none),
    get establish() { say("establish"); return ""; },
    get anchor() { say("anchor"); return ""; },
  };
};
const containers = (data${t(": Readonly<Record<string, Container>>")}) =>
  new Proxy(Object.fromEntries(Object.entries(data).map(([k, c]) => [k, box(k, c)])), {
    get: (all, key) => (typeof key !== "string" || key in all ? Reflect.get(all, key) : stub(key, all)),
  });
`;
};

const literal = (entries: readonly (readonly [string, string | number])[]): string => `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${v}`).join(",")}}`;

export function helpersModule(model: ThemeModel, core: Core, ctx: PrintContext, ts: boolean): { module: string; dts: string } {
  const { prefix } = ctx;
  const { context } = model;
  const min = ctx.minify === true;
  const note = (text: string): string => (min ? "" : text);
  const json = (x: unknown): string => JSON.stringify(x);
  const unit = (name: string): string => (context.queryUnit === "px" ? `\${${name}}px` : `\${${name} / 16}${context.queryUnit}`);
  /** A width as the queries write it, checked against what the printer writes below that breakpoint or size. */
  const checkWidth = (condition: Condition, text: string): void => {
    const rule = { owner: { kind: "part", path: "components.x" }, part: "root", condition, declarations: [], source: "styled" } as unknown as Rule;
    const query = printPartRule(rule, context, prefix)?.[0]?.wrappers[0];
    if (query === undefined || !query.endsWith(`< ${text})`)) throw new Error(`styled/helpers: the printer writes ${json(query)} below ${text}`);
  };

  const breakpoints = [...context.breakpoints].sort((a, b) => a.px - b.px);
  for (const b of breakpoints) checkWidth({ at: { max: b.name } } as Condition, context.queryUnit === "px" ? `${b.px}px` : `${b.px / 16}${context.queryUnit}`);
  const { containers, containerOrder } = context;
  const ordered = containerOrder === undefined ? containers : containerOrder.flatMap((n) => containers.filter((c) => c.name === n));
  const boxes = ordered.map((c) => {
    const declaration = containerDeclaration(c, prefix);
    const name = declaration.split(" ")[1]!;
    const sizes = Object.entries(c.sizes)
      .map(([s, l]) => [s, l.value as number] as const)
      .sort((a, b) => a[1] - b[1])
      .map(([s, w]) => {
        checkWidth({ container: { [c.name]: { max: s } } } as Condition, `${w}px`);
        // a size of 0 holds everywhere, so no wrapper; `query` still says it
        const up = `${name} ${windowText(w || 1, undefined, () => `${w}px`)!}`;
        return [s, json([w > 0 ? "@container" : "", up, `${name} ${windowText(undefined, w, () => `${w}px`)!}`])] as const;
      });
    return { key: core.camel(c.name), anchor: containerAnchorName(c.name, { prefix }), establish: `${declaration};`, sizes };
  });

  const union = (names: readonly string[]): string => names.map(json).join(" | ") || "never";
  const shape = (fields: readonly string[]): string => `{ ${fields.join("; ")} }`;
  const conditions = conditionsModule(model, core, ctx, ts);
  const bp = union(breakpoints.map((b) => b.name));
  const interfaces = `import type { Interpolation, RuleSet } from "styled-components";\n\n${note(FIXED_DOC)}type Fixed<Props> = [Props][Props extends unknown ? 0 : never];\n${note(BLOCK_DOC)}export interface BlockTag {\n  <Props extends object = object>(strings: TemplateStringsArray, ...values: Interpolation<Props>[]): RuleSet<Fixed<Props>>;\n}\n${note(TAG_DOC)}export interface QueryTag extends BlockTag {\n  readonly query: string;\n}\n${conditions.interfaces}`;
  const mediaType = shape([
    ...["up", "down", "only"].map((edge) => `readonly ${edge}: (name: ${bp}) => QueryTag`),
    `readonly between: (from: ${bp}, to: ${bp}) => QueryTag`,
    `readonly widths: ${breakpoints.length === 0 ? "{}" : shape(breakpoints.map((b) => `readonly ${json(b.name)}: number`))}`,
  ]);
  const containerType =
    boxes.length === 0
      ? "{}"
      : shape(boxes.map((b) => {
          const sizes = union(b.sizes.map(([s]) => s));
          return `readonly ${json(b.key)}: ${shape([`readonly up: (size: ${sizes}) => QueryTag`, `readonly down: (size: ${sizes}) => QueryTag`, "readonly establish: string", "readonly anchor: string"])}`;
        }));

  // the types say which names there are; the runtime takes any string, so its value is read as that type
  const typed = (name: string, doc: string, type: string, value: string): string => `\n${note(doc)}export const ${name}${ts ? `: ${type}` : ""} = ${value};\n`;
  const methods = `{
  up: (name${ts ? ": string" : ""}) => win(BP[name]${ts ? "!" : ""}, 1 / 0),
  down: (name${ts ? ": string" : ""}) => win(-1, BP[name]${ts ? "!" : ""}),
  only: (name${ts ? ": string" : ""}) => win(BP[name]${ts ? "!" : ""}, Math.min(...Object.values(BP).filter((v) => v > BP[name]${ts ? "!" : ""}))),
  between: (from${ts ? ": string" : ""}, to${ts ? ": string" : ""}) => win(BP[from]${ts ? "!" : ""}, BP[to]${ts ? "!" : ""}),
  widths: BP,
}`;
  const module = [
    note(HEAD),
    ts ? interfaces : "",
    forms(ts, unit),
    `const BP${ts ? ": Readonly<Record<string, number>>" : ""} = ${literal(breakpoints.map((b) => [b.name, b.px]))};\n`,
    runtime(ts, note),
    containerRuntime(ts, note),
    typed("media", MEDIA_DOC, mediaType, `${methods}${ts ? ` as ${mediaType}` : ""}`),
    mediaChecks(ts, note, unit),
    typed("container", CONTAINER_DOC, containerType, `/*#__PURE__*/ containers(${literal(boxes.map((b) => [b.key, `[${json(b.anchor)},${json(b.establish)},${literal(b.sizes)}]`]))}${ts ? " as const" : ""})${ts ? ` as unknown as ${containerType}` : ""}`),
    conditions.module,
  ].join("");
  const dts = `${interfaces}\n${note(MEDIA_DOC)}export declare const media: ${mediaType};\n\n${note(CONTAINER_DOC)}export declare const container: ${containerType};\n${conditions.dts}`;
  return { module, dts };
}

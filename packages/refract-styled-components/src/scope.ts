// `styled/scope`: `<Scope value>`, a brand or modes for a subtree (ADR 0010 decision 8): an element with what `scope(value)` gives. No directive, no styles and no import of styled-components, so a server
// component renders it and it loads no island.
import type { PrintContext } from "@refractkit/core/adapter";

const HEAD = "// `<Scope value={…}>`: what `scope()` takes, for the subtree. No directive, so a server component renders it.\n";
const AS_DOC = "/** A component that renders a `div`, or the element or component given as `as`, and takes its props. */\n";
const SCOPE_DOC = "/** An element with the attributes and class `scope(value)` gives: a brand, modes or both. An island's styles are not in it: render the island's own component too. */\n";

const TYPES = `export type AsComponent<Own> = {
  <As extends ElementType = "div">(props: Own & { as?: As | undefined } & Omit<ComponentPropsWithRef<As>, keyof Own | "as">): ReactElement | null;
  displayName?: string | undefined;
};
export type ScopeProps = { value: ScopeInput };
`;

export function scopeModule(ctx: PrintContext, ts: boolean): { module: string; dts: string } {
  const min = ctx.minify === true;
  const note = (text: string): string => (min ? "" : text);
  const t = (type: string): string => (ts ? type : "");
  // from this instance's `styled/` to the package's own folder
  const up = "../".repeat(1 + (ctx.subpath ?? "").split("/").filter((s) => s !== "").length);
  const imports = `import type { ComponentPropsWithRef, ElementType, ReactElement } from "react";\nimport type { ScopeInput } from "${up}index.js";\n`;
  const types = `${note(AS_DOC)}${TYPES}`;
  const module = `${note(HEAD)}import { createElement, forwardRef } from "react";
import { scope } from "${up}index.js";
${t(`${imports}\n${types}`)}
const scoped = ({ as = "div", value, className, ...props }${t(": Record<string, unknown>")}, ref${t(": unknown")}) => {
  const { className: own, ...attributes } = scope(value${t(" as ScopeInput")})${t(" as Readonly<Record<string, string>>")};
  return createElement(as${t(" as string")}, { ...props, ...attributes, className: own && className ? \`\${own} \${className}\` : own || className, ref }${t(" as object")});
};

${note(SCOPE_DOC)}export const Scope = /*#__PURE__*/ Object.assign(/*#__PURE__*/ forwardRef(scoped), { displayName: "Scope" })${t(" as unknown as AsComponent<ScopeProps>")};
`;
  return { module, dts: `${imports}\n${types}\n${note(SCOPE_DOC)}export declare const Scope: AsComponent<ScopeProps>;\n` };
}

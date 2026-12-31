// `styled/scopes/<name>`: an island's styles as a component a page renders once (ADR 0010 decision 8), a module each, so a page loads only the islands it imports. The CSS is `scopes/<name>.css`'s, from the shared
// printer (`global.ts`). Its font faces are not here: they are in `styled/fonts.css` with the theme's.
import type { Core, PrintContext } from "@refractkit/core/adapter";
import type { Island } from "./global.js";

/** CSS as the text of a template literal. */
const literal = (css: string): string => css.replace(/[\\`]|\$\{/g, "\\$&");

export function islandModules(core: Core, ctx: PrintContext, ts: boolean, islands: readonly Island[]): { name: string; module: string; dts: string }[] {
  const min = ctx.minify === true;
  const note = (text: string): string => (min ? "" : text);
  return islands.map(({ name, css }) => {
    const file = core.kebab(name);
    const camel = core.camel(name);
    // after `GlobalStyle`, the same kind of thing for one island (a theme's name starts with a letter, so this is an identifier)
    const component = `${camel.charAt(0).toUpperCase() + camel.slice(1)}GlobalStyle`;
    const doc = note(`/** The styles of the \`${file}\` island, a component with no props: render it once on a page that has \`<Scope value="${name}">\` or its attribute. */\n`);
    return {
      name: `scopes/${file}`,
      module: `"use client";\nimport { globalStyle } from "../_part.js";\n\n${doc}export const ${component} = /*#__PURE__*/ globalStyle(\`${literal(css)}\`, "${component}");\n`,
      dts: `import type { ReactElement } from "react";\n\n${doc}export declare const ${component}: () => ReactElement | null;\n`,
    };
  });
}

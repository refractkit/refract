// `<style>` siblings: styled-components writes one before a styled component of a server file (seen in Next, still there after hydration), so a rule that counts children counts every sibling but those, in the parts, the global style, the fragments and `state`.
import { describe, expect, it } from "vitest";
import { safeSelector } from "../src/stylis.js";
import { componentsText, errors, run } from "./built.js";
import { appOf } from "./render.js";

const COUNTED = "of :where(:not(style))";
const THEME = {
  format: 2,
  colors: { ink: "#111111" },
  layout: { spacing: { sm: 8 } },
  components: {
    list: {
      parts: {
        root: { css: { display: "flex" } },
        item: { when: (["first", "last", "only", "odd", "even"] as const).map((state, i) => ({ if: { state }, css: { [["color", "background", "borderColor", "outlineColor", "fill"][i]!]: { ref: "colors.ink" } } })) },
      },
    },
  },
};

describe("a selector that counts children", () => {
  it("counts every sibling but a style element, at the weight it had", () => {
    expect(safeSelector(":first-child")).toBe(`:nth-child(1 ${COUNTED})`);
    expect(safeSelector(".a:where(:last-child, :hover)")).toBe(`.a:where(:nth-last-child(1 ${COUNTED}), :hover)`);
    expect(safeSelector(":only-child")).toBe(`:nth-child(1 ${COUNTED}):where(:nth-last-child(1 ${COUNTED}))`);
    expect(safeSelector(":First-Child")).toBe(`:nth-child(1 ${COUNTED})`);
    expect(safeSelector(":nth-child(odd) > :nth-last-child(2n + 1)")).toBe(`:nth-child(odd ${COUNTED}) > :nth-last-child(2n + 1 ${COUNTED})`);
  });
  it("leaves a string, an escape, a class and a selector that names its siblings", () => {
    for (const s of ['[title=":first-child"]', ".a\\:first-child", ".first-child", ":first-child-x", ":nth-child(2 of .a)", ":nth-child(2n+1 OF .a)", ":nth-child(2\tof .a)", ":first-of-type"]) expect(safeSelector(s)).toBe(s);
    expect(safeSelector(safeSelector(":only-child"))).toBe(safeSelector(":only-child"));
  });
  it("is in every module, and stylis keeps it", async () => {
    const instance = { use: "styled-components", js: true };
    const r = await run([instance], THEME);
    expect(errors(r)).toEqual([]);
    const files = r.outputs["styled"] ?? r.outputs["styled-components"];
    const bare = /:(?:first|last|only)-child|:nth-(?:last-)?child\((?!1 of)[^() ]*\)/;
    for (const [path, text] of Object.entries(files)) expect(bare.exec(text as string), path).toBeNull();
    expect(componentsText(files).match(/:nth-child\(1 of :where\(:not\(style\)\)\)/g)?.length).toBeGreaterThanOrEqual(2);
    const app = appOf(r, [instance]);
    try {
      const out = app.node("page.mjs", `import { createElement as h } from "react"; import { renderToString } from "react-dom/server"; import { ServerStyleSheet, styled } from "styled-components"; import { ListItem, state } from "theme-out/styled";
const Own = styled.i\`\${state.first\`top: 1px;\`}\`; const sheet = new ServerStyleSheet(); renderToString(sheet.collectStyles(h("p", null, h(ListItem), h(Own)))); process.stdout.write(sheet.getStyleTags());`);
      expect(out.stderr).toBe("");
      const css = out.stdout.replace(/\s+/g, " ");
      for (const n of ["1", "odd", "even"]) expect(css).toContain(`:nth-child(${n} of :where(:not(style)))`);
      expect(css).toMatch(/:nth-child\(1 of :where\(:not\(style\)\)\)\s*\{\s*top:\s*1px/);
    } finally {
      app.remove();
    }
  });
});

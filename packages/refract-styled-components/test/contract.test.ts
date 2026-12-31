// The manifest's `outputs.<instance>.contract`: the components an app imports, each with its element and the props the theme gives it, in the types' order. Every name in it is one the module has, and every
// value type-checks on that component while one that is not listed doesn't.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { css } from "@refractkit/css";
import { validateSchema } from "@theme-registry/theme-fixtures";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE } from "./render.js";
import { typecheck } from "./tsc.js";

/** An axis of every kind: a list, an object with a default, on and off, the long form, a responsive one, numbers, one on another part and on two, a camelCase name. And a library's component, an instance part. */
const THEME: R = {
  format: 2,
  breakpoints: { md: "768px" },
  components: {
    card: {
      axes: {
        kind: ["solid", "soft"],
        size: { $default: "sm", $responsive: ["md"], sm: { css: { height: 1 } }, lg: { css: { height: 2 } } },
        raised: [true],
        edgeTone: { values: ["warm", "coolGrey"], default: "coolGrey" },
        level: { $default: "1", "1": { css: { order: 1 } }, "2": { css: { order: 2 } } },
        tail: { $part: "footer", short: { css: { order: 3 } }, long: { css: { order: 4 } } },
        both: { $part: ["root", "footer"], near: { parts: { root: { css: { order: 5 } } } }, far: { parts: { footer: { css: { order: 6 } } } } },
      },
      parts: { root: { element: "article", css: { display: "block" } }, footer: { css: { display: "block" } } },
    },
    button: { element: "button", css: { display: "block" } },
    modal: { parts: { content: { element: { import: "@radix-ui/react-dialog", export: "Content", component: "Dialog.Content" } }, odd: { element: { import: "./local", export: "Odd", component: "Odd" } } } },
    rail: { parts: { root: { css: { display: "block" } }, item: { instance: "button", css: { order: 7 } }, tile: { instance: "card", css: { order: 9 } } } },
    bar: { parts: { root: { css: { display: "block" } }, item: { instance: "button", css: { order: 8 } } } },
  },
};

const manifestOf = (r: R): R => JSON.parse(r["files"]["manifest.json"] as string) as R;
const contractOf = (r: R, name = "styled"): R => manifestOf(r)["outputs"][name]["contract"] as R;
const schema = JSON.parse(readFileSync(createRequire(import.meta.url).resolve("@refractkit/core/manifest.schema.json"), "utf8")) as R;

const r = await run([{ use: "styled-components" }], THEME);

describe("the contract", () => {
  it("lists each component with its export, element and props, in the types' order", () => {
    expect(errors(r)).toEqual([]);
    const c = contractOf(r);
    expect(Object.keys(c)).toEqual(["import", "global", "parts", "types"]);
    expect(c["global"]).toBe("GlobalStyle");
    expect(c["import"]).toBe("./styled");
    expect(c["types"]).toBe("./styled/index.d.ts");
    expect(Object.keys(c["parts"])).toEqual(["card.root", "card.footer", "button.root", "modal.content", "modal.odd", "rail.root", "bar.root"]);
    expect(c["parts"]["card.root"]).toMatchObject({ export: "Card", element: "article", props: { kind: ["solid", "soft"], size: ["sm", "lg"], raised: [false, true], edgeTone: ["warm", "coolGrey"], level: ["1", "2"], both: ["near", "far"], instance: ["rail.tile"] } });
    expect(Object.keys(c["parts"]["card.root"]["props"])).toEqual(["kind", "size", "raised", "edgeTone", "level", "both", "instance"]);
    expect(c["parts"]["card.footer"]).toEqual({ export: "CardFooter", element: "div", props: { tail: ["short", "long"], both: ["near", "far"] }, defaults: { tail: "short", both: "near" } });
    expect(c["parts"]["button.root"]).toEqual({ export: "Button", element: "button", props: { instance: ["rail.item", "bar.item"] } });
    // a library's component as the theme names it; one the module can't import renders a div
    expect(c["parts"]["modal.content"]["element"]).toEqual({ import: "@radix-ui/react-dialog", export: "Content", component: "Dialog.Content" });
    expect(c["parts"]["modal.odd"]["element"]).toBe("div");
    expect(validateSchema(schema, manifestOf(r))).toEqual([]);
    // `component` is optional in a theme, so it is in the manifest too
    const short = structuredClone(manifestOf(r));
    delete short["components"]["modal"]["parts"]["content"]["element"]["component"];
    expect(validateSchema(schema, short)).toEqual([]);
  });

  it("gives a prop its default, its breakpoints and the theme's spelling where the module's is another", async () => {
    const c = contractOf(r)["parts"];
    expect(c["card.root"]).toMatchObject({ defaults: { size: "sm", edgeTone: "coolGrey", level: "1" }, responsive: { size: ["md"] } });
    expect(c["card.root"]).not.toHaveProperty("names");
    expect(Object.keys(c["button.root"])).toEqual(["export", "element", "props"]);
    const kebab = await run([{ use: "styled-components" }], {
      format: 2,
      breakpoints: { md: "768px" },
      components: {
        "pill-box": { axes: { "edge-tone": { $default: "extra-warm", $responsive: ["md"], "extra-warm": { css: { order: 1 } }, cool: { css: { order: 2 } } } }, css: { display: "block" } },
        "nav-rail": { parts: { root: { css: { display: "block" } }, "rail-item": { instance: "pill-box", css: { order: 7 } } } },
      },
    });
    expect(errors(kebab)).toEqual([]);
    expect(contractOf(kebab)["parts"]["pill-box.root"]).toEqual({
      export: "PillBox",
      element: "div",
      props: { edgeTone: ["extra-warm", "cool"], instance: ["navRail.railItem"] },
      defaults: { edgeTone: "extra-warm" },
      responsive: { edgeTone: ["md"] },
      names: { edgeTone: "edge-tone", "navRail.railItem": "nav-rail.rail-item" },
    });
  });

  it("the manifest says the options a plain instance has", () => {
    expect(manifestOf(r)["outputs"]["styled"]["options"]).toMatchObject({ js: true, forcedColors: false });
  });

  it("says what the print says once: the contract reports nothing again", () => {
    expect(r.messages.filter((m: R) => m.code === "styled-components.library-element").length).toBe(1);
  });

  it("gives each instance its own folder, and TypeScript sources their own file", async () => {
    const two = await run([{ use: "styled-components" }, { use: "styled-components", name: "second", js: false }], THEME);
    expect(errors(two)).toEqual([]);
    expect([contractOf(two)["import"], contractOf(two)["types"]]).toEqual(["./styled", "./styled/index.d.ts"]);
    expect([contractOf(two, "second")["import"], contractOf(two, "second")["types"]]).toEqual(["./second/styled", "./second/styled/index.ts"]);
    expect(manifestOf(two)["outputs"]["second"]["subpaths"]).toContain("./second/styled");
  });

  it("is left out of an instance `--only` did not run", async () => {
    const some = await run([{ use: css }, { use: "styled-components" }], THEME, {}, {}, { instances: ["css"] });
    expect(errors(some)).toEqual([]);
    expect(manifestOf(some)["outputs"]["styled"]["subpath"]).toBe("./styled");
    expect(manifestOf(some)["outputs"]["styled"]).not.toHaveProperty("contract");
  });

  it("names exports the module has, and every value type-checks on its component while another doesn't", () => {
    const app = appOf(r, [{ use: "styled-components" }]);
    try {
      // the library as its types declare it
      app.node("lib.mjs", `import { mkdirSync, writeFileSync } from "node:fs";\nconst at = "node_modules/@radix-ui/react-dialog";\nmkdirSync(at, { recursive: true });\nwriteFileSync(at + "/package.json", '{"name":"@radix-ui/react-dialog","type":"module","main":"index.js","types":"index.d.ts"}');\nwriteFileSync(at + "/index.js", "export const Content = 'div';");\nwriteFileSync(at + "/index.d.ts", 'export declare const Content: import("react").FunctionComponent<{ forceMount?: true }>;');\n`);
      const c = contractOf(r);
      const names = Object.values(c["parts"] as R).map((p) => p.export as string);
      const out = app.node("names.mjs", `import * as styled from "${PACKAGE}/styled";\nprocess.stdout.write(JSON.stringify(${JSON.stringify(names)}.filter((n) => styled[n] === undefined)));\n`);
      expect([out.stderr, out.stdout]).toEqual(["", "[]"]);
      const value = (v: unknown): string => `{${JSON.stringify(v)}}`;
      const good = Object.values(c["parts"] as R).flatMap((p) => [`<${p.export} />`, ...Object.entries(p.props as Record<string, unknown[]>).flatMap(([axis, values]) => values.map((v) => `<${p.export} ${axis}=${value(v)} />`))]);
      const every = [...new Set(Object.values(c["parts"] as R).flatMap((p) => Object.keys(p.props)))];
      // for each component: a value none lists, and each axis that is another part's
      const bad = Object.values(c["parts"] as R).flatMap((p) => every.map((axis) => `<${p.export} ${axis}=${value(p.props[axis] === undefined ? Object.values(c["parts"] as R).find((o) => o.props[axis] !== undefined)!.props[axis][0] : "no-such-value")} />`));
      const file = (lines: readonly string[]): string => `import { ${names.join(", ")} } from "${PACKAGE}/styled";\nexport const all = [\n${lines.map((l) => `  ${l},`).join("\n")}\n];\n`;
      const options = { module: "ESNext", moduleResolution: "Bundler" };
      writeFileSync(join(app.root, "good.tsx"), file(good));
      expect(typecheck(app.root, ["good.tsx"], options)).toEqual([]);
      writeFileSync(join(app.root, "bad.tsx"), file(bad));
      const said = typecheck(app.root, ["bad.tsx"], options);
      const lines = new Set(said.map((l) => Number(/^bad\.tsx\((\d+),/.exec(l)?.[1])));
      expect(bad.filter((_l, i) => !lines.has(i + 3))).toEqual([]);
    } finally {
      app.remove();
    }
  });
});

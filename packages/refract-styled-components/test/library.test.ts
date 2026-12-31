// A part whose `element` names a library's component: it is wrapped, gets every prop but the part's own, and an axis named like one of its props is an error in the types.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { build as esbuild } from "esbuild";
import { componentsText, errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE, render } from "./render.js";
import type { App } from "./render.js";
import { typecheck } from "./tsc.js";

const from = (name: string, more: R = {}): R => ({ element: { import: "@ui/dialog", export: name, ...more } });
const theme = (axis: string, more: R = {}, root: R = from("Content", { component: "Dialog.Content" })): R => ({
  format: 2,
  components: {
    dialog: {
      axes: { [axis]: { $default: "s", s: { css: { width: "10px" } }, l: { css: { width: "20px" } } } },
      parts: { root: { ...root, css: { color: "red" } }, title: { ...from("Dialog.Title"), css: { color: "blue" } }, note: { css: { order: 1 } } },
    },
    plain: { element: "button", css: { order: 2 } },
  },
  ...more,
});
const LIST = [{ use: "css" }, { use: "styled-components" }];
/** The library: `Content` shows the props it got, `Dialog` holds a member. */
function install(app: App): void {
  const folder = join(app.root, "node_modules", "@ui", "dialog");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "package.json"), '{ "name": "@ui/dialog", "version": "1.2.3", "type": "module", "sideEffects": false, "exports": { ".": { "types": "./index.d.ts", "default": "./index.js" } } }');
  writeFileSync(join(folder, "index.js"), 'import { createElement as h } from "react";\nexport const Content = ({ side, size, forceMount, ...rest }) => h("section", { ...rest, "data-got": JSON.stringify({ side, size, forceMount }) });\nexport const Dialog = { Title: (props) => h("h2", props) };\n');
  writeFileSync(
    join(folder, "index.d.ts"),
    'import type { ComponentPropsWithoutRef, ForwardRefExoticComponent, RefAttributes } from "react";\nexport interface ContentProps extends ComponentPropsWithoutRef<"div"> { side?: "top" | "left"; size?: number; forceMount?: true }\nexport declare const Content: ForwardRefExoticComponent<ContentProps & RefAttributes<HTMLDivElement>>;\nexport declare const Dialog: { Title: ForwardRefExoticComponent<ComponentPropsWithoutRef<"h2"> & RefAttributes<HTMLHeadingElement>> };\nexport declare const Any: any;\nexport declare function Union(props: { kind: "a"; size?: number } | { kind: "b"; side?: string }): null;\nexport declare function Indexed(props: { [name: string]: unknown; size?: number }): null;\nexport declare function Retyped(props: { color?: "red" | "blue"; title?: string; id?: number }): null;\n',
  );
}

describe("the wrapped component", async () => {
  const r = await run(LIST, theme("scale"));
  const app = appOf(r, LIST);
  install(app);
  afterAll(() => app.remove());
  it("gets its own props and the part's class and attributes, never an axis, overrides or an instance", () => {
    expect(r.messages.filter((m: R) => m["code"].startsWith("styled-components"))).toEqual([]);
    const { html, css, stderr } = render(app, 'h(styled.Dialog, { scale: "l", side: "top", forceMount: true, className: "mine", id: "x" }, h(styled.DialogTitle, null, "t"), h(styled.DialogNote))');
    expect(stderr).toBe("");
    expect(html).toMatch(/^<section /);
    expect(html).toContain('data-got="{&quot;side&quot;:&quot;top&quot;,&quot;forceMount&quot;:true}"');
    expect(html).toContain('data-df-dialog-scale="l"');
    expect(html).toMatch(/class="[^"]*\bdf-dialog\b[^"]*"/);
    expect(html).toMatch(/class="[^"]*\bmine\b[^"]*"/);
    expect(html).toMatch(/<h2 class="[^"]*df-dialog-title[^"]*">t<\/h2><div class="df-dialog-note/);
    expect(html).not.toMatch(/ (?:scale|overrides|instance)=/);
    expect(css.rules.some((x) => x.declarations.some(([p, v]) => p === "color" && v === "red"))).toBe(true);
    const own = render(app, 'h(styled.Dialog, { overrides: { padding: "lg" }, instance: "rail.item" })').html;
    expect(own).toMatch(/^<section /);
    expect(own).not.toMatch(/ (?:scale|overrides|instance)=/);
  });
  it("names the part whose export the library lacks", async () => {
    const other = appOf(await run(LIST, theme("scale", {}, from("Dialog.Nope"))), LIST);
    install(other);
    try {
      expect(other.node("load.mjs", `import "${PACKAGE}/styled";\n`).stderr).toContain("[refract] Dialog: its library gives undefined for it: check import and export of the part's element in the theme");
    } finally {
      other.remove();
    }
  });
  it("is imported only where a part of it is used", async () => {
    const bundle = async (name: string): Promise<string> => {
      writeFileSync(join(app.root, "one.js"), `import { ${name} } from "${PACKAGE}/styled";\nconsole.log(${name});\n`);
      return (await esbuild({ entryPoints: [join(app.root, "one.js")], bundle: true, write: false, format: "esm", external: ["styled-components", "react"] })).outputFiles[0]!.text;
    };
    // `Dialog.Title` is an `h2`: a member read in the call would keep the library in every bundle
    expect(await bundle("Dialog")).toContain("data-got");
    expect(await bundle("DialogTitle")).toContain('"h2"');
    expect(await bundle("Plain")).not.toMatch(/data-got|"h2"|@ui/);
  });
});

describe("peers", () => {
  const peers = (r: R): R => {
    expect(errors(r)).toEqual([]);
    return JSON.parse(r.files["manifest.json"]).peers;
  };
  const preset = { name: "ui", version: "1.0.0", library: { "@ui/dialog": "^1.2.0" }, states: { busy: [{ aria: "busy" }] } };
  it("list the library, with the preset's range or any version, also for an instance that is not run", async () => {
    expect(peers(await run(LIST, theme("scale")))["@ui/dialog"]).toBe("*");
    expect(peers(await run(LIST, theme("scale", { presets: { ui: preset } })))["@ui/dialog"]).toBe("^1.2.0");
    expect(peers(await run(LIST, theme("scale"), {}, {}, { instances: ["css"] }))["@ui/dialog"]).toBe("*");
    expect(peers(await run([...LIST].reverse(), theme("scale"), {}, {}, { instances: ["css"] }))["@ui/dialog"]).toBe("*");
    expect(Object.keys(peers(await run([{ use: "css" }], theme("scale"))))).not.toContain("@ui/dialog");
    expect(Object.keys(peers(await run(LIST)))).toEqual(["react", "styled-components"]);
  });
  it("a range the manifest can't take is said as the theme's", async () => {
    const r = await run(LIST, theme("scale", { presets: { ui: { ...preset, library: { "@ui/dialog": "^1.0.0-beta.1" } } } }));
    expect(errors(r).map((m) => [m.problem, m["fix"]])).toEqual([[expect.stringContaining('the theme gives @ui/dialog the range "^1.0.0-beta.1"'), "change it in the preset's library"]]);
  });
  it("leave out an instance part's element", async () => {
    const parts = { root: { css: { order: 1 } }, item: { instance: "tip", element: { import: "@ui/other", export: "Item" }, css: { order: 2 } } };
    expect(Object.keys(peers(await run([{ use: "styled-components" }], { format: 2, components: { tip: { css: { order: 1 } }, rail: { parts } } })))).toEqual(["react", "styled-components"]);
  });
  it("name the package of a subpath", async () => {
    const at = async (path: string): Promise<string[]> => Object.keys(peers(await run([{ use: "styled-components" }], { format: 2, components: { tip: { element: { import: path, export: "Tip" }, css: { order: 1 } } } })));
    expect(await at("radix-ui/internal")).toEqual(["radix-ui", "react", "styled-components"]);
    expect(await at("@ui/kit/tip")).toEqual(["@ui/kit", "react", "styled-components"]);
  });
});

it("a path or an alias can't be imported from the package: said, and the part is a div", async () => {
  for (const path of ["./tip", "@/components/tip", "~/tip", "@ui/kit/../../tip", "@ui/kit/"]) {
    const r = await run([{ use: "styled-components" }], { format: 2, components: { tip: { element: { import: path, export: "Tip" }, css: { order: 1 } } } });
    expect(errors(r), path).toEqual([]);
    expect(r.messages.filter((m: R) => m["code"] === "styled-components.library-element").map((m: R) => [m["path"], m["problem"]])).toEqual([["components.tip.element", `${JSON.stringify(path)} is not a package, and the printed module can import nothing else, so Tip renders a div`]]);
    expect(componentsText(r.outputs.styled)).not.toContain(path);
  }
});

it("the browser floor reads a part whose names hold brackets and backticks", async () => {
  const root = { element: { import: "@ui/dialog/(group)/x", export: "Content", component: "the `Content` (modal)" }, css: { color: "hsl(from red h s l / 0.5)" } };
  for (const js of [true, false]) expect((await run([{ use: "styled-components", js }], { format: 2, components: { dialog: { parts: { root } } } })).summary.floor.by.chrome).toBe("relative colour");
});

const USE = `import { Dialog, DialogTitle } from "${PACKAGE}/styled";
export const ok = <Dialog scale="l" side="top" forceMount ref={(e: HTMLDivElement | null) => void e}><DialogTitle id="t" /></Dialog>;
export const wrong = [
  // @ts-expect-error a prop the library types otherwise
  <Dialog side="middle" />,
  // @ts-expect-error a value the axis lacks
  <Dialog scale="xl" />,
];
`;
const clash = (axis: string): string => `import { Dialog, DialogTitle } from "${PACKAGE}/styled";\nexport const other = <DialogTitle />;\nexport const it = <Dialog ${axis}="s" />;\n`;
for (const js of [true, false])
  it(`types (${js ? "declarations" : "sources"})`, async () => {
    const list = [{ use: "styled-components", js }];
    // title and color are attributes every element has, so an axis may take them
    const cases = [["scale", USE, undefined], ["color", clash("color"), undefined], ["side", clash("side"), "side"], ["size", clash("size"), "size"]] as const;
    for (const [axis, source, said] of cases) {
      const app = appOf(await run(list, theme(axis)), list);
      install(app);
      try {
        writeFileSync(join(app.root, "use.tsx"), source);
        for (const options of [{ module: "NodeNext", moduleResolution: "NodeNext" }, { module: "ESNext", moduleResolution: "Bundler" }]) {
          const out = typecheck(app.root, ["use.tsx"], options);
          if (said === undefined) expect(out, `${axis} ${options.module}`).toEqual([]);
          else {
            expect(out.length, axis).toBeGreaterThan(0);
            expect(out.every((l) => l.startsWith("use.tsx(3,")), out.join("\n")).toBe(true);
            expect(out.join("\n")).toContain(`the axis ${said} is also a prop of Dialog.Content of @ui/dialog: rename the axis in the theme`);
          }
        }
      } finally {
        app.remove();
      }
    }
  });

it("the clash type reads a union's members and the names beside an index signature, and nothing from any", async () => {
  // [the library's component, the axis, whether the axis is one of its props]; an attribute counts where the library types it its own way
  const shapes = [["Any", "size", false], ["Union", "kind", true], ["Union", "size", true], ["Union", "side", true], ["Indexed", "size", true], ["Indexed", "scale", false], ["Retyped", "color", true], ["Retyped", "title", false], ["Retyped", "id", true]] as const;
  const components = Object.fromEntries(shapes.map(([name, axis]) => [`${name.toLowerCase()}-${axis}`, { axes: { [axis]: { s: { css: { order: 1 } } } }, parts: { root: { ...from(name), css: { order: 2 } } } }]));
  const names = shapes.map(([name, axis]) => `${name}${axis[0]!.toUpperCase()}${axis.slice(1)}`);
  for (const js of [true, false]) {
    const list = [{ use: "styled-components", js }];
    const app = appOf(await run(list, { format: 2, components }), list);
    install(app);
    try {
      writeFileSync(join(app.root, "use.ts"), `import type * as styled from "${PACKAGE}/styled";\n${shapes.map(([, , clashes], i) => `export const c${i}: typeof styled.${names[i]} extends \`the axis \${string}\` ? true : false = ${clashes};`).join("\n")}\n`);
      expect(typecheck(app.root, ["use.ts"], { module: "ESNext", moduleResolution: "Bundler" })).toEqual([]);
    } finally {
      app.remove();
    }
  }
}, 40_000);

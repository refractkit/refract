// The components as an app gets them, rendered by the real styled-components: on every conformance fixture the CSS stylis injects is theme.css's part rules, rule by rule; the markup is the class helper's; the types.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fixtures } from "@refractkit/conformance";
import { css } from "@refractkit/css";
import { sheetOf } from "@theme-registry/theme-fixtures/rules-of";
import type { Sheet } from "@theme-registry/theme-fixtures/rules-of";
import { errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE, render } from "./render.js";

const ALL = await fixtures();
const CSS_AND_STYLED = [{ use: css }, { use: "styled-components" }];
const appFor = (r: R, list: readonly R[] = [{ use: "css" }, { use: "styled-components" }], sc?: Record<string, string>): ReturnType<typeof appOf> => appOf(r, list, sc);

/** The items of a selector list. */
function items(selector: string): string[] {
  const out = [""];
  let depth = 0;
  for (const c of selector) {
    if (c === "(" || c === "[") depth++;
    if (c === ")" || c === "]") depth--;
    if (c === "," && depth === 0) out.push("");
    else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim());
}
/** Without the white space and quotes each writer chooses for itself. */
const plain = (s: string): string => s.replace(/"([\w-]+)"/g, "$1").replace(/\s*([,:>+~()])\s*/g, (m, c: string) => (c === ")" || c === "(" ? m.trim() + (c === ")" && m.endsWith(" ") ? " " : "") : c)).replace(/\s+/g, " ").trim();
/** One line per selector item, in order: the layer, the at-rules, the selector, the declarations. */
const linesOf = (sheet: Sheet): { item: string; line: (selector: string) => string }[] =>
  sheet.rules.flatMap((r) => items(r.selector).map((item) => ({ item, line: (s: string) => plain(`${r.layer} | ${r.wrappers.join(" ")} | ${s} | ${r.declarations.map((d) => d.join(":")).join(";")}`) })));

/** A theme.css part selector as the component writes it on `&`: the relation to another element goes behind the part. */
function onPart(item: string, anchor: string): string | undefined {
  const own = new RegExp(`\\.${anchor}(?![\\w-])`, "g");
  if (item.startsWith(`.${anchor}`) && !/^[\w-]/.test(item.slice(anchor.length + 1))) return `&${item.slice(anchor.length + 1)}`;
  for (const m of item.matchAll(own)) {
    const before = item.slice(0, m.index);
    const depth = [...before].reduce((d, c) => d + (c === "(" ? 1 : c === ")" ? -1 : 0), 0);
    if (depth === 0 && /[\s>+~]$/.test(before)) return `&:where(${before}*)${item.slice(m.index + anchor.length + 1)}`;
  }
  return undefined;
}

describe("the CSS a page gets is theme.css's", () => {
  for (const f of ALL)
    it(f.name, async () => {
      const r = await run(CSS_AND_STYLED, f.theme, f.themes === undefined ? {} : { themes: f.themes });
      expect(errors(r)).toEqual([]);
      const printed = r.outputs.styled as Record<string, string>;
      const names = [...printed["styled/components.js"]!.matchAll(/^export const (\w+) = .*? part\("\w+", "([\w-]+)", (\w+)\.(\w+),/gm)].map((m) => m[1]!);
      const app = appFor(r);
      try {
        const page = render(app, `h("div", null, ${names.map((n) => `h(styled.${n}, { key: "${n}" })`).join(", ") || '"none"'})`);
        const theme = linesOf(sheetOf(r.outputs.css["theme.css"]));
        const got = linesOf(page.css);
        // each component wrote its anchor beside its hash
        const classes = [...page.html.matchAll(/class="([\w-]+) ([\w-]+)"/g)].map((m) => [m[1]!, m[2]!] as const);
        expect(classes).toHaveLength(names.length);
        let compared = 0;
        for (const [anchor, hash] of classes) {
          const mine = got.filter((x) => x.item.startsWith(`.${hash}`)).map((x) => x.line(`&${x.item.slice(hash.length + 1)}`));
          const theirs = theme.filter((x) => x.line("").includes(".parts |")).flatMap((x) => { const s = onPart(x.item, anchor); return s === undefined ? [] : [x.line(s)]; });
          expect(mine, anchor).toEqual(theirs);
          compared += mine.length;
        }
        // and nothing else came
        expect(compared).toBe(got.length);
        if (names.length > 0) expect(compared).toBeGreaterThan(0);
      } finally {
        app.remove();
      }
    });
});

const worked = ALL.find((f) => f.name === "worked-example")!.theme as R;

describe("the markup", async () => {
  const r = await run(CSS_AND_STYLED, worked);
  const app = appFor(r);
  const html = (page: string): string => render(app, page).html;
  it("is the class helper's: the anchor once, the axis attributes, no axis as a prop", () => {
    expect(html('h(styled.Button, { kind: "soft", position: "first", type: "button", "aria-pressed": true }, "Save")')).toMatch(/^<button type="button" aria-pressed="true" data-df-button-kind="soft" data-df-button-position="first" class="df-button \w+">Save<\/button>$/);
  });
  it("without a prop has no attribute, and the theme's element", () => {
    expect(html("h(styled.Button, null, h(styled.ButtonIcon))")).toMatch(/^<button class="df-button \w+"><span class="df-button-icon \w+"><\/span><\/button>$/);
  });
  it("keeps the caller's class, and a mode from scope()", () => {
    expect(html('h(styled.Button, { className: "mine", "data-df-theme": "dark" })')).toMatch(/^<button class="df-button \w+ mine" data-df-theme="dark">/);
  });
  it("takes `as`, and gives an extension the part's rules and its own", () => {
    expect(html('h(styled.Button, { as: "a", href: "/x", kind: "outline" })')).toMatch(/^<a href="\/x" data-df-button-kind="outline" class="df-button \w+">/);
    const page = render(app, 'h(component(styled.Button)`color: tomato;`, { kind: "soft" })');
    expect(page.html).toMatch(/data-df-button-kind="soft" class="[^"]*\bdf-button\b[^"]*"/);
    expect(page.css.rules.filter((x) => x.layer === "").map((x) => x.declarations)).toEqual([[["color", "tomato"]]]);
    expect(page.css.rules.some((x) => x.layer === "refract.base.parts")).toBe(true);
  });
  it("has the part's name in devtools, not in the class", () => {
    const out = app.node("name.mjs", `import { Button, ButtonIcon } from "${PACKAGE}/styled";\nprocess.stdout.write([Button.displayName, ButtonIcon.displayName, String(Button)].join());\n`);
    expect([out.stderr, out.stdout]).toEqual(["", "Button,ButtonIcon,.df-button"]);
  });
  it("is the same from a second instance's TypeScript sources, minified or not", async () => {
    const both = [{ use: "styled-components" }, { use: "styled-components", name: "styled-ts", js: false }, { use: "styled-components", name: "small", minify: true }];
    const x = await run([{ use: css }, ...both], worked);
    expect(errors(x)).toEqual([]);
    expect(x.outputs["styled-ts"]["styled/components.ts"]).toContain('from "../../components/button.js"');
    const other = appFor(x, [{ use: "css" }, ...both]);
    try {
      const at = (path: string): R => {
        const out = other.node("p.mjs", `import { createElement as h } from "react";\nimport * as sc from "styled-components";\nimport { renderToString } from "react-dom/server";\nimport { Button } from "${PACKAGE}/${path}";\nconst s = new sc.ServerStyleSheet();\nconst html = renderToString(s.collectStyles(h(Button, { kind: "soft" })));\nprocess.stdout.write(JSON.stringify({ html, css: s.getStyleTags() }));\n`);
        expect(out.stderr).toBe("");
        const { html: h, css: c } = JSON.parse(out.stdout) as { html: string; css: string };
        const rules = linesOf(sheetOf(c.replace(/<\/?style[^>]*>/g, ""))).filter((l) => !l.item.startsWith("data-styled")).map((l) => l.line(l.item.replace(/^\.\w+/, "&")));
        return { html: h.replace(/df-button \w+/, "df-button"), rules };
      };
      const main = at("styled");
      expect(main["rules"].length).toBeGreaterThan(10);
      expect(at("small/styled")).toEqual(main);
    } finally {
      other.remove();
    }
  });
  it("cleans up", () => app.remove());
});

describe("the element", () => {
  const theme = (element: unknown): R => ({ format: 2, components: { card: { element, css: { display: "block" } }, menu: { parts: { root: { css: { display: "block" } }, item: { element: "li", css: { display: "block" } } } } } });
  it("is the part's hint, on a component written as its root part too, and a div without one", async () => {
    const text = (await run([{ use: "styled-components" }], theme("section"))).outputs.styled["styled/components.js"] as string;
    expect([...text.matchAll(/part\("(\w+)", "([\w-]+)"/g)].map((m) => [m[1], m[2]])).toEqual([["Card", "section"], ["Menu", "div"], ["MenuItem", "li"]]);
  });
  it("that names a library's component is a div for now, and the build says so", async () => {
    const r = await run([{ use: "styled-components" }], theme({ import: "@radix-ui/react-dialog", export: "Content" }));
    expect(r.messages.filter((m: R) => m.code === "styled-components.library-element").map((m: R) => [m.level, m.path])).toEqual([["warning", "components.card.element"]]);
    expect(r.outputs.styled["styled/components.js"]).toContain('part("Card", "div"');
  });
});

it("keeps a backslash, a backtick and `${` of the theme's CSS as written", async () => {
  const r = await run(CSS_AND_STYLED, { format: 2, components: { tip: { css: { display: "block" }, pseudo: { before: { css: { content: '"\\201C`${x}"' } } } } } });
  expect(errors(r)).toEqual([]);
  const app = appFor(r);
  try {
    const got = render(app, "h(styled.Tip)").css.rules.find((x) => x.selector.endsWith("::before"))!.declarations;
    expect(got).toEqual(sheetOf(r.outputs.css["theme.css"]).rules.find((x) => x.selector.endsWith("::before"))!.declarations);
    expect(got[0]![1]).toBe('"\\201C`${x}"');
  } finally {
    app.remove();
  }
});

describe("the types", async () => {
  const both = [{ use: "styled-components" }, { use: "styled-components", name: "styled-ts", js: false }];
  const r = await run([{ use: css }, ...both], worked);
  const app = appFor(r, [{ use: "css" }, ...both]);
  const use = (path: string): string => `import type { ComponentProps } from "react";
import { Button, ButtonIcon } from "${PACKAGE}/${path}";
import type { ButtonProps } from "${PACKAGE}/${path}";
const kind: ButtonProps["kind"] = "soft";
export const ok = (
  <Button kind={kind} position="first" type="submit" aria-pressed className="mine" onClick={(e) => e.currentTarget.form?.submit()}>
    <ButtonIcon title="x" /> Save
  </Button>
);
export const link = <Button as="a" href="/x" kind="outline" />;
// @ts-expect-error not a kind
export const loud = <Button kind="loud" />;
// @ts-expect-error the icon has no kind
export const icon = <ButtonIcon kind="soft" />;
export const props: ComponentProps<typeof Button> = { kind: "solid", disabled: true };
`;
  for (const [name, options] of [["NodeNext", { module: "NodeNext", moduleResolution: "NodeNext" }], ["Bundler", { module: "ESNext", moduleResolution: "Bundler" }]] as const)
    it(`${name}: the axes are typed, on the declarations and on the TypeScript sources`, () => {
      writeFileSync(join(app.root, "use.tsx"), use("styled"));
      writeFileSync(join(app.root, "use-ts.tsx"), use("styled-ts/styled"));
      writeFileSync(join(app.root, "tsconfig.json"), JSON.stringify({ compilerOptions: { ...options, target: "ES2022", jsx: "react-jsx", strict: true, noUnusedLocals: true, noUnusedParameters: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, skipLibCheck: false, types: [] }, files: ["use.tsx", "use-ts.tsx"] }));
      const t = spawnSync(process.execPath, [createRequire(import.meta.url).resolve("typescript/bin/tsc"), "-p", "tsconfig.json"], { cwd: app.root, encoding: "utf8" });
      // every declaration is checked (no skipLibCheck); what is wrong inside styled-components' own, for want of its peers' types, is not this module's
      expect(t.stdout.split(/\n(?=\S)/).filter((l) => l.trim() !== "" && !l.includes("node_modules/styled-components/dist/"))).toEqual([]);
    });
  it("cleans up", () => app.remove());
});

// `check.unknown-name`: the component classes, `data-<prefix>-` attributes and values an app's markup writes and no theme has. Run against temp projects.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";
import { slip } from "../../src/cli/markup";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const made: string[] = [];
afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));
const THEME = {
  format: 2,
  colors: { ink: "#111111", paper: "#ffffff", mixins: { solid: { css: { color: { ref: "colors.ink" } } } } },
  layout: { spacing: { md: 8, lg: 16 }, columns: { size: 12, gap: "8px" } },
  modes: { contrast: { values: ["normal", "extraHigh"] }, dense: [true] },
  components: {
    billingCard: {
      axes: { tone: { values: ["loud", "extraCalm"], default: "extraCalm" }, wide: { values: [true] } },
      parts: { root: { css: { color: { ref: "colors.ink" } }, when: [{ if: { axis: { tone: "loud" } }, css: { color: "red" } }, { if: { axis: { wide: true } }, css: { width: "100%" } }, { if: { mode: { dense: true } }, css: { margin: "2px" } }, { if: { mode: { contrast: "extraHigh" } }, css: { background: "blue" } }] }, title: { css: { display: "block" } } },
    },
    card: { css: { display: "block" } },
  },
  utilities: { mixins: ["colors.mixins.solid"], spacing: true },
};
function project(files: Record<string, string>, theme: unknown = THEME, config: Record<string, unknown> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "refract-markup-"));
  made.push(dir);
  const all = { "package.json": '{"name":"app"}', "theme.json": JSON.stringify(theme), "refract.config.json": JSON.stringify({ prefix: "acme", adapters: ["css"], ...config }), ...files };
  for (const [f, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  symlinkSync(join(PKG, "..", "refract-css"), join(dir, "node_modules", "@refractkit", "css"), "dir");
  return dir;
}
interface Said {
  code: string;
  file: string;
  line: number;
  level: string;
  problem: string;
  fix: string;
  names: { name: string; fix: string; line: number }[];
}
async function run(dir: string, command = "check"): Promise<{ code: number; all: Said[] }> {
  let out = "";
  const code = await main([command, "--json"], { cwd: dir, stdout: { write: (t) => (out += t) }, stderr: { write: () => undefined } });
  return { code, all: JSON.parse(out).messages };
}
const saidOf = async (files: Record<string, string>, theme?: unknown, config?: Record<string, unknown>): Promise<string[]> => (await run(project(files, theme, config))).all.filter((m) => m.code === "check.unknown-name").flatMap((m) => m.names.map((n) => n.name));
const of = (text: string, file = "index.html"): Promise<string[]> => saidOf({ [file]: text });

describe("check.unknown-name", () => {
  it("names the class, the attribute and the value, with lines and the nearest real one; a warning, exit 0", async () => {
    const { code, all } = await run(project({ "index.html": '<main>\n  <div class="acme-billing-crad" data-acme-billing-card-tnoe="loud"></div>\n  <div data-acme-billing-card-tone="loood"></div>\n</main>' }));
    const said = all.filter((m) => m.code === "check.unknown-name");
    expect(code).toBe(0);
    expect(said).toHaveLength(1);
    expect([said[0]!.file, said[0]!.line, said[0]!.level]).toEqual(["index.html", 2, "warning"]);
    expect(said[0]!.names.map((n) => [n.name, n.line, n.fix])).toEqual([
      ["acme-billing-crad", 2, "write acme-billing-card"],
      ["data-acme-billing-card-tnoe", 2, "write data-acme-billing-card-tone"],
      ['data-acme-billing-card-tone="loood"', 3, "data-acme-billing-card-tone takes loud, extraCalm"],
    ]);
  });
  it.each([
    ["HTML, unquoted", "index.html", "<div class='acme-billing-crad' data-acme-billing-card-tone=loood></div>", ["acme-billing-crad", 'data-acme-billing-card-tone="loood"']],
    ["JSX strings and braces", "src/A.tsx", 'export const A = () => <div className={cn("acme-billing-crad", x)} data-acme-billing-card-tone={"loood"} data-acme-billing-card-tnoe={x} />;', ["acme-billing-crad", "data-acme-billing-card-tnoe", 'data-acme-billing-card-tone="loood"']],
    ["a tag inside an attribute of JSX", "src/A.jsx", 'export const A = () => <Box icon={<i data-acme-billing-card-tone="loood" />} />;', ['data-acme-billing-card-tone="loood"']],
    ["Vue", "src/A.vue", '<template><div class="acme-billing-crad" :data-acme-billing-card-tnoe="tone" :class="{ \'acme-billnig-card\': on }" data-acme-billing-card-tone="loood" /></template>', ["acme-billing-crad", "data-acme-billing-card-tnoe", "acme-billnig-card", 'data-acme-billing-card-tone="loood"']],
    ["Svelte", "src/A.svelte", '<div class="acme-billing-crad {x}" data-acme-billing-card-tnoe={tone} data-acme-billing-card-tone="loood"></div>', ["acme-billing-crad", "data-acme-billing-card-tnoe", 'data-acme-billing-card-tone="loood"']],
    ["Angular", "src/a.component.html", '<div [attr.data-acme-billing-card-tnoe]="tone" [class]="\'acme-billing-crad\'"></div>', ["data-acme-billing-card-tnoe", "acme-billing-crad"]],
    ["a mode's value near a real one, an on/off value, a structure", "index.html", '<div data-acme-contrast="extra-hihg" data-acme-dense="fasle" class="acme-contaienr" data-acme-col-span="13"></div>', ['data-acme-contrast="extra-hihg"', 'data-acme-dense="fasle"', "acme-contaienr", 'data-acme-col-span="13"']],
  ])("reads %s", async (_, file, text, names) => {
    expect((await of(text, file)).sort()).toEqual([...names].sort());
  });
  it.each([
    ["every real name", "index.html", '<div class="acme-billing-card acme-billing-card-title acme-card acme-row acme-col acme-container acme-solid acme-p-md" data-acme-billing-card-tone="extraCalm" data-acme-billing-card-wide data-acme-contrast="extra-high" data-acme-dense="false" data-acme-col-span="6" data-acme-group></div>'],
    ["classes of the app's own", "index.html", '<div class="acme-cart acme-cards acme-card-actions acme-billing-card__icon acme-hero acme-billing-card-highlight acme-cord"></div>'],
    ["attributes of the app's own", "index.html", '<div data-acme-testid="x" data-acme-billing-card-id="4" data-acm-billing-card-tnoe="x" data-acme-theme="system" data-acme-contrast="auto"></div>'],
    ["built names", "src/A.tsx", 'export const A = () => <><div className={`acme-billing-crad${n}`} /><div className={"acme-billing-crad-" + n} /><div className={"acme-billing-crad" + n} /><div data-acme-billing-card-tnoe{{n}}="1" /><div data-acme-billing-card-tone={`loo${n}`} /></>;'],
    ["filled-in values", "index.html", '<div data-acme-billing-card-tone="{{ tone }}" data-acme-billing-card-wide="<?= $w ?>" data-acme-billing-card-tone={tone} :data-acme-billing-card-tone="loood" v-bind:data-acme-billing-card-tone="loood"></div>'],
    ["comments", "src/A.tsx", '// <div class="acme-billing-crad" />\n/* <div data-acme-billing-card-tnoe="x" /> */\nexport const A = () => <div>{/* <i data-acme-billing-card-tone="loood" /> */}<!-- <i class="acme-billing-crad"> --></div>;'],
    ["comments of templates", "page.twig", '{# <div class="acme-billing-crad" data-acme-billing-card-tnoe="x"></div> #}\n@* <i class="acme-billing-crad"></i> *@\n<%# <i data-acme-billing-card-tnoe> %>'],
    ["prose and data", "README.md", '<div class="acme-billing-crad" data-acme-billing-card-tnoe="x">'],
    ["generated output", "dist/index.html", '<div class="acme-billing-crad" data-acme-billing-card-tnoe="x">'],
    ["a string that is no class", "src/A.ts", 'const id = "acme-billing-crad"; const a = "data-acme-billing-card-tnoe"; if (a<b) {}'],
  ])("says nothing of %s", async (_, file, text) => {
    expect(await of(text, file)).toEqual([]);
  });
  it("a name a file of the app selects or nests is its own", async () => {
    expect(
      await saidOf({
        "index.html": '<div class="acme-billing-crad acme-billnig-card acme-billing-card-titel" data-acme-billing-card-tnoe="x" data-acme-billing-card-tone="loood"></div>',
        "src/app.css": '.acme-billing-crad { top: 0 } [data-acme-billing-card-tnoe] { top: 0 } [data-acme-billing-card-tone="loood"] { top: 0 }',
        "src/app.js": 'document.querySelector(".acme-billnig-card");',
        "src/app.scss": ".acme-billing-card { &-titel { top: 0 } }",
      }),
    ).toEqual([]);
  });
  it.each(["wide", "1", "data-acme-billing-card-wide", "ture"])("says nothing of %s on an on/off attribute: any value turns it on", async (value) => {
    expect(await of(`<div data-acme-billing-card-wide="${value}" data-acme-dense="${value}"></div>`)).toEqual([]);
  });
  it("says a slip of false on an on/off attribute, which would turn it on", async () => {
    const [m] = (await run(project({ "index.html": '<div data-acme-billing-card-wide="fasle">' }))).all.filter((x) => x.code === "check.unknown-name");
    expect(m!.names.map((n) => n.fix)).toEqual(['write data-acme-billing-card-wide="false"']);
  });
  it.each([
    ["page.blade.php", '{{-- <div class="acme-billing-crad" data-acme-billing-card-tnoe="x"></div> --}}'],
    ["a.hbs", '{{!-- <div class="acme-billing-crad" data-acme-billing-card-tnoe="x"></div> --}}\n{{! <i class="acme-billing-crad" data-acme-billing-card-tone="loood"> }}'],
    ["a.liquid", '{% comment %}\n<div class="acme-billing-crad" data-acme-billing-card-tnoe="x"></div>\n{% endcomment %}{%- comment -%}<i class="acme-billing-crad">{%- endcomment -%}'],
  ])("does not read the comments of %s", async (file, text) => {
    expect(await of(text, file)).toEqual([]);
    expect(await of(`${text}\n<i class="acme-billing-crad">`, file)).toEqual(["acme-billing-crad"]);
  });
  it("a long list of values says how many more there are", async () => {
    const [m] = (await run(project({ "index.html": '<div data-acme-col-span="auto">' }))).all.filter((x) => x.code === "check.unknown-name");
    expect(m!.names[0]!.fix).toBe("data-acme-col-span takes 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 and 2 more");
  });
  it("suggests a value only as a slip: never another number", async () => {
    const theme = { ...THEME, modes: { ...THEME.modes, tenant: { values: ["tenant1", "tenant2"] } } };
    const [m] = (await run(project({ "index.html": '<div data-acme-tenant="tenant3">' }, theme))).all.filter((x) => x.code === "check.unknown-name");
    expect(m!.names[0]!.fix).toBe("data-acme-tenant takes tenant1, tenant2");
  });
  it.each(["value.utility-class-unknown", "check.shared-classes", "check.unknown-name"])("%s is off when any theme says so", async (code) => {
    const theme = { ...THEME, utilities: { ...THEME.utilities, colors: true } };
    const files = { "index.html": '<div class="acme-billing-crad acme-bg-papr"></div><div class="acme-card"></div>', "two.json": JSON.stringify(theme) };
    const said = async (second: Record<string, unknown>): Promise<string[]> => {
      const themes = [{ name: "one", theme: "theme.json" }, { name: "two", theme: "two.json", ...second }];
      return (await run(project(files, theme, { strategy: "atomic", themes }))).all.map((x) => x.code);
    };
    expect(await said({})).toContain(code);
    expect(await said({ messages: { [code]: "off" } })).not.toContain(code);
  });
  it("a name value.utility-class-unknown says is not said again", async () => {
    // `acme-bg-papper` is a slip of the component's class (`acme-bg-dapper`) and a typo of the utility `acme-bg-paper`
    const theme = { ...THEME, components: { ...THEME.components, bgDapper: { css: { display: "block" } } }, utilities: { ...THEME.utilities, colors: true } };
    const { all } = await run(project({ "index.html": '<div class="acme-bg-papper acme-solidd"></div>' }, theme));
    const utility = all.filter((m) => m.code === "value.utility-class-unknown").flatMap((m) => m.names.map((n) => n.name));
    expect(utility).toContain("acme-bg-papper");
    expect(all.filter((m) => m.code === "check.unknown-name")).toEqual([]);
  });
  it("says each place its own line, a tag inside an attribute too", async () => {
    const text = 'export const A = () => (\n  <Box\n    icon={\n      <i data-acme-billing-card-tone="loood" />\n    }\n    data-acme-billing-card-tnoe="x"\n  />\n);';
    const [m] = (await run(project({ "src/A.tsx": text }))).all.filter((x) => x.code === "check.unknown-name");
    expect(m!.names.map((n) => n.line)).toEqual([4, 6]);
  });
  it("`content` leaves a file out; the theme's messages map turns it off; build never says it; no prefix judges nothing", async () => {
    const html = { "x/index.html": '<div class="acme-billing-crad">' };
    expect(await saidOf(html)).toEqual(["acme-billing-crad"]);
    expect(await saidOf(html, THEME, { content: ["!x/**"] })).toEqual([]);
    expect(await saidOf(html, THEME, { themes: [{ name: "default", theme: "theme.json", messages: { "check.unknown-name": "off" } }] })).toEqual([]);
    expect((await run(project(html), "build")).all.filter((m) => m.code === "check.unknown-name")).toEqual([]);
    expect(await saidOf({ "index.html": '<div class="billing-crad" data-billing-card-tnoe="x">' }, THEME, { prefix: "" })).toEqual([]);
  });
});

describe("slip", () => {
  it.each([["acme-billing-crad", "acme-billing-card"], ["acme-card-titel", "acme-card-title"], ["acme-billing-cardd", "acme-billing-card"], ["acme-billingcard", "acme-billing-card"], ["acme-containr", "acme-container"]])("%s is a slip of %s", (a, b) => expect(slip(a, b)).toBe(true));
  it.each([["acme-cart", "acme-card"], ["acme-cards", "acme-card"], ["acme-col-2", "acme-col-1"], ["acme-tag", "acme-tab"], ["acme-car", "acme-card"], ["acme-card-x", "acme-card"]])("%s is not a slip of %s", (a, b) => expect(slip(a, b)).toBe(false));
});

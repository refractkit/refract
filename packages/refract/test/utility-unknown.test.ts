// A name in the app's files that starts as a utility class does and is none, and `check --list=utilities` (ADR 0007 decision 8), on files on disk. Every form of fix is followed to the letter and built again.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "../src/node";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const PKG = fileURLToPath(new URL("..", import.meta.url));
const THEME = {
  format: 2,
  breakpoints: { md: 768, lg: 1024 },
  containers: { card: { sizes: { md: 440 } } },
  modes: { theme: ["light", "dark"], density: ["compact", "roomy"] },
  colors: { ink: "#0e1117", brand: "#6d28d9", rare: "#ff0000" },
  layout: { spacing: { sm: 8, md: 16, lg: 24, xl: 32 } },
  components: { button: { element: "button", css: { color: { ref: "colors.ink" } } } },
  utilities: { spacing: { at: ["md"] }, colors: { states: ["hover"], exclude: ["rare"] } },
};
const themed = (utilities: unknown, more: R = {}): R => ({ ...THEME, ...more, utilities });
const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
interface Options {
  theme?: R;
  prefix?: string;
  themes?: string[];
  config?: R;
}
function project(files: Record<string, string>, o: Options = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "refract-unknown-"));
  dirs.push(dir);
  const put = (f: string, text: string): void => (mkdirSync(dirname(join(dir, f)), { recursive: true }), writeFileSync(join(dir, f), text));
  put("package.json", JSON.stringify({ name: "app", private: true, type: "module" }));
  put("theme.json", JSON.stringify(o.theme ?? THEME));
  put("refract.config.json", JSON.stringify({ themes: o.themes ?? ["./theme.json"], adapters: ["css"], prefix: o.prefix ?? "x", ...o.config }));
  for (const [f, text] of Object.entries(files)) put(f, text);
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(join(PKG), join(dir, "node_modules", "@refractkit", "core"), "dir");
  symlinkSync(join(PKG, "..", "refract-css"), join(dir, "node_modules", "@refractkit", "css"), "dir");
  return dir;
}
const run = async (files: Record<string, string>, o: Options = {}) => {
  const dir = project(files, o);
  const r = await build({ cwd: dir });
  return { dir, r, got: r.messages.filter((m) => m.code === "value.utility-class-unknown") };
};
const reported = async (files: Record<string, string>, o: Options = {}) => (await run(files, o)).got;
/** Each name reported with its fix. */
const fixes = async (text: string, o: Options = {}, file = "src/A.tsx"): Promise<string[]> => (await reported({ [file]: text }, o)).flatMap((m) => m.names!.map((x) => `${x.name} = ${x.fix}`));

/** Does what a fix says to the theme or to the file. */
function follow(fix: string, name: string, theme: R, text: string): { theme: R; text: string; cls: string } {
  const t = structuredClone(theme);
  let file = text;
  let cls = name;
  const written = /^write "([^"]+)"(?:$|, .*: a spacing class)/.exec(fix);
  if (written !== null) {
    cls = written[1]!;
    file = text.split(name).join(cls);
  } else {
    const rest = fix.replace(/ in the theme [\w-]+$/, "");
    const value = (source: string): R => new Function(`return (${source})`)() as R;
    const whole = /^write utilities: (\{.*\}) in place of utilities: true$/.exec(rest);
    const family = /^write utilities\.(\w+) as (\{.*\}) in place of true$/.exec(rest);
    if (whole !== null) t["utilities"] = value(whole[1]!);
    else if (family !== null) t["utilities"][family[1]!] = value(family[2]!);
    else
    for (const step of rest.split(/ and (?=add |remove )/)) {
      const add = /^add "([^"]+)" to utilities\.(\w+)\.([\w.]+)$/.exec(step);
      const remove = /^remove (.+) from utilities\.(\w+)\.exclude$/.exec(step);
      expect(add ?? remove, step).not.toBeNull();
      if (add !== null) {
        const [, word, family, path] = add;
        if (t["utilities"][family!] === true) t["utilities"][family!] = {};
        const keys = path!.split(".");
        let at = t["utilities"][family!];
        for (const k of keys.slice(0, -1)) at = at[k] ??= {};
        const last = keys[keys.length - 1]!;
        at[last] = [...(at[last] ?? []), word];
      } else {
        const words = [...remove![1]!.matchAll(/"([^"]+)"/g)].map((x) => x[1]);
        const f = t["utilities"][remove![2]!];
        f.exclude = f.exclude.filter((x: string) => !words.includes(x));
      }
    }
  }
  return { theme: t, text: file, cls };
}
/** `name` is reported with `fix`; following it builds with no message and the class is in the CSS. */
async function followed(name: string, fix: string, theme: R = THEME): Promise<void> {
  const text = `export const c = <p className="${name}" />;`;
  expect(await fixes(text, { theme }), name).toEqual([`${name} = ${fix}`]);
  const next = follow(fix, name, theme, text);
  const after = await run({ "src/A.tsx": next.text }, { theme: next.theme });
  expect(after.r.messages.filter((m) => m.level !== "note"), `${name} after: ${fix}`).toEqual([]);
  expect(readFileSync(join(after.dir, "refract", "theme.css"), "utf8"), next.cls).toContain(`.${next.cls.replace(/[^\w-]/g, "\\$&")}`);
}

describe("each fix, followed", () => {
  it("another order of the prefixes, and a typo", async () => {
    const both = themed({ spacing: { at: ["md"] }, colors: { states: ["hover"], at: ["md"] } });
    await followed("x-hover:md:bg-ink", `write "x-md:hover:bg-ink"`, both);
    await followed("x-p-smm", `write "x-p-sm"`);
    await followed("x-bg-bran", `write "x-bg-brand"`);
    await followed("x-hovr:bg-ink", `write "x-hover:bg-ink"`);
  });
  it("a prefix the family does not list, of every kind, spelled as the theme writes it", async () => {
    await followed("x-hover:p-lg", `add "hover" to utilities.spacing.states`);
    await followed("x-focus-visible:p-lg", `add "focusVisible" to utilities.spacing.states`);
    await followed("x-first:p-sm", `add "first" to utilities.spacing.states`);
    await followed("x-group-focus-visible:bg-ink", `add "group-focusVisible" to utilities.colors.states`);
    await followed("x-data-state=open:p-sm", `add "data-state=open" to utilities.spacing.states`);
    await followed("x-aria-busy:p-sm", `add "aria-busy" to utilities.spacing.states`);
    await followed("x-lg:p-sm", `add "lg" to utilities.spacing.at`);
    await followed("x-@card/md:p-sm", `add "card/md" to utilities.spacing.containers`);
    await followed("x-print:p-sm", `add "print" to utilities.spacing.env`);
    await followed("x-rtl:p-sm", `add "rtl" to utilities.spacing.env`);
    await followed("x-reduced-motion:bg-ink", `add "reduced-motion" to utilities.colors.env`);
    await followed("x-dark:bg-ink", `add "dark" to utilities.colors.modes`);
    await followed("x-compact:p-sm", `add "compact" to utilities.spacing.modes`);
    await followed("x-hover:md:p-lg", `write "x-md:hover:p-lg"`, themed({ spacing: { at: ["md"], states: ["hover"] } }));
    await followed("x-md:hover:p-lg", `add "hover" to utilities.spacing.states`);
    await followed("x-md:hover:text-ink", `add "md" to utilities.colors.at`);
    await followed("x-hover:p-lg", `write utilities: { spacing: { states: ["hover"] }, colors: { include: { properties: ["bg", "text", "border"] }, states: ["hover", "focusVisible"] } } in place of utilities: true`, themed(true));
    await followed("x-hover:p-lg", `write utilities.spacing as { states: ["hover"] } in place of true`, themed({ spacing: true, colors: true }));
    await followed("x-md:hover:bg-ink", `write utilities.colors as { at: ["md"], states: ["hover"] } in place of true`, themed({ colors: true }));
  });
  it("a class of scroll or borderColors, which no theme lists by itself", async () => {
    expect(await fixes(`<p className="x-scroll-mt-md x-border-t-ink" />`, { theme: themed({ spacing: true, borders: true }) })).toEqual([`x-border-t-ink = add "borderColors": true to utilities`, `x-scroll-mt-md = add "scroll": true to utilities`]);
    expect(await fixes(`<p className="x-scroll-mt-md" />`, { theme: themed(true) })).toEqual([`x-scroll-mt-md = write "utilities": { "spacing": true, "colors": { "include": { "properties": ["bg", "text", "border"] }, "states": ["hover", "focusVisible"] }, "scroll": true } in place of "utilities": true`]);
    // listed, the class is made
    expect(await fixes(`<p className="x-scroll-mt-md x-border-t-ink" />`, { theme: themed({ scroll: true, borderColors: true }) })).toEqual([]);
  });
  it("in a child theme: the family alone, with the parent's list whole", async () => {
    const over = async (name: string, utilities: unknown, own: R = {}): Promise<string[]> =>
      (await reported({ "src/A.tsx": `<p className="${name}" />`, "parent.json": JSON.stringify(themed(utilities)) }, { theme: { format: 2, extends: "./parent.json", ...own } })).flatMap((m) => m.names!.map((x) => `${x.name} = ${x.fix}`));
    expect(await over("x-hover:p-lg", true)).toEqual([`x-hover:p-lg = write utilities: { spacing: { states: ["hover"] } }`]);
    expect(await over("x-active:bg-ink", true, { utilities: { keep: ["p-sm"] } })).toEqual([`x-active:bg-ink = write utilities.colors as { states: ["hover", "focusVisible", "active"] }`]);
    expect(await over("x-active:bg-ink", true, { utilities: { colors: { states: ["hover"] } } })).toEqual([`x-active:bg-ink = add "active" to utilities.colors.states`]);
    expect(await over("x-text-ink", { colors: { include: { properties: ["bg"] } } })).toEqual([`x-text-ink = write utilities: { colors: { include: { properties: ["bg", "text"] } } }`]);
  });
  it("in a child theme: one fix for all a family misses, which keeps what the child has; followed, every name is a class", async () => {
    const starter = { include: { properties: ["bg", "text", "border"] }, states: ["hover", "focusVisible"] };
    for (const [parent, own, names, fix] of [
      [true, { colors: true, radii: true }, "x-hover:bg-ink x-active:bg-ink x-fill-ink", `write utilities.colors as { states: ["hover", "active"], include: null } in place of true`],
      [true, { colors: { at: ["md"] }, radii: true }, "x-active:bg-ink x-dark:bg-ink x-md:bg-ink", `write utilities.colors as { states: ["hover", "focusVisible", "active"], at: ["md"], modes: ["dark"] }`],
      [true, true, "x-active:bg-ink x-hover:p-sm", undefined],
      [{ colors: { exclude: ["rare"], include: ["ink"] } }, { spacing: true }, "x-bg-rare x-bg-brand", `write utilities.colors as { include: { tokens: ["ink", "colors.rare", "colors.brand"] }, exclude: null }`],
      [{ colors: { ...starter, modes: ["dark"] }, radii: true }, true, "x-dark:bg-ink", `write utilities: { spacing: true, radii: null } in place of utilities: true`],
      [{ colors: { ...starter, modes: ["dark"] }, spacing: true }, true, "x-dark:bg-ink", "remove utilities: true, so the parent theme's holds"],
      [{ colors: { states: ["hover"] } }, { colors: true, radii: true }, "x-hover:bg-ink", "remove utilities.colors: true, so the parent theme's holds"],
    ] as [unknown, unknown, string, string | undefined][]) {
      const files = { "src/A.tsx": `<p className="${names}" />`, "parent.json": JSON.stringify(themed(parent)) };
      const child = (utilities: unknown): R => ({ format: 2, extends: "./parent.json", utilities });
      const [m] = await reported(files, { theme: child(own) });
      if (fix === undefined) {
        expect(m!.names!.map((x) => x.fix)).toEqual([`write utilities: { colors: { states: ["hover", "focusVisible", "active"] } } in place of utilities: true`, `write utilities: { spacing: { states: ["hover"] } } in place of utilities: true`]);
        continue;
      }
      expect([...new Set(m!.names!.map((x) => x.fix))]).toEqual([fix]);
      const gone = fix.startsWith("remove");
      const value = gone ? "undefined" : /(?:as|write utilities:) (\{.*\})(?: in place|$)/.exec(fix)![1]!;
      const written = new Function(`return ${value}`)() as R;
      const after = await run(files, { theme: child(/^(?:write|remove) utilities:/.test(fix) ? written : { ...(own as R), colors: written }) });
      expect(after.r.messages.filter((x) => x.level !== "note"), fix).toEqual([]);
      const sheet = readFileSync(join(after.dir, "refract", "theme.css"), "utf8");
      for (const n of names.split(" ")) expect(sheet, n).toContain(`.${n.replace(/[^\w-]/g, "\\$&")}`);
    }
  });
  it("a spacing class with no size: the sizes to write", async () => {
    await followed("x-p", `write "x-p-sm", "x-p-md" or "x-p-lg": a spacing class names its size`);
    expect(await fixes(`<p className="x-gap-x x--m x-md:p x-bg" />`)).toEqual([
      `x--m = write "x--m-sm", "x--m-md" or "x--m-lg": a spacing class names its size`,
      `x-gap-x = write "x-gap-x-sm", "x-gap-x-md" or "x-gap-x-lg": a spacing class names its size`,
      `x-md:p = write "x-md:p-sm", "x-md:p-md" or "x-md:p-lg": a spacing class names its size`,
    ]);
  });
  it("a token that include or exclude leaves out", async () => {
    await followed("x-bg-rare", `remove "rare" from utilities.colors.exclude`);
    await followed("x-bg-rare", `add "colors.rare" to utilities.colors.include`, themed({ colors: { include: ["ink"] } }));
    await followed("x-bg-rare", `remove "rare" from utilities.colors.exclude and add "colors.rare" to utilities.colors.include`, themed({ colors: { include: ["ink"], exclude: ["rare"] } }));
    await followed("x-bg-rare", `add "colors.rare" to utilities.colors.include.tokens`, themed({ colors: { include: { tokens: ["ink"] } } }));
    await followed("x-text-ink", `add "text" to utilities.colors.include.properties`, themed({ colors: { include: { properties: ["bg"] } } }));
  });
  it("a property that include.properties leaves out: written as the theme file takes it, never as a short with a dash", async () => {
    const more = { layout: { spacing: { md: 16 }, sizes: { md: 200 } }, borders: { width: { md: 2 }, radius: { md: 6 } }, effects: { blur: { md: 4 }, shadow: { md: { offsetY: 1, blur: 2, color: "transparent" } } } };
    for (const [family, has, name, property] of [
      ["spacing", "p", "gap-x-md", "columnGap"],
      ["radii", "rounded", "rounded-t-md", "borderTopLeftRadius"],
      ["borders", "border", "border-b-md", "borderBottomWidth"],
      ["borderColors", "borderTopColor", "border-b-ink", "borderBottomColor"],
      ["shadows", "shadow", "drop-shadow-md", "filter"],
      ["filters", "blur", "backdrop-blur-md", "backdropFilter"],
      ["sizing", "w", "min-w-md", "minWidth"],
      ["layout", "top", "inset-x-md", "insetInline"],
      ["scroll", "scrollMargin", "scroll-mt-md", "scrollMarginTop"],
    ] as const)
      await followed(`x-${name}`, `add "${property}" to utilities.${family}.include.properties`, themed({ [family]: { include: { properties: [has] } } }, more));
  });
  it("a property there that is none is a warning with the nearest ones", async () => {
    const warned = async (family: string, name: string): Promise<string[]> => (await run({}, { theme: themed({ [family]: { include: { properties: [name] } } }) })).r.messages.filter((m) => m.level === "warning").map((m) => `${m.code} ${m.path}: ${m.problem} / ${m.fix}`);
    const none = (family: string, name: string, fix: string): string[] => [`value.utility-keep-unknown utilities.${family}.include.properties[0]: "${name}" is no property a utility sets / ${fix}`];
    expect(await warned("borderColors", "borderB")).toEqual(none("borderColors", "borderB", 'write "borderBottomColor"'));
    expect(await warned("borders", "borderB")).toEqual(none("borders", "borderB", 'write "borderBottomWidth"'));
    expect(await warned("spacing", "paddingTpo")).toEqual(none("spacing", "paddingTpo", 'write "paddingTop"'));
    expect(await warned("radii", "borderTop")).toEqual(none("radii", "borderTop", 'write one of "borderTopLeftRadius", "borderTopRightRadius"'));
    expect((await warned("spacing", "gridArea"))[0]).toContain('write one of "columnGap", "gap", ');
    for (const name of ["borderBottomColor", "bg", "backgroundColor"]) expect(await warned("colors", name), name).toEqual([]);
  });
  it("the object a fix writes for utilities: true makes the classes true does", async () => {
    const classes = async (utilities: unknown) => {
      const { dir } = await run({}, { theme: themed(utilities) });
      return [...new Set(readFileSync(join(dir, "refract", "theme.css"), "utf8").match(/\.x-(?:\\.|[\w-])+/g))].sort();
    };
    expect(await classes({ spacing: {}, colors: { include: { properties: ["bg", "text", "border"] }, states: ["hover", "focusVisible"] } })).toEqual(await classes(true));
  });
  it("a name built from parts: written whole, kept, or defined", async () => {
    const fix = `x-p- = a name built from parts is not found: write the names whole, or list them in utilities.keep without the theme prefix, as "p-sm"`;
    for (const text of ['<p className={"x-p-" + size} />', "<p className={`x-p-${size}`} />", "cx(`x-p-${size}`)"]) expect(await fixes(text), text).toEqual([fix]);
    expect(await fixes(`const sizes = ["x-p-sm", "x-p-md"]; cn(\`x-p-\${size}\`)`)).toEqual([]);
    expect(await reported({ "src/A.tsx": `cn("x-p-" + size)`, "src/B.tsx": `"x-p-md"` })).toEqual([]);
    expect(await reported({ "src/A.tsx": `cn("x-p-" + size)`, "src/a.css": `.x-p-own { margin: 0 }` })).toEqual([]);
    expect(await reported({ "src/A.tsx": `cn("x-p-" + size)` }, { theme: themed({ ...THEME.utilities, keep: ["p-lg"] }) })).toEqual([]);
    expect(await fixes(`cn("x-bg-" + tone)`, { theme: themed({ ...THEME.utilities, keep: ["p-lg"] }) })).toHaveLength(1);
    // the name the fix gives is one `keep` takes
    const kept = await run({ "src/A.tsx": `cn("x-p-" + size)` }, { theme: themed({ ...THEME.utilities, keep: ["p-sm"] }) });
    expect(kept.r.messages.filter((m) => m.level !== "note")).toEqual([]);
  });
  it("a typo of more than one class names up to three; a capital letter names its lower-case class", async () => {
    expect(await fixes(`<p className="x-p-smd x-p-ms x-P-sm x-bg-Ink" />`)).toEqual([`x-P-sm = write "x-p-sm"`, `x-bg-Ink = write "x-bg-ink"`, `x-p-ms = write "x-p-sm" or "x-p-md"`, `x-p-smd = write "x-p-sm" or "x-p-md"`].sort((a, b) => (a.split(" ")[0]! < b.split(" ")[0]! ? -1 : 1)));
    for (const name of ["x-p-sm", "x-p-md"]) await run({ "src/A.tsx": `<p className="${name}" />` }).then(({ got }) => expect(got).toEqual([]));
  });
});

describe("what is not reported", () => {
  it("only what stands where a class does", async () => {
    const reportedFix = [`x-p-smm = write "x-p-sm"`];
    const places = [
      `<p className="x-p-smm" />`,
      `<p class='x-p-smm'>a</p>`,
      `<p className={on ? "x-p-smm" : ""} />`,
      `<p className={\`a \${on ? "x-p-smm" : ""}\`} />`,
      `<div :class="['x-p-smm', { 'y': on }]">`,
      `<p class:list={["x-p-smm", { y: on }]}>it's</p>`,
      `<p [class]="'x-p-smm'" />`,
      `<p>Don't</p><p className="x-p-smm" title='a'>`,
      `h("p", { class: "x-p-smm" })`,
      `el.className = "x-p-smm";`,
      `clsx("x-p-smm")`,
      `cn(a(), "x-p-smm")`,
      `cx({ "x-p-smm": on })`,
      `classnames(["x-p-smm"])`,
      `classNames("x-p-smm")`,
      `twMerge(a, "x-p-smm")`,
      `twJoin("x-p-smm")`,
      `cva("y", { variants: { size: { lg: "x-p-smm" } } })`,
      `tv({ base: "x-p-smm" })`,
      `el.classList.add("x-p-smm")`,
      `el.classList.remove("x-p-smm")`,
      `el.classList.toggle("x-p-smm")`,
      `el.classList.replace("y", "x-p-smm")`,
      `el.classList.contains("x-p-smm")`,
      `el.innerHTML = '<p class="x-p-smm">';`,
      `.y { @apply x-p-smm; }`,
    ];
    for (const text of places) expect(await fixes(text), text).toEqual(reportedFix);
    const elsewhere = [
      `const a = "x-p-smm";`,
      `const c = \`x-p-\${size}\`; const d = "x-p-" + size;`,
      `<p>Write x-p-smm here, it's "x-p-smm"</p>`,
      `<p>Don't write x-p-smm here, it's wrong</p>`,
      `<code>x-p-smm</code>`,
      `document.querySelector("x-p-smm"); el.closest('.x-p-smm'); el.matches("[class='x-p-smm']")`,
      `throw new Error("x-p-smm"); t("x-p-smm"); localStorage.getItem("x-p-smm")`,
      `<p id="x-p-smm" data-testid="x-p-smm" aria-label="x-p-smm" />`,
      `cn(a); const b = "x-p-smm";`,
      `it("x-p-smm", () => expect(el).toHaveClass("x-p-smm"));`,
      `export default { argTypes: { pad: { options: ["x-p-smm"] } } }`,
    ];
    for (const text of elsewhere) expect(await fixes(text), text).toEqual([]);
  });
  it("a name that is not clearly a utility of the theme with a fix that works", async () => {
    const quiet = [
      `<p className="x-p-sm x-md:p-lg x-hover:text-brand x-button x-panel x-page x-flexx x-text-editor x-bg-image x-text--large x-p-header x-text-icon x-p--x x-text-field x-w-sm x-p-auto x-gap-px x-p-none x-text--lg x--p-sm x-text__lg" />`,
      // two of one kind can't stack, a range has no way to be listed, a mode value is written one way
      `<p className="x-md:lg:p-sm x-roomy:compact:p-sm x-max-md:p-sm x-only-md:p-sm x-theme=dark:bg-ink x-md-to-lg:p-sm x-aria-pressed:p-sm x-first-child:p-sm" />`,
      `// <p className="x-p-smm" />\n/* cn("x-bg-bran") */\n<!-- class="x-p-smm" -->\nconst a = cn("--x-p-smm var(--x-p-smm) @acme/x-p-smm x_p-md");`,
      `cn("x-p-sm:hover")`,
      `<p className="x-p-own x-p-smm" />; const css = \`.x-p-own { margin: 0 } .x-p-smm {}\``,
    ];
    for (const text of quiet) expect(await fixes(text), text).toEqual([]);
    expect(await reported({ "README.md": "`x-p-smm`", "data.json": `{ "class": "x-p-smm" }`, "src/a.css": `/* x-p-smm */` })).toEqual([]);
    expect(await reported({ "src/A.tsx": `<p className="x-p-smm" />` }, { theme: themed(undefined) })).toEqual([]);
  });
  it("classes a stylesheet nests under one of its own", async () => {
    const scss = `.x-text { &-muted { color: gray } } .x-bg { .y { &_hero { } } }`;
    expect(await reported({ "src/a.scss": scss, "src/A.tsx": `<p className="x-text-inx x-text-muted x-bg-inx x-bg_hero" />` })).toEqual([]);
    expect(await reported({ "src/A.tsx": `<p className="x-text-inx" />` })).toHaveLength(1);
  });
  it("a step of a scale or a number no token has, in a class position only; numbers and steps are never a typo of each other", async () => {
    const none = "no token or keyword has that name: write a class of the theme (refract check --list=utilities lists them)";
    expect(await fixes(`<p className="x-p-xxl x-p-2xl x-p-none x-p-4 x-p-1.5" />`)).toEqual(["x-p-xxl", "x-p-2xl", "x-p-4", "x-p-1.5"].sort().map((n) => `${n} = ${none}`));
    expect(await fixes(`const a = "x-p-xxl x-p-4 x-p-m";`)).toEqual([]);
    expect(await fixes(`cn("x-p-xxl")`)).toHaveLength(1);
  });
  it("several themes: the classes of all of them", async () => {
    const other = { ...THEME, components: { tag: { css: { color: { ref: "colors.ink" } } } }, layout: { spacing: { huge: 64 } } };
    const got = await reported({ "other.json": JSON.stringify(other), "src/A.tsx": `<p className="x-p-sm x-p-huge x-tag x-p-smm" />` }, { themes: ["./theme.json", "./other.json"] });
    expect(got.flatMap((m) => m.names!.map((n) => n.name))).toEqual(["x-p-smm"]);
  });
});

describe("a class of a family the theme does not list", () => {
  const SIZED = { layout: { ...THEME.layout, sizes: { lg: 640 } }, borders: { radius: { md: 8 } } };
  const app = `<p className="x-w-lg x-rounded-md x-hover:h-lg" />`;
  it("one message a family, whatever the number of its classes and files, with the line to add; followed, each is a class", async () => {
    const theme = themed(THEME.utilities, SIZED);
    const got = await reported({ "src/A.tsx": `<p className="x-w-lg x-rounded-md" />`, "src/B.tsx": `\n<p className="x-h-lg x-w-lg x-w-full" />` }, { theme });
    expect(got.map((m) => [m.file, m.line, m.problem, m.fix])).toEqual([
      ["src/A.tsx", 1, `the utilities of theme.json don't list the family radii, so this class does nothing: "x-rounded-md" (src/A.tsx:1)`, `add "radii": true to utilities`],
      ["src/A.tsx", 1, `the utilities of theme.json don't list the family sizing, so these classes do nothing: "x-w-lg" (src/A.tsx:1), "x-h-lg" (src/B.tsx:2), "x-w-full" (src/B.tsx:2)`, `add "sizing": true to utilities`],
    ]);
    expect(got[1]!.names).toContainEqual({ name: "x-h-lg", line: 2, fix: `add "sizing": true to utilities`, file: "src/B.tsx" });
    const many = Array.from({ length: 12 }, (_, i) => `x-w-s${String.fromCharCode(97 + i)}`);
    const sizes = Object.fromEntries(many.map((n, i) => [n.slice(4), 100 + i]));
    expect((await reported({ "src/A.tsx": `<p className="${many.join(" ")}" />` }, { theme: themed(THEME.utilities, { layout: { ...THEME.layout, sizes } }) }))[0]!.problem).toMatch(/"x-w-sj" \(src\/A\.tsx:1\) and 2 more$/);
  });
  it.each([
    ["true", true, `write "utilities": { "spacing": true, "colors": { "include": { "properties": ["bg", "text", "border"] }, "states": ["hover", "focusVisible"] }, "radii": true, "sizing": { "states": ["hover"] } } in place of "utilities": true`],
    ["lists of its own", { spacing: true }, undefined],
    ["none", undefined, `write "utilities": { "radii": true, "sizing": { "states": ["hover"] } }`],
  ])("utilities: %s", async (_, utilities, fix) => {
    const theme = themed(utilities, SIZED);
    if (utilities === undefined) delete (theme as R)["utilities"];
    const got = await reported({ "src/A.tsx": app }, { theme });
    expect(got.map((m) => m.fix)).toEqual(fix === undefined ? [`add "radii": true to utilities`, `add "sizing": { "states": ["hover"] } to utilities`] : [fix, fix]);
    const value = fix === undefined ? { spacing: true, radii: true, sizing: { states: ["hover"] } } : (JSON.parse(/"utilities": (\{.*\})(?: in place|$)/.exec(fix)![1]!) as R);
    const after = await run({ "src/A.tsx": app }, { theme: themed(value, SIZED) });
    expect(after.r.messages.filter((m) => m.level !== "note")).toEqual([]);
    const sheet = readFileSync(join(after.dir, "refract", "theme.css"), "utf8");
    for (const c of [".x-w-lg", ".x-rounded-md", ".x-hover\\:h-lg"]) expect(sheet).toContain(c);
  });
  it("in a child theme, what adds to the parent's; followed, the parent's classes stay", async () => {
    for (const [own, fix, next] of [
      [undefined, `write "utilities": { "sizing": true }`, { sizing: true }],
      [{ keep: ["p-sm"] }, `add "sizing": true to utilities`, { keep: ["p-sm"], sizing: true }],
      [true, `write "utilities": { "sizing": true } in place of "utilities": true`, { sizing: true }],
    ] as const) {
      const files = { "src/A.tsx": `<p className="x-w-lg x-p-sm x-hover:bg-ink" />`, "parent.json": JSON.stringify(themed(true, SIZED)) };
      const child = (utilities: unknown): R => ({ format: 2, extends: "./parent.json", ...(utilities !== undefined && { utilities }) });
      expect((await reported(files, { theme: child(own) })).map((m) => m.fix)).toEqual([fix]);
      const after = await run(files, { theme: child(next) });
      expect(after.r.messages.filter((m) => m.level !== "note")).toEqual([]);
      const sheet = readFileSync(join(after.dir, "refract", "theme.css"), "utf8");
      for (const c of [".x-w-lg", ".x-p-sm", ".x-hover\\:bg-ink"]) expect(sheet).toContain(c);
    }
  });
  it("quiet: a component's or a part's class, a class the app defines, no prefix, a name outside a class position, and prefixes that never stand together", async () => {
    const theme = themed(THEME.utilities, { ...SIZED, components: { flex: { css: { color: "red" } }, w: { parts: { root: { css: { color: "red" } }, full: { css: { color: "red" } } } } } });
    expect(await reported({ "src/A.tsx": `<p className="x-flex x-w-full x-w-lg x-md:lg:h-lg" />; const a = "x-h-lg";`, "src/a.css": ".x-w-lg { color: red }" }, { theme })).toEqual([]);
    for (const t of [themed(THEME.utilities, SIZED), themed(undefined, SIZED)]) expect(await reported({ "src/A.tsx": `import "@refract-theme/theme.css"; <p className="w-lg flex rounded-md md:w-full" />` }, { prefix: "", theme: t })).toEqual([]);
  });
  it("a child's utilities: null is replaced by what the names need, once, and nothing of the parent's comes back", async () => {
    const files = { "src/A.tsx": `<p className="x-button x-w-lg x-items-center x-flex x-hidden" />`, "parent.json": JSON.stringify(themed(true, SIZED)) };
    const child = (utilities: unknown): R => ({ format: 2, extends: "./parent.json", utilities });
    const fix = `write "utilities": { "layout": true, "sizing": true, "spacing": null, "colors": null } in place of "utilities": null`;
    expect((await reported(files, { theme: child(null) })).map((m) => m.fix)).toEqual([fix, fix]);
    const after = await run(files, { theme: child({ layout: true, sizing: true, spacing: null, colors: null }) });
    expect(after.r.messages.filter((m) => m.level !== "note")).toEqual([]);
  });
  it("a theme in code gets the fix as code, and its own file's name", async () => {
    const files = { "src/A.tsx": `<p className="x-hover:w-lg" />`, "ui/theme.js": `export default ${JSON.stringify(themed(true, SIZED))};` };
    const [m] = await reported(files, { themes: ["./ui/theme.js"] });
    expect(m!.problem).toBe(`the utilities of ui/theme.js don't list the family sizing, so this class does nothing: "x-hover:w-lg" (src/A.tsx:1)`);
    expect(m!.fix).toBe(`write utilities: { spacing: true, colors: { include: { properties: ["bg", "text", "border"] }, states: ["hover", "focusVisible"] }, sizing: { states: ["hover"] } } in place of utilities: true`);
  });
  it("a single word is as likely the app's own class, so only a longer name or one with a prefix is said, whatever the theme lists", async () => {
    const { utilities: _, ...none } = themed(undefined, SIZED);
    expect(await fixes(`<p className="x-flex x-hidden x-page x-text-editor x-p-smm" />`, { theme: none })).toEqual([]);
    expect(await fixes(`<p className="x-flex x-items-center" />`, { theme: none })).toEqual([`x-items-center = write "utilities": { "layout": true }`]);
    expect(await fixes(`<p className="x-md:flex" />`, { theme: none })).toEqual([`x-md:flex = write "utilities": { "layout": { "at": ["md"] } }`]);
    expect(await fixes(`<p className="x-flex x-hidden x-grid" />`)).toEqual([]);
    expect(await fixes(`<p className="x-flex x-items-center" />`)).toEqual([`x-items-center = add "layout": true to utilities`]);
  });
});

describe("the message", () => {
  it("one a file for every file, names in line order, the first line listed, all of them in the data", async () => {
    const same = `<p className="x-p-smm" />`;
    const got = await reported({ "src/a.tsx": same, "src/b.tsx": same, "src/c.tsx": same });
    expect(got.map((m) => m.file)).toEqual(["src/a.tsx", "src/b.tsx", "src/c.tsx"]);
    const names = Array.from({ length: 12 }, (_, i) => `x-p-${i + 1}`);
    const many = await reported({ "src/A.tsx": `\n<p className="${names.join(" ")}" />\n<p className="x-p-smm" />` });
    expect([many[0]!.line, many[0]!.names!.length, many[0]!.names![12]]).toEqual([2, 13, { name: "x-p-smm", line: 3, fix: `write "x-p-sm"` }]);
    expect(many[0]!.problem).toContain("and 3 more");
    const two = await reported({ "src/A.tsx": `const a = x;\n\n<p id="x-bg-bran" />\n<p className="x-p-smm" />\n<p className="x-bg-bran" />` });
    expect(two[0]!.names!.map((n) => [n.name, n.line])).toEqual([["x-p-smm", 4], ["x-bg-bran", 5]]);
    expect(two[0]!.line).toBe(4);
    // names with one fix are said together
    const one = await reported({ "src/A.tsx": `<p className="x-md:bg-ink x-dark:bg-ink x-p-smm" />` }, { theme: themed({ spacing: true, colors: {} }) });
    expect(one[0]!.fix).toBe(`x-dark:bg-ink, x-md:bg-ink: add "md" to utilities.colors.at and add "dark" to utilities.colors.modes; x-p-smm: write "x-p-sm"`);
  });
  it("is found beside long class lists, in a template over lines, after comment marks inside strings, and beside components with short names", async () => {
    const long = Array.from({ length: 80 }, () => "x-p-sm x-bg-ink").join(" ");
    for (const text of [`<p className="${long} x-p-smm" />`, `<p className={cx(a, "${long}", "x-p-smm")} />`, "cn(`\n  x-p-sm\n  x-p-smm\n`)", `<p className="\n x-p-smm\n" />`, `const u = "http://x/*y"; cn("x-p-smm"); const d = "*/";`, `const u = "//"; cn('x-p-smm')`, `<p>see (below</p>)\n<p className={"x-p-smm"} />`])
      expect(await fixes(text), text).toEqual([`x-p-smm = write "x-p-sm"`]);
    const short = themed(THEME.utilities, { components: { p: { css: { color: { ref: "colors.ink" } } }, bg: { parts: { root: { css: { color: { ref: "colors.ink" } } }, label: { css: { color: { ref: "colors.ink" } } } } } } });
    expect(await fixes(`<p className="x-p x-bg x-bg-label x-p-smm x-bg-bran" />`, { theme: short })).toEqual([`x-bg-bran = write "x-bg-brand"`, `x-p-smm = write "x-p-sm"`].sort());
  });
  it("messages turns it off or makes it an error; --strict leaves it a warning", async () => {
    const files = { "src/A.tsx": `<p className="x-p-smm" />` };
    const level = async (messages: R) => (await run(files, { config: { messages } })).got.map((m) => m.level);
    expect(await level({ "value.utility-class-unknown": "off" })).toEqual([]);
    expect(await level({ "value.utility-class-unknown": "error" })).toEqual(["error"]);
    const dir = project(files);
    expect(spawnSync("node", [join(PKG, "dist", "cli", "bin.cjs"), "build", "--strict"], { cwd: dir }).status).toBe(0);
  });
});

describe("with no prefix", () => {
  const theme = themed(THEME.utilities);
  it("only a typo of a token's name of four letters or more, in a class position, when the files use the theme", async () => {
    const o = { prefix: "", theme };
    expect(await fixes(`<p className="p-sm bg-bran" />`, o)).toEqual([`bg-bran = write "bg-brand"`]);
    expect(await fixes(`<p className="p-sm p-smm bg-inx p-4 p-xxl gap-8 bg-red-500" />; const a = "bg-bran";`, o)).toEqual([]);
    expect(await fixes(`<p className="p-sm bg-Brand" />`, o)).toEqual([`bg-Brand = write "bg-brand"`]);
    expect(await fixes(`<p className="bg-bran" />`, o)).toEqual([]);
  });
  it("a class the files define is the app's, in a stylesheet with no class list too", async () => {
    const use = { "src/A.tsx": `<p className="p-sm bg-bran" />` };
    for (const sheet of [`.bg-bran { color: blue }`, `.bg { &-bran { color: blue } }`]) expect(await reported({ ...use, "src/a.scss": sheet }, { prefix: "", theme }), sheet).toEqual([]);
    expect(await reported(use, { prefix: "", theme })).toHaveLength(1);
  });
  // the names another utility framework writes (its v4 class list over its default theme), beside the starter theme
  const names = readFileSync(join(PKG, "test", "fixtures", "other-utility-classes.txt"), "utf8").trim().split("\n");
  const starter = { format: 2, extends: "@refractkit/starter", utilities: true };
  const beside = async (prefix: string) => {
    const lead = prefix === "" ? "" : `${prefix}-`;
    const files = { "src/A.tsx": `import "@refract-theme/theme.css";\n${names.map((n) => `<p className="${lead}${n}" />`).join("\n")}` };
    const dir = project(files, { prefix, theme: starter });
    symlinkSync(join(PKG, "..", "refract-starter"), join(dir, "node_modules", "@refractkit", "starter"), "dir");
    const r = await build({ cwd: dir });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    return r.messages.filter((m) => m.code === "value.utility-class-unknown").flatMap((m) => m.names!.map((x) => `${x.name} = ${x.fix}`)).sort();
  };
  it("nothing of another framework is reported", async () => {
    expect(names.length).toBeGreaterThan(2800);
    expect(await beside("")).toEqual([]);
  });
  // under a prefix of the theme's own, a name of theirs is a name of this theme's: what is said is that no token has a step or a number, or what to add to have a class of a token the theme has
  it("under a prefix of its own, the numbers no token has, two classes under a prefix and the families the starter set leaves out", async () => {
    const got = await beside("tw");
    const none = " = no token or keyword has that name: write a class of the theme (refract check --list=utilities lists them)";
    const numbers = got.filter((x) => x.endsWith(none)).map((x) => x.slice(0, -none.length));
    expect(numbers.filter((n) => !/-(?:\d+(?:\.\d+)?|\d*x*[sl]|md)$/.test(n))).toEqual([]);
    expect(numbers).toContain("tw-gap-4");
    const dark = `write utilities: { colors: { modes: ["dark"] } } in place of utilities: true`;
    const families = got.filter((x) => !x.endsWith(none) && !x.startsWith("tw-dark:"));
    expect(got.filter((x) => x.startsWith("tw-dark:"))).toEqual(["bg-black", "text-white"].map((c) => `tw-dark:${c} = ${dark}`));
    // one value that lists all of them, in every message
    expect([...new Set(families.map((x) => x.slice(x.indexOf(" = ") + 3)))]).toEqual([`write "utilities": { "borders": { "states": ["focus"] }, "interaction": true, "layout": { "at": ["md"] }, "motion": true, "radii": true, "shadows": true, "sizing": true, "typography": { "at": ["md", "sm"], "states": ["hover"] } } in place of "utilities": true`]);
    for (const name of ["tw-w-full", "tw-flex-col", "tw-rounded-lg", "tw-md:text-lg"]) expect(families.some((x) => x.startsWith(`${name} = `)), name).toBe(true);
  });
});

describe("check --list=utilities", () => {
  const cli = (dir: string, ...args: string[]): string => execFileSync("node", [join(PKG, "dist", "cli", "bin.cjs"), "check", ...args], { cwd: dir, encoding: "utf8" });
  it("a line a family and a line a property; the names one by one with a filter, each with its declaration", () => {
    const dir = project({ "src/A.tsx": `<p className="x-p-sm x-md:p-lg" />` });
    spawnSync("node", [join(PKG, "dist", "cli", "bin.cjs"), "build"], { cwd: dir });
    const text = cli(dir, "--list=utilities");
    expect(text).toMatch(/\n {2}spacing {2}\d+ classes, 2 used, \d+\.\d kB printed\n/);
    expect(text).toContain("\n    p-  sm md lg xl   under: md   2 used\n");
    expect(text).not.toContain("x-p-sm");
    const some = cli(dir, "--list=utilities", "p-");
    expect(some).toContain("\n    x-p-sm  padding: var(--x-spacing-sm)  used\n");
    expect(some).toContain("\n    x-md:p-md  padding: var(--x-spacing-md)\n");
    expect(some).not.toContain("x-bg-ink");
    expect(cli(dir, "--list=utilities", "nothing-")).toContain("no class starts with nothing-");
    // a filter that starts with a dash is written with the section; the negatives stand with their property
    for (const out of [cli(dir, "--list=utilities=-m-"), cli(dir, "--list=utilities", "m-")]) expect(out).toContain("\n    x--m-sm  margin: calc(");
    expect(cli(dir, "--list=utilities=-m-")).not.toContain("\n    x-m-sm  ");
    const names = [...some.matchAll(/^ {4}(x-p-\w+) /gm)].map((x) => x[1]);
    expect(names).toEqual(["x-p-sm", "x-p-md", "x-p-lg", "x-p-xl"]);
    expect(some).not.toMatch(/spacing {2}.*kB/);
    const list = (JSON.parse(cli(dir, "--list=utilities", "p-", "--json")) as R).result.list.themes[0].utilities;
    expect(list[0].classes).toContainEqual({ name: "x-p-sm", css: "padding: var(--x-spacing-sm)", used: true });
  });
});

describe("check --list=utilities, more", () => {
  const cli = (dir: string, ...args: string[]): string => execFileSync("node", [join(PKG, "dist", "cli", "bin.cjs"), "check", ...args], { cwd: dir, encoding: "utf8" });
  it("says which families the helpers carry override code for, with one place that caused each", () => {
    const line = (files: Record<string, string>, o: Options = {}): string => /override code in the component helpers: (.*)/.exec(cli(project(files, o), "--list=utilities"))?.[1] ?? "";
    const use = `"x-button"`;
    expect(line({ "src/A.tsx": `${use}; const a = { padding: 8 };` })).toBe("none, since no file overrides a property of a listed family");
    expect(line({ "src/A.tsx": `${use}; const a = { padding: 8 };`, "src/B.tsx": `button({}, { color: "ink", marginTop: "lg" })` })).toBe("spacing (src/B.tsx: marginTop, lg), colors (src/B.tsx: color, ink)");
    expect(line({ "src/A.tsx": `${use}; button({}, { gap: size })`, "src/B.vue": `<A size="sm" />` })).toBe("spacing (src/A.tsx: gap; src/B.vue: sm)");
    expect(line({ "src/A.tsx": `"x-button x-md:px-sm"; button({}, { paddingInline: s })` })).toBe("spacing (src/A.tsx: paddingInline)");
    expect(line({ "src/A.tsx": use }, { theme: themed({ ...THEME.utilities, keep: ["p-lg"] }) })).toBe("spacing (utilities.keep)");
    expect(line({ "src/A.tsx": use }, { config: { content: [] } })).toBe("every family, since every class prints");
    const { utilities: _, ...none } = THEME;
    expect(line({ "src/A.tsx": use }, { theme: none })).toBe("");
    const json = JSON.parse(cli(project({ "src/A.tsx": `${use}; button({}, { gap: "sm" })` }), "--list=utilities", "--json")) as R;
    expect(json.result.list.themes[0].overrides).toEqual({ families: [{ family: "spacing", cause: "src/A.tsx: gap, sm" }] });
  });
  it("lists and counts a stack a file writes", () => {
    const theme = themed({ spacing: { at: ["md"], states: ["hover"] } });
    const dir = project({ "src/A.tsx": `<p className="x-md:hover:p-sm x-p-sm" />` }, { theme });
    const text = cli(dir, "--list=utilities", "p-sm");
    expect(text).toContain("\n    x-md:hover:p-sm  padding: var(--x-spacing-sm)  used\n");
    expect(text).toMatch(/spacing {2}\d+ classes, 2 used/);
  });
  it("a line a property: a side, a corner and a scroll side each have their own, with the class of the base value", () => {
    const theme = themed({ borders: true, radii: true, scroll: true, layout: true }, { borders: { width: { base: 1, thin: 2 }, radius: { base: 4, md: 6 } } });
    const heads = cli(project({}, { theme }), "--list=utilities").split("\n").filter((l) => l.startsWith("    ")).map((l) => l.trim().split(/ {2,}/).slice(0, 2));
    const by = Object.fromEntries(heads);
    expect(heads).toHaveLength(Object.keys(by).length);
    for (const h of ["border-", "border-t-", "border-bs-", "rounded-", "rounded-s-", "rounded-ss-", "rounded-tl-", "scroll-m-", "scroll-mbs-", "inset-bs-", "basis-"]) expect(Object.keys(by), h).toContain(h);
    expect(by["border-t-"]).toContain("thin");
    expect(by["border-"]).toBe("dashed dotted none solid thin");
    expect(by["rounded-"]).toBe("md full none");
  });
  it("cuts a long line and says how many are left out", () => {
    const colors = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`tone${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`, "#123456"]));
    const text = cli(project({}, { theme: themed({ colors: true }, { colors: { ...colors, ink: "#000" } }) }), "--list=utilities");
    const line = text.split("\n").find((l) => l.startsWith("    bg-"))!;
    expect(line).toMatch(/ and \d+ more/);
    expect(line.length).toBeLessThanOrEqual(170);
  });
});

describe("cost", () => {
  it("reads a file as often for ten names as for one", async () => {
    const reads = async (names: string): Promise<number> => {
      const dir = project({ "src/A.tsx": `<p className="${names}" />` });
      const counter = join(dir, "count.cjs");
      writeFileSync(counter, `const fs = require("node:fs"); const read = fs.readFileSync; let n = 0; fs.readFileSync = function (f, ...a) { if (String(f).endsWith("A.tsx")) n++; return read.call(this, f, ...a); }; require("node:module").syncBuiltinESMExports(); process.on("exit", () => fs.writeFileSync(${JSON.stringify(join(dir, "reads"))}, String(n)));`);
      execFileSync("node", ["--require", counter, join(PKG, "dist", "cli", "bin.cjs"), "build"], { cwd: dir, stdio: "ignore" });
      return Number(readFileSync(join(dir, "reads"), "utf8"));
    };
    const one = await reads("x-p-smm");
    expect(one).toBeGreaterThan(0);
    expect(await reads(Array.from({ length: 10 }, (_, i) => `x-p-${i + 1}`).join(" "))).toBe(one);
  });
});

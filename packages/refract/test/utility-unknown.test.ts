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
  const written = /^write "([^"]+)"$/.exec(fix);
  if (written !== null) {
    cls = written[1]!;
    file = text.split(name).join(cls);
  } else {
    let rest = fix.replace(/ in the theme [\w-]+$/, "");
    if (rest.startsWith("list the families in place of utilities: true, then ")) {
      rest = rest.slice("list the families in place of utilities: true, then ".length);
      t["utilities"] = { spacing: {}, colors: { states: ["hover", "focusVisible"] } };
    }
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
    await followed("x-hover:p-lg", `list the families in place of utilities: true, then add "hover" to utilities.spacing.states`, themed(true));
  });
  it("a token that include or exclude leaves out", async () => {
    await followed("x-bg-rare", `remove "rare" from utilities.colors.exclude`);
    await followed("x-bg-rare", `add "colors.rare" to utilities.colors.include`, themed({ colors: { include: ["ink"] } }));
    await followed("x-bg-rare", `remove "rare" from utilities.colors.exclude and add "colors.rare" to utilities.colors.include`, themed({ colors: { include: ["ink"], exclude: ["rare"] } }));
    await followed("x-bg-rare", `add "colors.rare" to utilities.colors.include.tokens`, themed({ colors: { include: { tokens: ["ink"] } } }));
    await followed("x-text-ink", `add "text" to utilities.colors.include.properties`, themed({ colors: { include: { properties: ["bg"] } } }));
  });
  it("a name built from parts: written whole, or kept", async () => {
    for (const text of ['const c = "x-p-" + size;', "const c = `x-p-${size}`;", "const c = cx(`x-p-${size}`);"]) expect(await fixes(text), text).toEqual(["x-p- = a name built from parts is not found: write the names whole, or list them in utilities.keep"]);
    expect(await fixes(`const sizes = ["x-p-sm", "x-p-md"]; const c = \`x-p-\${size}\``)).toEqual([]);
    expect(await reported({ "src/A.tsx": `const c = "x-p-" + size;`, "src/B.tsx": `"x-p-md"` })).toEqual([]);
    expect(await reported({ "src/A.tsx": `const c = "x-p-" + size;` }, { theme: themed({ ...THEME.utilities, keep: ["p-lg"] }) })).toEqual([]);
    expect(await fixes(`const c = "x-bg-" + tone;`, { theme: themed({ ...THEME.utilities, keep: ["p-lg"] }) })).toHaveLength(1);
  });
});

describe("what is not reported", () => {
  it("a name that is not clearly a utility of the theme with a fix that works", async () => {
    const quiet = [
      `<p className="x-p-sm x-md:p-lg x-hover:text-brand x-button x-panel x-page x-flexx x-text-editor x-bg-image x-text--large x-p-header x-text-icon x-p--x x-text-field x-w-sm x-p-auto x-gap-px x-p-none x-text--lg x--p-sm x-text__lg" />`,
      // two of one kind can't stack, a range has no way to be listed, a mode value is written one way
      `<p className="x-md:lg:p-sm x-roomy:compact:p-sm x-max-md:p-sm x-only-md:p-sm x-theme=dark:bg-ink x-md-to-lg:p-sm x-aria-pressed:p-sm x-first-child:p-sm" />`,
      `<p id="x-p-smm" data-testid="x-p-xxl" aria-labelledby="x-bg-bran" key={\`x-p-\${i}\`} />; import x from "x-bg-bran"; document.getElementById("x-p-" + n)`,
      `// x-p-smm\n/* x-bg-bran */\n<!-- x-p-smm -->\nconst a = "--x-p-smm var(--x-p-smm) @acme/x-p-smm x_p-md";`,
      `const queue = "x-text-job"; const s = "x-p-sm:hover"; const t = "x-p-xxl";`,
      `<p>Write x-p-smm here</p>`,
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
  });
  it("several themes: the classes of all of them", async () => {
    const other = { ...THEME, components: { tag: { css: { color: { ref: "colors.ink" } } } }, layout: { spacing: { huge: 64 } } };
    const got = await reported({ "other.json": JSON.stringify(other), "src/A.tsx": `<p className="x-p-sm x-p-huge x-tag x-p-smm" />` }, { themes: ["./theme.json", "./other.json"] });
    expect(got.flatMap((m) => m.names!.map((n) => n.name))).toEqual(["x-p-smm"]);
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
  });
  it("is found beside long class lists, in a template over lines, after comment marks inside strings, and beside components with short names", async () => {
    const long = Array.from({ length: 80 }, () => "x-p-sm x-bg-ink").join(" ");
    for (const text of [`<p className="${long} x-p-smm" />`, `<p className={cx(a, "${long}", "x-p-smm")} />`, "const c = `\n  x-p-sm\n  x-p-smm\n`;", `<p className="\n x-p-smm\n" />`, `const u = "http://x/*y"; const c = "x-p-smm"; const d = "*/";`, `const u = "//"; const c = 'x-p-smm';`, `el.innerHTML = '<p class="x-p-smm">';`, `<div :class="{ 'x-p-smm': on }" />`])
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
    expect(await fixes(`<p className="bg-bran" />`, o)).toEqual([]);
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
  it("under a prefix of its own, only the numbers no token has and two classes the starter set leaves out", async () => {
    const got = await beside("tw");
    const none = " = no token or keyword has that name: write a class of the theme (refract check --list=utilities lists them)";
    const numbers = got.filter((x) => x.endsWith(none)).map((x) => x.slice(0, -none.length));
    expect(numbers.filter((n) => !/-(?:\d+(?:\.\d+)?|\d*x*[sl]|md)$/.test(n))).toEqual([]);
    expect(numbers).toContain("tw-gap-4");
    expect(got.filter((x) => !x.endsWith(none))).toEqual(["bg-black", "text-white"].map((c) => `tw-dark:${c} = list the families in place of utilities: true, then add "dark" to utilities.colors.modes`));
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
    const list = (JSON.parse(cli(dir, "--list=utilities", "p-", "--json")) as R).result.list.themes[0].utilities;
    expect(list[0].classes).toContainEqual({ name: "x-p-sm", css: "padding: var(--x-spacing-sm)", used: true });
  });
});

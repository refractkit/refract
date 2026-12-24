// Step 253a: the six first-error probes of the 249 review (a-init t6 twice, t7 twice, t10 twice) through the CLI, `build` and `check`, from temp projects (the persona themes as theme.json).
// Temp projects under the OS temp dir; every one is removed afterwards.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const CSS_PKG = join(PKG, "..", "refract-css");
const FIX = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "unknown-variable");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const project = (css: string | undefined = undefined, extra: Record<string, unknown> = {}, more: Record<string, string> = {}): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-unk-"));
  made.push(dir);
  mkdirSync(join(dir, "src"), { recursive: true });
  copyFileSync(join(FIX, "theme.json"), join(dir, "theme.json"));
  if (css === undefined) copyFileSync(join(FIX, "src", "app.css"), join(dir, "src", "app.css"));
  else writeFileSync(join(dir, "src", "app.css"), css);
  writeFileSync(join(dir, "refract.config.json"), JSON.stringify({ adapters: [{ use: "css" }], ...extra }));
  writeFileSync(join(dir, "package.json"), '{"name":"app"}');
  writeFileSync(join(dir, "package-lock.json"), "");
  for (const [f, text] of Object.entries(more)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
  mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
  symlinkSync(CSS_PKG, join(dir, "node_modules", "@theme-registry", "refract-css"), "dir");
  symlinkSync(PKG, join(dir, "node_modules", "@theme-registry", "refract"), "dir");
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  return dir;
};
const run = async (cwd: string, ...argv: string[]) => {
  let out = "";
  let err = "";
  const code = await main(argv, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err };
};
/** Every message line of both codes: a name reported twice shows here. */
const envelope = (out: string): Record<string, any> => JSON.parse(out); // eslint-disable-line @typescript-eslint/no-explicit-any
const THEME = (card: Record<string, unknown>, extra: Record<string, unknown> = {}): string =>
  JSON.stringify({
    format: 2,
    colors: { brand: { 500: "#6d28d9", 800: "#4c1d95" }, text: ["#1f2937", "#f9fafb"] },
    typography: { fontSize: { lg: "1.25rem", xl: "1.5625rem" } },
    layout: { spacing: { xs: 4, sm: 8, md: 16 } },
    borders: { radius: { md: 8 } },
    components: { button: { apply: "border-none" }, card },
    ...extra,
  });
const CARD = { parts: { root: { apply: "p-md" }, title: { apply: "text-lg mb-sm" } } };
const both = async (theme: string) => {
  const dir = project("", {}, { "theme.json": theme });
  const b = await run(dir, "build", "--json");
  const c = await run(dir, "check", "--json");
  const level = (r: { out: string }, l: string) => (envelope(r.out)["messages"] as Record<string, unknown>[]).filter((m) => m["level"] === l).map((m) => `${m["code"]} ${m["path"]}`);
  return { b, c, errors: level(b, "error"), warnings: level(b, "warning"), checkErrors: level(c, "error"), checkWarnings: level(c, "warning"), dir };
};

describe("t6: the ring in Tailwind's words", () => {
  for (const [name, ring] of [["outline-2 and outline-offset-2", "focus-visible:outline-2 focus-visible:outline-brand-500 focus-visible:outline-offset-2"], ["the bracket form", "focus-visible:outline-[2px] focus-visible:outline-brand-500 focus-visible:outline-offset-[2px]"]] as const)
    it(`${name} builds clean and prints the solid ring`, async () => {
      const r = await both(THEME({ ...CARD }, { components: { button: { apply: `border-none ${ring}` }, card: CARD } }));
      expect([r.b.code, r.c.code, r.errors, r.checkErrors]).toEqual([0, 0, [], []]);
      const sheet = readFileSync(join(r.dir, "refract", "theme.css"), "utf8");
      expect(sheet).toMatch(/:focus-visible\) \{\s*outline-width: 2px;\s*outline-color: var\(--app-color-brand-500\);\s*outline-offset: 2px;\s*outline-style: solid;/);
    });
});

describe("t7: compact density on the group, and md:text-xl", () => {
  it("the table on the group of named steps builds clean, and prints the compact values", async () => {
    const r = await both(THEME(CARD, { layout: { spacing: { xs: 4, sm: 8, md: 16, modes: { density: { compact: { xs: 2, sm: 4, md: 8 } } } } } }));
    expect([r.b.code, r.errors, r.checkErrors]).toEqual([0, [], []]);
    expect(readFileSync(join(r.dir, "refract", "theme.css"), "utf8")).toContain("--app-spacing-md: 8px");
  });
  it("md:text-xl on a theme that declares no breakpoints builds clean", async () => {
    const r = await both(THEME({ parts: { root: { apply: "p-md" }, title: { apply: "text-lg mb-sm md:text-xl" } } }));
    expect([r.b.code, r.errors, r.checkErrors]).toEqual([0, [], []]);
    expect(readFileSync(join(r.dir, "refract", "theme.css"), "utf8")).toContain("@media (width >= 768px)");
  });
});

describe("t10: group- words and the state array", () => {
  it("group-hover: and group-focus-within: on one utility print the whole entry, in build and in check", async () => {
    const r = await both(THEME({ parts: { root: { apply: "p-md" }, title: { apply: "text-lg group-hover:text-brand-500 group-focus-within:text-brand-500" } } }));
    expect([r.b.code, r.c.code]).toEqual([1, 1]);
    expect(r.b.out).toContain(JSON.stringify('write when: [{ if: { within: { part: "root", state: { any: ["hover","focusWithin"] } } }, apply: "text-brand-500" }]').slice(1, -1));
    expect(r.errors).toEqual(Array(2).fill("value.unknown-utility components.card.parts.title.apply"));
  });
  it("state: [hover, focusWithin] builds with the one warning, in build and in check", async () => {
    const r = await both(THEME({ parts: { root: { apply: "p-md" }, title: { apply: "text-lg", when: [{ if: { within: { part: "root", state: ["hover", "focusWithin"] } }, apply: "text-brand-500" }] } } }));
    expect([r.b.code, r.c.code, r.errors]).toEqual([0, 0, []]);
    expect([r.warnings, r.checkWarnings]).toEqual([["check.state-list-both components.card.parts.title.when[0].if.within.state"], ["check.state-list-both components.card.parts.title.when[0].if.within.state"]]);
  });
  it("{ any: [...] } builds with no warning", async () => {
    const r = await both(THEME({ parts: { root: { apply: "p-md" }, title: { apply: "text-lg", when: [{ if: { within: { part: "root", state: { any: ["hover", "focusWithin"] } } }, apply: "text-brand-500" }] } } }));
    expect([r.b.code, r.warnings, r.checkWarnings]).toEqual([0, [], []]);
  });
});

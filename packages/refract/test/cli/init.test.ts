// M1.T8.S4b (step 194b): `refract init` detects the project, prints its change list, installs through a hook (never for real), writes theme.ts (or the starter's files) and runs the first build.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";
import { isPnpmWorkspace } from "../../src/cli/commands";
import ts from "typescript";
import { execOf, installCommand, isWorkspaceMember, lineRange, posixRelative, spawnSpec, spawnRun, themeText } from "../../src/cli/init";
import { insertFirstImport, planWiring, softScript, wrapDev } from "../../src/cli/wire";
import { bunVersion, nextPluginWired, NEXT_PLUGIN_RANGE, pluginWired, unlayeredElementRules, VITE_PLUGIN_RANGE } from "../../src/cli/wire-more";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const FIXTURES = join(PKG, "test", "cli", "fixtures", "init");
const LINKS: Record<string, string> = {
  core: PKG,
  css: join(PKG, "..", "refract-css"),
  json: join(PKG, "..", "refract-json"),
  dtcg: join(PKG, "..", "refract-dtcg"),
  scss: join(PKG, "..", "refract-scss"),
  starter: join(PKG, "..", "refract-starter"),
  vite: join(PKG, "..", "vite"),
  next: join(PKG, "..", "next"),
};
const CORE = "@refractkit/core";
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
/** A project folder: files by name; `fixture` copies a fixture's package.json first; `link` makes the packages resolvable (the install is a stub). */
const project = (files: Record<string, string> = {}, o: { fixture?: string; link?: boolean; dirs?: string[] } = {}): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-init-"));
  made.push(dir);
  if (o.fixture !== undefined) cpSync(join(FIXTURES, o.fixture), dir, { recursive: true });
  for (const d of o.dirs ?? []) mkdirSync(join(dir, d), { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  if (o.link === true) {
    mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
    for (const [n, target] of Object.entries(LINKS)) symlinkSync(target, join(dir, "node_modules", "@refractkit", n), "dir");
  }
  return dir;
};
type Call = { cmd: string; args: string[]; cwd: string };
const run = async (cwd: string, argv: string[], hooks: { code?: number; userAgent?: string; log?: string; noTypescript?: boolean } = {}) => {
  let out = "";
  let err = "";
  const calls: Call[] = [];
  const code = await main(argv, {
    cwd,
    stdout: { write: (t) => (out += t) },
    stderr: { write: (t) => (err += t) },
    init: {
      run: (cmd, args, c, log) => {
        calls.push({ cmd, args, cwd: c });
        if (hooks.log !== undefined) log.write(hooks.log);
        return hooks.code ?? 0;
      },
      userAgent: hooks.userAgent ?? "",
      ...(hooks.noTypescript === true && { noTypescript: true }),
    },
  });
  return { code, out, err, calls };
};
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const dry = async (cwd: string, hooks: Parameters<typeof run>[2] = {}, ...more: string[]): Promise<R> => {
  const r = await run(cwd, ["init", "--dry-run", "--json", ...more], hooks);
  expect(r.calls).toEqual([]);
  expect(r.code, r.out + r.err).toBe(0);
  return (JSON.parse(r.out) as R)["result"];
};
/** Every file under a folder, with its size: a listing to compare before and after. */
const listing = (dir: string, base = dir): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listing(join(dir, e.name), base) : [`${join(dir, e.name).slice(base.length)}:${lstatSync(join(dir, e.name)).size}`]));

describe("1. detection", () => {
  it("Next app router (src/app/), Next pages, Vite, plain, a headless library", async () => {
    expect(await dry(project({}, { fixture: "next", dirs: ["src/app"] }))).toMatchObject({ framework: "next", router: "app" });
    expect(await dry(project({}, { fixture: "next", dirs: ["app"] }))).toMatchObject({ framework: "next", router: "app" });
    expect(await dry(project({}, { fixture: "next", dirs: ["pages"] }))).toMatchObject({ framework: "next", router: "pages" });
    expect(await dry(project({}, { fixture: "vite" }))).toMatchObject({ framework: "vite" });
    expect(await dry(project({ "vite.config.ts": "export default {};\n", "package.json": '{"name":"acme-web"}' }))).toMatchObject({ framework: "vite" });
    const plain = await dry(project({}, { fixture: "plain" }));
    expect(plain).toMatchObject({ framework: "plain" });
    expect(plain.router).toBeUndefined();
    const lib = await dry(project({}, { fixture: "library" }));
    expect(lib).toMatchObject({ framework: "library" });
    expect(lib.changes.filter((c: R) => c.kind === "not-yet").map((c: R) => c.what)).toContain("a library's own wiring is not available yet: the theme is written and built");
    // `main` alone is what `npm init -y` writes: plain
    expect(await dry(project({}, { fixture: "npm-init-y" }))).toMatchObject({ framework: "plain" });
    expect(await dry(project({ "package.json": '{"name":"acme-web","exports":{".":"./index.js"}}' }))).toMatchObject({ framework: "library" });
    // a Vite package with exports and no index.html is a library; with an index.html it is an app
    expect(await dry(project({ "package.json": '{"name":"acme-web","exports":"./x.js","devDependencies":{"vite":"6.0.0"}}' }))).toMatchObject({ framework: "library" });
    expect(await dry(project({ "package.json": '{"name":"acme-web","exports":"./x.js","devDependencies":{"vite":"6.0.0"}}', "index.html": "<html></html>" }))).toMatchObject({ framework: "vite" });
  });
  it("Astro, Nuxt, SvelteKit, Remix and Angular are named, not plain, and the line says where the stylesheet goes", async () => {
    const cases: [string, Record<string, string>][] = [
      ["astro", { astro: "5.0.0" }],
      ["nuxt", { nuxt: "3.0.0" }],
      ["sveltekit", { "@sveltejs/kit": "2.0.0" }],
      ["remix", { "@remix-run/react": "2.0.0" }],
      ["angular", { "@angular/core": "19.0.0" }],
    ];
    for (const [fw, dependencies] of cases) {
      const r = await dry(project({ "package.json": JSON.stringify({ name: "acme-web", dependencies }) }));
      expect(r.framework, fw).toBe(fw);
      expect(r.changes.find((c: R) => c.kind === "not-yet").what).toContain(fw === "angular" ? "`styles` list of `angular.json`" : fw === "nuxt" ? "`css` list of `nuxt.config.ts`" : "add the import yourself");
    }
    const text = await run(project({}, { fixture: "astro" }), ["init", "--dry-run"]);
    expect(text.out).toContain("refract init: Astro, npm");
    expect(text.out).toContain("Astro: add the import yourself");
  });
  it("the package manager: the packageManager field, each lockfile (Yarn PnP too), the user agent, else npm", async () => {
    const pm = async (files: Record<string, string>, hooks: Parameters<typeof run>[2] = {}) => (await dry(project({ "package.json": '{"name":"acme-web"}', ...files }), hooks)) as R;
    expect((await pm({ "package.json": '{"name":"acme-web","packageManager":"pnpm@9.15.0"}', "yarn.lock": "" }))["packageManager"]).toBe("pnpm");
    expect((await pm({ "package.json": '{"name":"acme-web","packageManager":"bun@1.1.0"}' }))["packageManager"]).toBe("bun");
    expect((await pm({ "pnpm-lock.yaml": "" }))["packageManager"]).toBe("pnpm");
    expect((await pm({ "yarn.lock": "" }))["packageManager"]).toBe("yarn");
    const pnp = await pm({ "yarn.lock": "", ".pnp.cjs": "" });
    expect(pnp).toMatchObject({ packageManager: "yarn", yarnPnp: true });
    expect((await pm({ "bun.lock": "" }))["packageManager"]).toBe("bun");
    expect((await pm({ "bun.lockb": "" }))["packageManager"]).toBe("bun");
    expect((await pm({ "package-lock.json": "{}" }))["packageManager"]).toBe("npm");
    expect((await pm({}, { userAgent: "pnpm/9.15.0 npm/? node/v24.0.0 darwin arm64" }))["packageManager"]).toBe("pnpm");
    expect((await pm({}, { userAgent: "yarn/4.5.0 npm/? node/v24.0.0" }))["packageManager"]).toBe("yarn");
    expect((await pm({}))["packageManager"]).toBe("npm");
    // the lockfile wins over the agent
    expect((await pm({ "package-lock.json": "{}" }, { userAgent: "pnpm/9" }))["packageManager"]).toBe("npm");
  });
  it("no package.json is exit 2 with the fix, and nothing is written", async () => {
    const dir = project();
    const r = await run(dir, ["init"]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("cli.init-no-package");
    expect(r.err).toContain("npm init -y");
    expect(readdirSync(dir)).toEqual([]);
    const j = await run(dir, ["init", "--json"]);
    expect(JSON.parse(j.out)).toMatchObject({ ok: false, messages: [{ code: "cli.init-no-package" }] });
  });
});

describe("2. --dry-run", () => {
  it("prints the change list, writes nothing, never calls the run hook", async () => {
    const dir = project({}, { fixture: "next", dirs: ["src/app"] });
    const before = listing(dir);
    const r = await run(dir, ["init", "--dry-run"]);
    expect(r.code).toBe(0);
    expect(r.calls).toEqual([]);
    expect(listing(dir)).toEqual(before);
    expect(r.out).toContain("install   npm install -D @refractkit/core@^");
    expect(r.out).toContain("@refractkit/css@^");
    expect(r.out).toContain("write     theme.ts");
    expect(r.out).toContain("run       refract build");
    expect(r.out).toContain("prefix: acme (from the package name \"acme-web\")");
    expect(r.out).toContain("do this yourself for now: import \"./refract/theme.css\" in your app's entry");
    expect(r.out).toContain("dry run: nothing installed or written");
  });
  it("--json: { framework, router?, packageManager, prefix, changes } with the kinds install, write, edit, keep, build, not-yet", async () => {
    const dir = project({ "src/components/button.theme.ts": "export default {};\n" }, { fixture: "next", dirs: ["src/app"], link: true });
    const j = await dry(dir, {}, "--starter");
    expect(Object.keys(j).sort()).toEqual(["changes", "dryRun", "framework", "packageManager", "prefix", "router"]);
    expect(j.prefix).toEqual({ value: "acme", from: "package" });
    const kinds = new Set(j.changes.map((c: R) => c.kind));
    expect([...kinds].sort()).toEqual(["build", "edit", "install", "keep", "not-yet", "write"]);
    expect(j.changes.find((c: R) => c.kind === "install").packages).toHaveLength(4);
    expect(j.changes.filter((c: R) => c.kind === "write").map((c: R) => c.path)).toEqual(["refract.config.ts", "theme.ts", "src/components/field.theme.ts", "src/components/card.theme.ts", "src/components/dialog.theme.ts", "src/components/menu.theme.ts"]);
    expect(j.changes.find((c: R) => c.kind === "keep").path).toBe("src/components/button.theme.ts");
  });
  it("a package is present only when a dependency list names it at a satisfying version and node_modules holds a copy", async () => {
    const v = (JSON.parse(readFileSync(join(PKG, "package.json"), "utf8")) as { version: string }).version;
    const declared = JSON.stringify({ name: "acme-web", devDependencies: { [CORE]: `^${v}` } });
    const both = await dry(project({ "package.json": declared }, { link: true }));
    expect(both.changes.find((c: R) => c.kind === "keep")).toMatchObject({ package: CORE, reason: "present" });
    expect(both.changes.find((c: R) => c.kind === "install").packages).toEqual(["@refractkit/css"]);
    // declared, but a fresh clone has no node_modules: installed again
    expect((await dry(project({ "package.json": declared }))).changes.find((c: R) => c.kind === "install").packages).toContain(CORE);
    // in node_modules, but not declared: installed (it is added to package.json)
    expect((await dry(project({ "package.json": '{"name":"acme-web"}' }, { link: true }))).changes.find((c: R) => c.kind === "install").packages).toContain(CORE);
    const old = project({ "package.json": JSON.stringify({ name: "acme-web", devDependencies: { [CORE]: "^0.0.1" } }) }, { link: true });
    expect((await dry(old)).changes.find((c: R) => c.kind === "install").packages).toContain(CORE);
  });
});

describe("3. a real run", () => {
  it("installs with each manager's command", async () => {
    const cases: [string, string, string[]][] = [
      ["npm", "package-lock.json", ["install", "-D"]],
      ["pnpm", "pnpm-lock.yaml", ["add", "-D"]],
      ["yarn", "yarn.lock", ["add", "-D"]],
      ["bun", "bun.lock", ["add", "-d"]],
    ];
    const v = (JSON.parse(readFileSync(join(PKG, "package.json"), "utf8")) as { version: string }).version;
    for (const [m, lock, flags] of cases) {
      const dir = project({ "package.json": '{"name":"acme-web"}', [lock]: "" }, { link: true });
      const r = await run(dir, ["init"]);
      expect(r.code, r.out + r.err).toBe(0);
      expect(r.calls).toEqual([{ cmd: m, args: [...flags, `@refractkit/core@${lineRange(v)}`, `@refractkit/css@${lineRange(v)}`], cwd: dir }]);
    }
  });
  it("writes theme.ts as ADR 0006's block, a config naming it, and the first build prints --<prefix>-color-brand into ./refract/", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}' }, { link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    const text = readFileSync(join(dir, "theme.ts"), "utf8");
    expect(text).toBe(`import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
} satisfies RawThemeInput;
`);
    // R66: the config init chose is written (the theme, the css adapter)
    expect(readdirSync(dir).filter((f) => f.startsWith("refract.config"))).toEqual(["refract.config.ts"]);
    expect(readFileSync(join(dir, "refract.config.ts"), "utf8")).toContain('themes: ["./theme.ts"]');
    expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toMatch(/--acme-color-brand\s*:/);
    expect(r.out).toContain("prefix: acme");
    expect(r.out).toContain("run `npm run theme:dev` to keep");
    // step 201: the closing lines say where the variable names (--acme-…) are listed
    expect(r.out).toContain("the variable names (--acme-…) are listed by `npx refract check --list=variables` and in the \"tokens\" of the manifest.json beside the output");
    // S10: the prefix line, printed once, says what the variables are called and where to change it; the output ends on the next step
    expect(r.out.match(/^prefix: /gm)).toHaveLength(1);
    expect(r.out).toContain("prefix: acme (from the package name \"acme-web\"): your CSS variables are named --acme-…; set `prefix` in refract.config.ts to change it");
    expect(r.out.trimEnd().split("\n").pop()).toBe("next: run `npm run theme:dev` to keep the output and token types fresh, and use var(--acme-…) in your CSS");
    expect(r.out).toContain("do this yourself for now:");
    expect(r.out).not.toMatch(/M\d\.T\d|M3\.1|S15/);
  });
  it("--json carries the build's envelope", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}' }, { link: true });
    const r = await run(dir, ["init", "--json"]);
    expect(r.code, r.out + r.err).toBe(0);
    const j = JSON.parse(r.out) as R;
    expect(j).toMatchObject({ command: "init", ok: true, result: { framework: "plain", prefix: { value: "acme" }, build: { command: "build", ok: true } } });
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
  });
  it("--starter writes the extends theme and the five partials; the first build prints a button class", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}' }, { link: true });
    const r = await run(dir, ["init", "--starter"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.calls[0]!.args.filter((a) => a.startsWith("@refractkit/"))).toHaveLength(3);
    const text = readFileSync(join(dir, "theme.ts"), "utf8");
    expect(text).toContain('import starter from "@refractkit/starter";');
    expect(text).toContain("extends: starter");
    expect(text).toContain("refract check --list");
    for (const f of ["button", "field", "card", "dialog", "menu"]) expect(existsSync(join(dir, "src", "components", `${f}.theme.ts`))).toBe(true);
    expect(readFileSync(join(dir, "src", "components", "button.theme.ts"), "utf8")).toBe(readFileSync(join(LINKS["starter"]!, "templates", "components", "button.theme.ts"), "utf8"));
    expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toMatch(/\.acme-button\b/);
    expect(readFileSync(join(dir, "refract.config.ts"), "utf8")).toContain('themes: ["./theme.ts"]');
  });
  it("a name that gives no prefix writes refract.config.ts with the suggested prefix line", async () => {
    const dir = project({ "package.json": '{"name":"123"}' }, { link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(readFileSync(join(dir, "refract.config.ts"), "utf8")).toContain('prefix: "app"');
    expect(r.out).toContain("written to refract.config.ts");
    expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toMatch(/--app-color-brand\s*:/);
  });
  it("no package name: the prefix is rf, from the fallback", async () => {
    const j = await dry(project({ "package.json": "{}" }));
    expect(j.prefix).toEqual({ value: "rf", from: "fallback" });
  });
  it("a build error is exit 1 after the files are written", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}', "src/bad.theme.ts": 'export default { components: { x: { element: "div", css: { color: { ref: "colors.nothing" } } } } };\n' }, { link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(1);
    expect(existsSync(join(dir, "theme.ts"))).toBe(true);
  });
});

describe("4. refusals", () => {
  it("an existing theme file or config is kept, never refused: a re-run installs what is missing, builds and prints the next steps", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}', "theme.json": '{"format":2,"colors":{"brand":"#123456"}}', "refract.config.json": "{}" }, { link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.out).toContain("keep      theme.json  (exists: kept)");
    expect(r.calls).toHaveLength(1);
    expect(existsSync(join(dir, "theme.ts"))).toBe(false);
    expect(readFileSync(join(dir, "theme.json"), "utf8")).toBe('{"format":2,"colors":{"brand":"#123456"}}');
    expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toMatch(/--acme-color-brand\s*:\s*oklch\(0\.3192/);
  });
  it("a fresh clone (theme there, no node_modules, no ./refract/) is repaired by running init again", async () => {
    const v = (JSON.parse(readFileSync(join(PKG, "package.json"), "utf8")) as { version: string }).version;
    const deps = { [CORE]: `^${v}`, "@refractkit/css": `^${v}` };
    const dir = project({ "package.json": JSON.stringify({ name: "acme-web", devDependencies: deps }), "theme.ts": themeText(CORE) });
    const r = await run(dir, ["init", "--dry-run", "--json"]);
    const changes = (JSON.parse(r.out) as R)["result"].changes as R[];
    expect(changes.find((c) => c.kind === "install")?.packages).toHaveLength(2);
    expect(changes.find((c) => c.kind === "keep")).toMatchObject({ path: "theme.ts", reason: "exists: kept" });
  });
  it("--force replaces theme.ts after saving theme.ts.bak (then .bak2), and never a config", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}', "theme.ts": "export default {};\n", "refract.config.json": '{"prefix":"zz"}' }, { link: true });
    const config = readFileSync(join(dir, "refract.config.json"), "utf8");
    const r = await run(dir, ["init", "--force"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(readFileSync(join(dir, "theme.ts"), "utf8")).toBe(themeText(CORE));
    expect(readFileSync(join(dir, "theme.ts.bak"), "utf8")).toBe("export default {};\n");
    expect(readFileSync(join(dir, "refract.config.json"), "utf8")).toBe(config);
    expect(existsSync(join(dir, "refract.config.ts"))).toBe(false);
    writeFileSync(join(dir, "theme.ts"), "// edited\n");
    expect((await run(dir, ["init", "--force", "--starter"])).code).toBe(0);
    expect(readFileSync(join(dir, "theme.ts.bak2"), "utf8")).toBe("// edited\n");
    expect(readFileSync(join(dir, "theme.ts.bak"), "utf8")).toBe("export default {};\n");
    expect(readFileSync(join(dir, "theme.ts"), "utf8")).toContain("extends: starter");
    // the change list says it replaces, under --starter too
    expect((await run(dir, ["init", "--force", "--starter", "--dry-run"])).out).toContain("replaces the existing file");
    // a second theme file next to the one init writes would fail every build
    const two = project({ "package.json": '{"name":"acme-web"}', "theme.json": "{}" });
    const t = await run(two, ["init", "--force"]);
    expect(t.code).toBe(2);
    expect(readFileSync(join(two, "theme.json"), "utf8")).toBe("{}");
  });
  it("everything present and built: nothing to do, exit 0, no --force hint", async () => {
    const v = (JSON.parse(readFileSync(join(PKG, "package.json"), "utf8")) as { version: string }).version;
    const dir = project({ "package.json": JSON.stringify({ name: "acme-web", devDependencies: { [CORE]: `^${v}`, "@refractkit/css": `^${v}` } }) }, { link: true });
    expect((await run(dir, ["init"])).code).toBe(0);
    const before = listing(dir);
    const r = await run(dir, ["init"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("nothing to do");
    expect(r.out).not.toContain("--force");
    expect(r.calls).toEqual([]);
    expect(listing(dir)).toEqual(before);
    const j = JSON.parse((await run(dir, ["init", "--json"])).out) as R;
    expect(j).toMatchObject({ ok: true, result: { nothingToDo: true } });
  });
  it("an install failure is exit 1 naming the command, and nothing is written after it", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}', "pnpm-lock.yaml": "" }, { link: true });
    const before = listing(dir);
    const r = await run(dir, ["init"], { code: 1 });
    expect(r.code).toBe(1);
    expect(r.err).toContain("cli.init-install-failed");
    expect(r.err).toContain("pnpm add -D @refractkit/core@^");
    expect(listing(dir)).toEqual(before);
    // a throwing runner is the same failure
    let err = "";
    const code = await main(["init"], { cwd: dir, stdout: { write: () => undefined }, stderr: { write: (t) => (err += t) }, init: { run: () => Promise.reject(new Error("boom")), userAgent: "" } });
    expect(code).toBe(1);
    expect(err).toContain("cli.init-install-failed");
    expect(listing(dir)).toEqual(before);
  });
  it("step 289: the next step is per adapter and per framework: json has no stylesheet to import; Angular and Nuxt name the config list", async () => {
    const json = await run(project({ "package.json": '{"name":"acme-web"}' }, { link: true }), ["init", "--adapter", "json", "--dry-run"]);
    expect(todoLines(json.out).join("\n")).toContain("refract/theme.json");
    expect(json.out).not.toContain("theme.css");
    const ng = await run(project({ "package.json": '{"name":"acme-web","dependencies":{"@angular/core":"1"}}' }, { link: true }), ["init", "--dry-run"]);
    expect(ng.out).toContain("`styles` list of `angular.json`");
    const nuxt = await run(project({ "package.json": '{"name":"acme-web","dependencies":{"nuxt":"1"}}' }, { link: true }), ["init", "--dry-run"]);
    expect(nuxt.out).toContain("`css` list of `nuxt.config.ts`");
  });
  it("--adapter json writes the config, installs the json package, and the first build writes theme.json; styled-components (a stub package) and unknown adapters are exit 2", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}' }, { link: true });
    const r = await run(dir, ["init", "--adapter", "json"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(readFileSync(join(dir, "refract.config.ts"), "utf8")).toBe('import type { RefractConfig } from "@refractkit/core/config";\n\nexport default {\n  themes: ["./theme.ts"],\n  adapters: ["json"],\n} satisfies RefractConfig;\n');
    const pkgs = r.calls[0]!.args.filter((a) => a.startsWith("@refractkit/"));
    expect(pkgs.map((p) => p.replace(/@\^.*$/, ""))).toEqual(["@refractkit/core", "@refractkit/json"]);
    expect(existsSync(join(dir, "refract", "theme.json"))).toBe(true);
    for (const name of ["styled-components", "swift"]) {
      const bad = project({ "package.json": '{"name":"acme-web"}' });
      const b = await run(bad, ["init", "--adapter", name]);
      expect(b.code, name).toBe(2);
      expect(b.err).toContain("cli.init-adapter");
      expect(readdirSync(bad)).toEqual(["package.json"]);
    }
  });
  it("usage: an unknown option, --adapter without a name, a monorepo flag", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}' });
    for (const argv of [["--nope"], ["--adapter"], ["--app"], ["extra"]]) expect((await run(dir, ["init", ...argv])).code, argv.join(" ")).toBe(2);
    expect(readdirSync(dir)).toEqual(["package.json"]);
  });
});

describe("5. monorepos", () => {
  const workspace = (): { root: string; app: string } => {
    const root = project({
      "pnpm-workspace.yaml": 'packages:\n  - "apps/*"\n',
      "package.json": '{"name":"acme-root","private":true}',
      "apps/web/package.json": '{"name":"acme-web","dependencies":{"next":"15.0.0"}}',
      "apps/docs/package.json": '{"name":"acme-docs"}',
    }, { dirs: ["apps/web/src/app"] });
    return { root, app: join(root, "apps", "web") };
  };
  it("an app folder takes the workspace root's manager and installs in the app folder", async () => {
    const { app } = workspace();
    const j = await dry(app);
    expect(j).toMatchObject({ framework: "next", packageManager: "pnpm" });
    expect(j.changes.find((c: R) => c.kind === "install").command).toMatch(/^pnpm add -D /);
    const r = await run(app, ["init", "--adapter", "css"]);
    expect(r.calls[0]).toMatchObject({ cmd: "pnpm", cwd: app });
    // `workspaces` in package.json and a packageManager field at the root
    const root = project({ "package.json": '{"name":"r","private":true,"workspaces":["packages/*"],"packageManager":"yarn@4.5.0"}', "packages/ui/package.json": '{"name":"acme-ui"}' });
    expect((await dry(join(root, "packages", "ui"))).packageManager).toBe("yarn");
  });
  it("a lockfile in a parent that is not a workspace root is not read", async () => {
    const root = project({ "pnpm-lock.yaml": "", "package.json": '{"name":"stray"}', "app/package.json": '{"name":"acme-web"}' });
    expect((await dry(join(root, "app"))).packageManager).toBe("npm");
  });
  it("0.2.1: the packages are installed at the release line of core (^0.2.0), not core's own patch: an adapter need not have core's patch version", () => {
    expect(lineRange("0.2.1")).toBe("^0.2.0");
    expect(lineRange("0.2.0")).toBe("^0.2.0");
    expect(lineRange("1.4.7")).toBe("^1.4.0");
  });
  it("0.2.1: a pnpm-workspace.yaml that holds settings only (no packages list), as pnpm writes into a single project, is no workspace root", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}', "pnpm-lock.yaml": "", "pnpm-workspace.yaml": "minimumReleaseAgeExclude:\n  - '@refractkit/core@0.2.0'\nonlyBuiltDependencies:\n  - esbuild\n" });
    const r = await run(dir, ["init", "--dry-run"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.err).not.toContain("cli.init-workspace-root");
    expect(r.out).toContain("refract init: a plain project, pnpm");
    expect(isPnpmWorkspace(dir)).toBe(false);
    const ws = project({ "package.json": '{"name":"r"}', "pnpm-workspace.yaml": "onlyBuiltDependencies:\n  - esbuild\npackages:\n  - apps/*\n" });
    expect(isPnpmWorkspace(ws)).toBe(true);
  });
  it("a workspace root that is not an app is exit 2 naming the app folders; nothing is written", async () => {
    const { root } = workspace();
    const before = listing(root);
    const r = await run(root, ["init"]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("cli.init-workspace-root");
    expect(r.err).toContain("apps/web");
    expect(r.err).not.toContain("apps/docs");
    expect(r.err).toContain("run refract init in the app folder");
    expect(r.calls).toEqual([]);
    expect(listing(root)).toEqual(before);
    const viaField = project({ "package.json": '{"name":"r","workspaces":["packages/*"]}', "packages/a/package.json": '{"name":"a"}' });
    const v = await run(viaField, ["init"]);
    expect(v.code).toBe(2);
    expect(v.err).toContain("packages/a");
  });
});

describe("6. the closing lines and the failure paths", () => {
  it("the dev command is printed per manager", () => {
    expect([execOf("npm"), execOf("pnpm"), execOf("yarn"), execOf("bun")]).toEqual(["npx", "pnpm exec", "yarn", "bunx"]);
  });
  it("each manager's closing line and the exact CSS line for a file that exists", async () => {
    for (const [lock, exec, watch] of [["pnpm-lock.yaml", "pnpm exec", "pnpm run theme:dev"], ["yarn.lock", "yarn", "yarn theme:dev"], ["bun.lock", "bunx", "bun run theme:dev"], ["package-lock.json", "npx", "npm run theme:dev"]]) {
      const dir = project({ "package.json": '{"name":"acme-web","dependencies":{"next":"15.0.0"}}', [lock!]: "", "src/app/layout.tsx": "export default null;\n" }, { link: true });
      const r = await run(dir, ["init"]);
      expect(r.code, r.out + r.err).toBe(0);
      expect(r.out, exec).toContain(`run \`${watch}\` to keep`);
      // step 197: the import is wired, not printed (no tsconfig here, so the relative path, which always works)
      expect(r.out).toContain('edit      src/app/layout.tsx');
      expect(readFileSync(join(dir, "src/app/layout.tsx"), "utf8")).toBe('import "../../refract/theme.css";\n\nexport default null;\n');
    }
    const cases: [Record<string, string>, string][] = [
      [{ "app/layout.jsx": "" }, 'edit      app/layout.jsx  (the theme\'s CSS, first among the imports (relative path: the alias is not wired))\n            + import "../refract/theme.css";'],
      [{ "pages/_app.js": "" }, 'edit      pages/_app.js  (the theme\'s CSS, first among the imports (relative path: the alias is not wired))\n            + import "../refract/theme.css";'],
    ];
    for (const [files, line] of cases) {
      const dir = project({ "package.json": '{"name":"acme-web","dependencies":{"next":"15.0.0"}}', ...files });
      expect((await run(dir, ["init", "--dry-run"])).out).toContain(line);
    }
    const vite = project({ "package.json": '{"name":"acme-web","devDependencies":{"vite":"6.0.0"}}', "src/main.ts": "" });
    expect((await run(vite, ["init", "--dry-run"])).out).toContain('edit      src/main.ts');
    const plain = project({ "package.json": '{"name":"acme-web"}', "index.html": "<html><head></head></html>" });
    expect((await run(plain, ["init", "--dry-run"])).out).toContain('edit      index.html  (the stylesheet link (serve the refract folder as static files))\n            + <link rel="stylesheet" href="/refract/theme.css">');
  });
  it("the text output names no plan step; --json keeps it", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}' }, { link: true });
    const r = await run(dir, ["init", "--dry-run"]);
    expect(r.out).not.toMatch(/M\d\.T\d|M3\.1|S15/);
    const j = await dry(dir);
    expect(j.changes.find((c: R) => c.kind === "not-yet").step).toBe("M1.T8.S15");
  });
  it("a build failure says the files are written and what to run; no dev line", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}', "pnpm-lock.yaml": "", "src/bad.theme.ts": 'export default { components: { x: { element: "div", css: { color: { ref: "colors.nothing" } } } } };\n' }, { link: true });
    const r = await run(dir, ["init"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("files written; fix the error above, then run `pnpm exec refract build`");
    expect(r.out).not.toContain("refract dev");
  });
  it("a write error is exit 1 with cli.init-write-failed, listing what was written", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}', src: "not a folder\n" }, { link: true });
    const r = await run(dir, ["init", "--starter"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("cli.init-write-failed");
    expect(r.err).toContain("written before it: refract.config.ts, theme.ts");
    expect(r.err).not.toContain("internal error");
    const j = JSON.parse((await run(project({ "package.json": '{"name":"acme-web"}', src: "x\n" }, { link: true }), ["init", "--starter", "--json"])).out) as R;
    expect(j).toMatchObject({ ok: false, messages: [{ code: "cli.init-write-failed" }] });
  });
  it("--json: stdout is only the envelope; the install's output goes to stderr", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}' }, { link: true });
    const r = await run(dir, ["init", "--json"], { log: "added 3 packages\n" });
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.out.trim().split("\n")).toHaveLength(1);
    expect(JSON.parse(r.out)).toMatchObject({ ok: true });
    expect(r.err).toContain("added 3 packages");
    expect(r.out).not.toContain("added 3 packages");
  });
  it("spawnRun sends the child's stdout and stderr to the log and returns its code; a missing command is 127", async () => {
    let log = "";
    const sink = { write: (t: string) => (log += t) };
    expect(await spawnRun(process.execPath, ["-e", 'process.stdout.write("to-out\\n"); process.stderr.write("to-err\\n"); process.exit(3)'], tmpdir(), sink)).toBe(3);
    expect(log).toContain("to-out");
    expect(log).toContain("to-err");
    expect(await spawnRun("refract-no-such-command", [], tmpdir(), sink)).toBe(127);
  });
  it("the install command builder: plain names and arguments, and the Windows executables", () => {
    expect(installCommand("pnpm", ["a@^1.0.0", "b@^1.0.0"])).toEqual({ cmd: "pnpm", args: ["add", "-D", "a@^1.0.0", "b@^1.0.0"], display: "pnpm add -D a@^1.0.0 b@^1.0.0" });
    expect(installCommand("bun", ["a@^1"]).args).toEqual(["add", "-d", "a@^1"]);
    for (const m of ["npm", "pnpm", "yarn"]) {
      // Windows: the .cmd shim through cmd.exe, every argument quoted so the caret of a range survives
      expect(spawnSpec(m, ["add", "-D", "a@^1.0.0"], "win32", "C:\\Windows\\system32\\cmd.exe")).toEqual({
        file: "C:\\Windows\\system32\\cmd.exe",
        args: ["/d", "/s", "/c", `""${m}.cmd" "add" "-D" "a@^1.0.0""`],
        verbatim: true,
      });
      expect(spawnSpec(m, ["add", "a@^1"], "darwin")).toEqual({ file: m, args: ["add", "a@^1"], verbatim: false });
      expect(spawnSpec(m, ["add", "a@^1"], "linux")).toEqual({ file: m, args: ["add", "a@^1"], verbatim: false });
    }
    expect(spawnSpec("bun", ["add", "-d", "a@^1"], "win32")).toEqual({ file: "bun.exe", args: ["add", "-d", "a@^1"], verbatim: false });
    expect(spawnSpec("bun", ["add"], "linux").file).toBe("bun");
  });
});

// ---- step 197 (M1.T8.S15): the wiring ----
const SOFT = "refract build --soft || exit 0";
/** The fixture's package.json with the core and the CSS adapter declared, so a second run finds the packages present. */
const withDeps = (dir: string): void => {
  const v = (JSON.parse(readFileSync(join(PKG, "package.json"), "utf8")) as { version: string }).version;
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as R;
  pkg["devDependencies"] = { ...pkg["devDependencies"], [CORE]: `^${v}`, "@refractkit/css": `^${v}`, "@refractkit/vite": "^0.2.0", "@refractkit/next": "^0.2.0" };
  writeFileSync(join(dir, "package.json"), `${JSON.stringify(pkg, null, 2)}\n`);
};
const rd = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
const jsonc = (text: string): R => {
  const r = ts.parseConfigFileTextToJson("x.json", text);
  expect(r.error).toBeUndefined();
  return r.config as R;
};
const parses = (file: string, text: string): boolean => (ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true) as unknown as { parseDiagnostics: unknown[] }).parseDiagnostics.length === 0;
const scripts = (dir: string): Record<string, string> => (JSON.parse(rd(dir, "package.json")) as R)["scripts"];
/** Every file of a folder with its text, to compare two states byte for byte. */
const snapshot = (dir: string, base = dir): Record<string, string> =>
  Object.fromEntries(readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "node_modules" ? [] : Object.entries(snapshot(join(dir, e.name), base))) : [[join(dir, e.name).slice(base.length), readFileSync(join(dir, e.name), "utf8")] as [string, string]])));
const todoLines = (out: string): string[] => out.split("\n").filter((l) => l.startsWith("do this yourself for now:"));
const edited = (out: string): string[] => out.split("\n").filter((l) => l.startsWith("edit "));

describe("7. the wiring (step 197): what the real templates write", () => {
  it("create-next-app (TS): wired from one command, no line left to do; its tsconfig, layout and ESLint config keep their shape", async () => {
    const dir = project({}, { fixture: "cna-ts", link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(todoLines(r.out)).toEqual([]);
    expect(scripts(dir)).toMatchObject({ dev: "next dev", build: "next build", prepare: SOFT, prebuild: "refract build", "theme:build": "refract build" });
    // paths: the template's own entry stays, the alias is added; include already matches **/*.ts
    expect(jsonc(rd(dir, "tsconfig.json")).compilerOptions.paths).toEqual({ "@/*": ["./*"], "@refract-theme": ["./refract/index"], "@refract-theme/*": ["./refract/*"] });
    expect(rd(dir, "tsconfig.json")).toContain('"include": [\n    "next-env.d.ts",\n    "**/*.ts",');
    // the theme's CSS first, so globals.css comes after it
    expect(rd(dir, "app/layout.tsx").split("\n").slice(0, 4)).toEqual(['import "@refract-theme/theme.css";', 'import type { Metadata } from "next";', 'import { Geist, Geist_Mono } from "next/font/google";', 'import "./globals.css";']);
    const eslint = rd(dir, "eslint.config.mjs");
    expect(parses("eslint.config.mjs", eslint)).toBe(true);
    expect(eslint).toContain('    "next-env.d.ts",\n  ]),\n  { ignores: ["refract/", "*.tokens.d.ts"] },\n]);');
    expect(rd(dir, ".gitignore").endsWith("*.tsbuildinfo\nnext-env.d.ts\n\n# refract\n/refract/\n*.tokens.d.ts\n")).toBe(true);
    expect(r.out).toContain("builds twice");
  });
  it("create-next-app (JS, no TypeScript in the project): jsconfig, layout, ESLint and scripts wired", async () => {
    const dir = project({}, { fixture: "cna-js", link: true });
    const r = await run(dir, ["init"], { noTypescript: true });
    expect(r.code, r.out + r.err).toBe(0);
    expect(todoLines(r.out)).toEqual([]);
    expect(jsonc(rd(dir, "jsconfig.json")).compilerOptions.paths).toEqual({ "@/*": ["./*"], "@refract-theme": ["./refract/index"], "@refract-theme/*": ["./refract/*"] });
    expect(rd(dir, "app/layout.js").split("\n")[0]).toBe('import "@refract-theme/theme.css";');
    expect(rd(dir, "eslint.config.mjs")).toContain('  ]),\n  { ignores: ["refract/", "*.tokens.d.ts"] },\n]);');
    expect(scripts(dir)["dev"]).toBe("next dev");
  });
  it("create-vite react-ts (oxlint, no ESLint config): wired, no line left; single quotes and no semicolons are kept in every inserted line", async () => {
    const dir = project({}, { fixture: "cv-react-ts", link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(todoLines(r.out)).toEqual([]);
    expect(rd(dir, "vite.config.ts")).toBe(`import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import { refract } from '@refractkit/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), refract()],
  resolve: {
    alias: {
      '@refract-theme': fileURLToPath(new URL('./refract', import.meta.url)),
    },
  },
})
`);
    const app = rd(dir, "tsconfig.app.json");
    expect(app).toContain("    /* Bundler mode */");
    expect(jsonc(app).compilerOptions.paths).toEqual({ "@refract-theme": ["./refract/index"], "@refract-theme/*": ["./refract/*"] });
    expect(jsonc(app).include).toEqual(["src", "theme.tokens.d.ts"]);
    expect(rd(dir, "tsconfig.json")).toBe(readFileSync(join(FIXTURES, "cv-react-ts", "tsconfig.json"), "utf8"));
    expect(rd(dir, "src/main.tsx").split("\n").slice(0, 3)).toEqual(["import '@refract-theme/theme.css'", "import { StrictMode } from 'react'", "import { createRoot } from 'react-dom/client'"]);
    expect(existsSync(join(dir, "eslint.config.js"))).toBe(false); // the template lints with oxlint
    expect(scripts(dir)).toMatchObject({ dev: "vite", build: "tsc -b && vite build", prepare: SOFT, prebuild: "refract build" });
  });
  it("create-vite react (JS, no TypeScript): the stock Vite config gets the alias by a text edit, so the CSS import is the alias form (step 225a)", async () => {
    const dir = project({}, { fixture: "cv-react", link: true });
    const r = await run(dir, ["init"], { noTypescript: true });
    expect(r.code, r.out + r.err).toBe(0);
    expect(todoLines(r.out)).toHaveLength(0);
    const cfg = rd(dir, "vite.config.js");
    expect(cfg).toContain("import { fileURLToPath } from 'node:url'");
    expect(cfg).toContain("resolve: { alias: { '@refract-theme': fileURLToPath(new URL('./refract', import.meta.url)) } },");
    expect(cfg).toContain("plugins: [react(), refract()]");
    expect(cfg).toContain("import { refract } from '@refractkit/vite'");
    expect(rd(dir, "src/main.jsx").split("\n")[0]).toBe("import '@refract-theme/theme.css'");
    expect(existsSync(join(dir, "eslint.config.js"))).toBe(false);
    expect(scripts(dir)["dev"]).toBe("vite"); // the bundler plugin runs the watch: no wrapper
    expect(rd(dir, "package.json").endsWith("}\n")).toBe(true);
  });
  it("a Vite config that is not the stock shape is a printed line; with TypeScript 7 it names TypeScript 7 (step 225a)", async () => {
    const dir = project({}, { fixture: "cv-react", link: true });
    writeFileSync(join(dir, "vite.config.js"), "import react from '@vitejs/plugin-react'\nexport default { plugins: [react()] }\n");
    mkdirSync(join(dir, "node_modules", "typescript"), { recursive: true });
    writeFileSync(join(dir, "node_modules", "typescript", "package.json"), '{"name":"typescript","version":"7.1.2"}');
    const r = await run(dir, ["init"], { noTypescript: true });
    expect(r.code, r.out + r.err).toBe(0);
    expect(todoLines(r.out)[0]).toContain("TypeScript 7 has no compiler API this edit needs");
    expect(rd(dir, "src/main.jsx").split("\n")[0]).toBe("import '../refract/theme.css'");
  });
  it("every real template is idempotent: a second run lists everything present and writes nothing", async () => {
    for (const [fixture, hooks] of [["cna-ts", {}], ["cna-js", { noTypescript: true }], ["cv-react-ts", {}], ["cv-react", { noTypescript: true }]] as const) {
      const dir = project({}, { fixture, link: true });
      withDeps(dir);
      expect((await run(dir, ["init"], hooks)).code).toBe(0);
      const after = snapshot(dir);
      const second = await run(dir, ["init"], hooks);
      expect(second.code, fixture + second.out + second.err).toBe(0);
      expect(second.out, fixture).toMatch(/nothing to (do|change)/);
      expect(edited(second.out), fixture).toEqual([]);
      expect(snapshot(dir), fixture).toEqual(after);
    }
  });
  it("--dry-run writes nothing and lists the exact lines, for the Next and the Vite template", async () => {
    for (const fixture of ["cna-ts", "cv-react-ts"]) {
      const dir = project({}, { fixture, link: true });
      const before = snapshot(dir);
      const r = await run(dir, ["init", "--dry-run"]);
      expect(r.code).toBe(0);
      expect(snapshot(dir)).toEqual(before);
      for (const line of [`+ "prepare": "${SOFT}"`, '+ "prebuild": "refract build"', '+ "theme:build": "refract build"', "+ /refract/", "+ *.tokens.d.ts"]) expect(r.out, fixture).toContain(line);
      expect(r.out).toContain("dry run: nothing installed or written");
    }
  });
});

describe("8. the wiring: the shapes templates do not have", () => {
  it("paths inherited through extends are copied into the leaf with the alias; the base is never edited; an include that does not match is replaced by the leaf's own", async () => {
    const dir = project({}, { fixture: "extends", link: true });
    const base = rd(dir, "tsconfig.base.json");
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(dir, "tsconfig.base.json")).toBe(base);
    const leaf = jsonc(rd(dir, "tsconfig.json"));
    expect(leaf.compilerOptions.paths).toEqual({ "@/*": ["./src/*"], "@lib/*": ["./src/lib/*"], "@refract-theme": ["./refract/index"], "@refract-theme/*": ["./refract/*"] });
    expect(leaf.compilerOptions.jsx).toBe("preserve");
    expect(leaf.include).toEqual(["src", "theme.tokens.d.ts"]);
    expect(r.out).toContain("entries inherited from tsconfig.base.json");
  });
  it("a baseUrl is respected: the alias targets are relative to it, and a matching include is left alone", async () => {
    const dir = project({}, { fixture: "base-url", link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    const c = jsonc(rd(dir, "tsconfig.json"));
    expect(c.compilerOptions.paths).toEqual({ "components/*": ["components/*"], "@refract-theme": ["../refract/index"], "@refract-theme/*": ["../refract/*"] });
    expect(c.include).toEqual(["**/*.ts", "**/*.tsx"]);
  });
  it("a SvelteKit-shaped tsconfig (extends a file in .svelte-kit) is not edited; the lines are printed", async () => {
    const dir = project({}, { fixture: "sk", link: true });
    const before = { tsconfig: rd(dir, "tsconfig.json"), generated: rd(dir, ".svelte-kit/tsconfig.json") };
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(dir, "tsconfig.json")).toBe(before.tsconfig);
    expect(rd(dir, ".svelte-kit/tsconfig.json")).toBe(before.generated);
    expect(todoLines(r.out).join("\n")).toContain("SvelteKit: add the import yourself");
    // prepare: the tolerant build runs after the existing script; `||` and `&&` associate to the left, so `svelte-kit sync` failing still builds
    expect(scripts(dir)["prepare"]).toBe(`svelte-kit sync || echo '' && (${SOFT})`);
  });
  it("a tsconfig under a dot-folder is never edited, even for Vite", async () => {
    const dir = project({ "tsconfig.json": '{ "files": [], "references": [{ "path": "./.nuxt/tsconfig.app.json" }] }\n', ".nuxt/tsconfig.app.json": '{ "include": ["../src"] }\n' }, { fixture: "cv-react-ts", link: true });
    const before = rd(dir, ".nuxt/tsconfig.app.json");
    const r = await run(dir, ["init"]);
    expect(rd(dir, ".nuxt/tsconfig.app.json")).toBe(before);
    expect(todoLines(r.out).join("\n")).toContain("a generated file under a dot-folder is never edited");
  });
  it("a tsconfig with no include anywhere covers the token types; one whose include does not match gets the types", async () => {
    const none = project({ "package.json": '{"name":"acme-web","dependencies":{"next":"15.0.0"}}', "tsconfig.json": '{ "compilerOptions": { "strict": true } }\n', "app/layout.tsx": "" }, { link: true });
    const r = await run(none, ["init"]);
    expect(r.out).toContain("keep      tsconfig.json  (theme.tokens.d.ts is covered by the default include)");
    expect(rd(none, "tsconfig.json")).toBe('{ "compilerOptions": { "strict": true, "paths": { "@refract-theme": ["./refract/index"], "@refract-theme/*": ["./refract/*"] } } }\n');
    const some = project({ "package.json": '{"name":"acme-web","dependencies":{"next":"15.0.0"}}', "tsconfig.json": '{ "include": ["src"] }\n', "app/layout.tsx": "" }, { link: true });
    await run(some, ["init"]);
    expect(jsonc(rd(some, "tsconfig.json")).include).toEqual(["src", "theme.tokens.d.ts"]);
  });
  it("comments survive: a trailing comment on the last member, a comment before a comma, a trailing comma", async () => {
    const tsconfig = `{
  "compilerOptions": {
    "strict": true // keep this note
  },
  "include": ["src"] /* and this */,
}
`;
    const dir = project({ "package.json": '{"name":"acme-web","dependencies":{"next":"15.0.0"}}', "tsconfig.json": tsconfig, "app/layout.tsx": "" }, { link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    const out = rd(dir, "tsconfig.json");
    expect(out).toBe(`{
  "compilerOptions": {
    "strict": true, // keep this note
    "paths": {
      "@refract-theme": ["./refract/index"],
      "@refract-theme/*": ["./refract/*"]
    }
  },
  "include": ["src", "theme.tokens.d.ts"] /* and this */,
}
`);
  });
  it("Yarn Berry: no pre* scripts and no prepare on install, so the build is inlined and postinstall is tolerant; pnpm 8 inlines too; pnpm 9 and npm use pre*", async () => {
    const mk = (packageManager: string, extra: Record<string, string> = {}): string =>
      project({ "package.json": JSON.stringify({ name: "acme-web", packageManager, scripts: { build: "tsc", typecheck: "tsc --noEmit" } }, null, 2) + "\n", ...extra }, { link: true });
    const berry = mk("yarn@4.5.0");
    await run(berry, ["init"], { userAgent: "yarn/4.5.0" });
    expect(scripts(berry)).toMatchObject({ postinstall: SOFT, build: "refract build && tsc", typecheck: "refract build && tsc --noEmit" });
    expect(scripts(berry)["prepare"]).toBeUndefined();
    expect(scripts(berry)["prebuild"]).toBeUndefined();
    const p8 = mk("pnpm@8.15.0");
    await run(p8, ["init"]);
    expect(scripts(p8)).toMatchObject({ prepare: SOFT, build: "refract build && tsc", typecheck: "refract build && tsc --noEmit" });
    expect(scripts(p8)["prebuild"]).toBeUndefined();
    const p8rc = mk("pnpm@8.15.0", { ".npmrc": "enable-pre-post-scripts=true\n" });
    await run(p8rc, ["init"]);
    expect(scripts(p8rc)).toMatchObject({ prebuild: "refract build", pretypecheck: "refract build", build: "tsc" });
    const p9 = mk("pnpm@9.1.0");
    await run(p9, ["init"]);
    expect(scripts(p9)).toMatchObject({ prepare: SOFT, prebuild: "refract build", pretypecheck: "refract build", build: "tsc" });
    const p9off = mk("pnpm@9.1.0", { ".npmrc": "enable-pre-post-scripts=false\n" });
    await run(p9off, ["init"]);
    expect(scripts(p9off)["build"]).toBe("refract build && tsc");
    const npm = mk("npm@10.0.0");
    await run(npm, ["init"]);
    expect(scripts(npm)).toMatchObject({ prepare: SOFT, prebuild: "refract build", build: "tsc" });
  });
  it("an existing prepare runs first; a strict prepare from an earlier run is made tolerant; a second run leaves both", async () => {
    const dir = project({ "package.json": JSON.stringify({ name: "acme-web", scripts: { prepare: "husky" } }, null, 2) + "\n" }, { link: true });
    await run(dir, ["init"]);
    expect(scripts(dir)["prepare"]).toBe(`husky && (${SOFT})`);
    const strict = project({ "package.json": JSON.stringify({ name: "acme-web", scripts: { prepare: "refract build" } }, null, 2) + "\n" }, { link: true });
    await run(strict, ["init"]);
    expect(scripts(strict)["prepare"]).toBe(SOFT);
  });
  it("the tolerant script text works in sh and is only characters cmd.exe reads the same", () => {
    const text = softScript("husky");
    expect(text).toBe(`husky && (${SOFT})`);
    // posix: run the text with `refract` standing in as a command that fails, one that succeeds and one that is not installed
    const sh = (refract: string): number => spawnSync("sh", ["-c", softScript(undefined).replace("refract", refract)]).status ?? -1;
    expect(sh("true")).toBe(0);
    expect(sh("false")).toBe(0);
    expect(sh("a-command-that-does-not-exist-refract")).toBe(0);
    const chained = (first: string, refract: string): number => spawnSync("sh", ["-c", softScript(first).replace("refract", refract)]).status ?? -1;
    expect(chained("false", "true")).toBe(1);
    expect(chained("true", "false")).toBe(0);
    // win32: cmd.exe has no $, quotes, `;` or backticks in these scripts, and `&&`, `||`, `( )` and `exit 0` mean the same there
    for (const t of [softScript(undefined), softScript("husky"), softScript("node scripts/prepare.mjs")]) {
      expect(t).toMatch(/^[\w\s./&|()-]+$/);
      expect(t).not.toMatch(/[$'"`;<>^%]/);
      expect((t.match(/\(/g) ?? []).length).toBe((t.match(/\)/g) ?? []).length);
      expect(t.endsWith("|| exit 0") || t.endsWith("|| exit 0)")).toBe(true);
    }
  });
  it("sort-keys: off for the theme files when it is on; a commented-out rule and another plugin's rule are not it; defineConfig, tseslint.config and an exported identifier are read", async () => {
    const shapes: Record<string, string> = {
      array: 'export default [\n  { rules: { "sort-keys": "error" } },\n];\n',
      define: 'import { defineConfig } from "eslint/config";\nexport default defineConfig([\n  { rules: { "sort-keys": ["error", "asc"] } },\n]);\n',
      tseslint: 'import tseslint from "typescript-eslint";\nexport default tseslint.config(\n  { rules: { "sort-keys": "warn" } },\n  { files: ["**/*.ts"] },\n);\n',
      identifier: "const config = [\n  { rules: { 'sort-keys': 'error' } },\n];\n\nexport default config;\n",
    };
    for (const [name, text] of Object.entries(shapes)) {
      const dir = project({ "package.json": '{"name":"acme-web"}', "eslint.config.js": text }, { link: true });
      const r = await run(dir, ["init"]);
      const out = rd(dir, "eslint.config.js");
      expect(parses("eslint.config.js", out), name).toBe(true);
      expect(out, name).toMatch(/files: \[["']theme\.ts["'], ["']\*\*\/\*\.theme\.ts["']\], rules: \{ ["']?sort-keys["']?: ["']off["'] \}/);
      expect(out, name).toMatch(/ignores: \[["']refract\/["'], ["']\*\.tokens\.d\.ts["']\]/);
      expect(todoLines(r.out).filter((l) => l.includes("eslint")), name).toEqual([]);
    }
    for (const text of ['export default [\n  // { rules: { "sort-keys": "error" } },\n  { rules: { semi: "error" } },\n];\n', 'export default [\n  { rules: { "perfectionist/sort-keys": "error" } },\n];\n', '/* "sort-keys": "error" */\nexport default [{ rules: { "sort-keys": "off" } }];\n']) {
      const dir = project({ "package.json": '{"name":"acme-web"}', "eslint.config.js": text }, { link: true });
      await run(dir, ["init"]);
      expect(rd(dir, "eslint.config.js")).not.toContain("theme.ts");
    }
  });
  it("an ESLint config of another shape is printed; an edit whose result would not parse is printed and nothing is written", async () => {
    const other = project({ "package.json": '{"name":"acme-web"}', "eslint.config.js": 'import x from "y";\nexport default x({ rules: { "sort-keys": "error" } });\n' }, { link: true });
    const r = await run(other, ["init"]);
    expect(rd(other, "eslint.config.js")).toContain("x({");
    expect(todoLines(r.out).join("\n")).toContain("eslint.config.js: add `refract/` and `*.tokens.d.ts` to the ignores");
    const broken = project({ "package.json": '{"name":"acme-web"}', "eslint.config.js": "export default [ { a: 1 } { b: 2 } ];\n" }, { link: true });
    const b = await run(broken, ["init"]);
    expect(b.code, b.out + b.err).toBe(0);
    expect(rd(broken, "eslint.config.js")).toBe("export default [ { a: 1 } { b: 2 } ];\n");
    expect(todoLines(b.out).join("\n")).toContain("eslint.config.js: add");
  });
  it("Biome: the installed version decides (2 includes with !, 1 ignore, unknown prints); no $schema is needed", async () => {
    const biome = (version: string | undefined): string => {
      const files: Record<string, string> = { "package.json": '{"name":"acme-web"}', "biome.json": '{\n  "files": {\n    "includes": ["src/**"]\n  }\n}\n' };
      if (version !== undefined) files["node_modules/@biomejs/biome/package.json"] = JSON.stringify({ name: "@biomejs/biome", version });
      return project(files, { link: true });
    };
    const v2 = biome("2.1.0");
    await run(v2, ["init"]);
    expect(jsonc(rd(v2, "biome.json")).files.includes).toEqual(["src/**", "!refract", "!**/*.tokens.d.ts"]);
    const v1 = project({ "package.json": '{"name":"acme-web"}', "biome.json": '{ "files": { "ignore": ["dist"] } }\n', "node_modules/@biomejs/biome/package.json": '{"version":"1.9.4"}' }, { link: true });
    await run(v1, ["init"]);
    expect(jsonc(rd(v1, "biome.json")).files.ignore).toEqual(["dist", "refract", "**/*.tokens.d.ts"]);
    const unknown = biome(undefined);
    const r = await run(unknown, ["init"]);
    expect(rd(unknown, "biome.json")).toBe('{\n  "files": {\n    "includes": ["src/**"]\n  }\n}\n');
    expect(todoLines(r.out).join("\n")).toContain("biome.json: add");
  });
  it("a paths plugin counts only when the Vite config uses it; one only listed in package.json does not", async () => {
    const used = project({}, { fixture: "wire-vite-paths", link: true });
    const before = rd(used, "vite.config.ts");
    await run(used, ["init"]);
    // no alias is added (the paths plugin reads the tsconfig); the bundler plugin is
    expect(rd(used, "vite.config.ts")).not.toContain("fileURLToPath");
    expect(rd(used, "vite.config.ts")).toBe(before.replace("plugins: [tsconfigPaths()]", "plugins: [tsconfigPaths(), refract()]").replace('import tsconfigPaths from "vite-tsconfig-paths";', 'import tsconfigPaths from "vite-tsconfig-paths";\nimport { refract } from "@refractkit/vite";'));
    expect(rd(used, "src/main.tsx")).toContain('import "@refract-theme/theme.css";');
    const listed = project({ "vite.config.ts": 'import { defineConfig } from "vite";\n\nexport default defineConfig({\n  plugins: [],\n});\n' }, { fixture: "wire-vite-paths", link: true });
    await run(listed, ["init"]);
    expect(rd(listed, "vite.config.ts")).toContain('"@refract-theme": fileURLToPath(new URL("./refract", import.meta.url))');
  });
  it("a Vite config that is not a plain object is printed, and the CSS import is the relative one", async () => {
    const dir = project({ "vite.config.ts": "export default () => ({});\n", "src/main.tsx": "import './a';\n" }, { fixture: "wire-vite", link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(dir, "vite.config.ts")).toBe("export default () => ({});\n");
    expect(todoLines(r.out).join("\n")).toContain('vite.config.ts: add `resolve.alias["@refract-theme"]');
    expect(rd(dir, "src/main.tsx")).toBe("import '../refract/theme.css';\nimport './a';\n");
  });
  it("the CSS import goes after directives and leading comments, in the file's style, never splitting a trailing comment", () => {
    expect(insertFirstImport('"use client";\n\nimport a from "a";\n', 'import "@t/x.css";')).toBe('"use client";\n\nimport "@t/x.css";\nimport a from "a";\n');
    expect(insertFirstImport("// header\n/* block\n   import fake */\nimport a from 'a' // trailing\n", "import '@t/x.css'")).toBe("// header\n/* block\n   import fake */\nimport '@t/x.css'\nimport a from 'a' // trailing\n");
    expect(insertFirstImport("'use client'\nexport const a = 1;\n", "import '@t/x.css'")).toBe("'use client'\nimport '@t/x.css'\nexport const a = 1;\n");
    expect(insertFirstImport("export const a = 1;\n", 'import "@t/x.css";')).toBe('import "@t/x.css";\n\nexport const a = 1;\n');
    expect(insertFirstImport("import a from 'a'\r\nimport b from 'b'\r\n", "import '@t/x.css'")).toBe("import '@t/x.css'\r\nimport a from 'a'\r\nimport b from 'b'\r\n");
  });
  it("a part that throws is printed and init does not crash", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}' });
    const plan = await planWiring({ cwd: dir, pkg: {}, framework: "plain", manager: "npm", exec: "npx" });
    expect(plan.items.some((x) => x.kind === "not-yet" && x.what.startsWith("package.json:") && x.what.includes("could not be planned"))).toBe(false);
    rmSync(join(dir, "package.json"));
    const broken = await planWiring({ cwd: dir, pkg: {}, framework: "plain", manager: "npm", exec: "npx" });
    expect(broken.items.some((x) => x.kind === "not-yet" && x.what.startsWith("package.json:") && x.what.includes("could not be planned"))).toBe(true);
    expect(broken.files.get(".gitignore")).toContain("/refract/");
  });
  it("plain HTML gets the stylesheet link in <head>; a second run adds nothing", async () => {
    const dir = project({}, { fixture: "wire-html", link: true });
    withDeps(dir);
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(dir, "index.html")).toContain('    <title>Acme</title>\n    <link rel="stylesheet" href="/refract/theme.css">\n  </head>');
    const snap = snapshot(dir);
    expect((await run(dir, ["init"])).out).toContain("nothing to do");
    expect(snapshot(dir)).toEqual(snap);
  });
  it("a package.json with CRLF and tabs keeps both", async () => {
    const dir = project({ "package.json": '{\r\n\t"name": "acme-web",\r\n\t"dependencies": { "next": "15.0.0" }\r\n}\r\n', "app/layout.tsx": "" }, { link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(dir, "package.json")).toBe(`{\r\n\t"name": "acme-web",\r\n\t"dependencies": { "next": "15.0.0" },\r\n\t"scripts": {\r\n\t\t"prepare": "${SOFT}",\r\n\t\t"theme:build": "refract build",\r\n\t\t"theme:dev": "refract build --watch"\r\n\t}\r\n}\r\n`);
  });
  it("wrapDev wraps one known command with its flags and nothing else", () => {
    expect(wrapDev("next dev --turbopack")).toBe("refract dev -- next dev --turbopack");
    expect(wrapDev("next dev -p 4000")).toBe("refract dev -- next dev -p 4000");
    expect(wrapDev("vite")).toBe("refract dev -- vite");
    expect(wrapDev("vite --port 3000")).toBe("refract dev -- vite --port 3000");
    expect(wrapDev("astro dev")).toBe("refract dev -- astro dev");
    for (const no of ["vite build", "next build", "vite && echo hi", "next dev; echo", "next dev | cat", "PORT=3 next dev", "cross-env A=1 next dev", "node server.js", 'next dev --x "a b"', "nuxt dev", ""]) expect(wrapDev(no), no).toBeUndefined();
  });
  it("a dev script that cannot be wrapped is left and the lines say to run build --watch beside it", async () => {
    const dir = project({ "package.json": '{"name":"acme-web","scripts":{"dev":"vite && echo started"},"devDependencies":{"vite":"6.0.0"}}' }, { link: true });
    const r = await run(dir, ["init"]);
    expect(scripts(dir)["dev"]).toBe("vite && echo started");
    expect(r.out).toContain("run `npx refract build --watch` beside it");
  });
});

describe("9. monorepos (step 198a): init --theme and init --app", () => {
  const V = (JSON.parse(readFileSync(join(PKG, "package.json"), "utf8")) as { version: string }).version;
  const ARGS = ["init", "--theme", "packages/ui", "--app", "apps/web", "--app", "apps/admin"];
  const both = (dir: string): void => {
    for (const p of ["packages/ui", "apps/web", "apps/admin"]) if (existsSync(join(dir, p, "package.json"))) withDeps(join(dir, p));
  };
  it("pnpm: the theme package gets theme.ts, config, prepare and tsconfig include; each app gets its config with the prefix and step 197's wiring; the app's real build prints --acme- and writes nothing under the theme package", async () => {
    const dir = project({}, { fixture: "monorepo-pnpm", link: true });
    const r = await run(dir, ARGS);
    expect(r.code, r.out + r.err).toBe(0);
    // pnpm takes several --filter in one command, and the packages that get the same list share it: the theme package takes the core and the CSS adapter; the Next app also takes @refractkit/next and the Vite app @refractkit/vite, so each is its own command
    expect(r.calls.map((c) => [c.cmd, c.args.filter((a) => !a.startsWith("@refractkit/")), c.cwd])).toEqual([
      ["pnpm", ["add", "-D", "--filter", "acme-ui"], dir],
      ["pnpm", ["add", "-D", "--filter", "acme-web"], dir],
      ["pnpm", ["add", "-D", "--filter", "acme-admin"], dir],
    ]);
    // the theme package
    const ui = join(dir, "packages", "ui");
    expect(rd(ui, "theme.ts")).toBe(themeText(CORE));
    // `adapters: []` (Q1099): the package prints nothing; a prefix only when its name gives none
    expect(rd(ui, "refract.config.ts")).toBe(`import type { RefractConfig } from "${CORE}/config";\n\nexport default {\n  // this package prints nothing: each app builds its own output from the theme\n  adapters: [],\n} satisfies RefractConfig;\n`);
    expect(scripts(ui)).toEqual({ prepare: SOFT });
    // the token types and the theme file are in the include, and the package has the alias (Q1101)
    expect(jsonc(rd(ui, "tsconfig.json")).include).toEqual(["src", "theme.tokens.d.ts", "theme.ts"]);
    expect(jsonc(rd(ui, "tsconfig.json")).compilerOptions.paths).toEqual({ "@refract-theme": ["./refract/index"], "@refract-theme/*": ["./refract/*"] });
    expect(rd(ui, ".gitignore")).toBe("# refract\n/refract/\n*.tokens.d.ts\n");
    expect(JSON.parse(rd(ui, "package.json")).scripts.prebuild).toBeUndefined();
    // each app: web builds the shared theme, admin its own, which extends it (the example's shape)
    const cfg = (theme: string): string => `import type { RefractConfig } from "${CORE}/config";\n\nexport default {\n  prefix: "acme",\n  themes: [{ theme: ${JSON.stringify(theme)} }],\n} satisfies RefractConfig;\n`;
    const web = join(dir, "apps", "web");
    const admin = join(dir, "apps", "admin");
    expect(rd(web, "refract.config.ts")).toBe(cfg("../../packages/ui/theme.ts"));
    expect(rd(admin, "refract.config.ts")).toBe(cfg("./theme.ts"));
    for (const a of [web, admin]) expect(scripts(a)).toMatchObject({ prepare: SOFT, prebuild: "refract build", "theme:build": "refract build" });
    // the edge from the app to the theme package (Q1100), after the existing members
    for (const a of [web, admin]) expect(JSON.parse(rd(a, "package.json")).devDependencies).toMatchObject({ "acme-ui": "workspace:*" });
    expect(Object.keys(JSON.parse(rd(admin, "package.json")).devDependencies)).toEqual(["vite", "acme-ui"]);
    // web's theme is in another package: the token types are not its own (Q320); admin builds a theme of its own folder
    expect(rd(web, ".gitignore")).toBe("# refract\n/refract/\n");
    expect(jsonc(rd(web, "tsconfig.json")).include).toEqual(JSON.parse(readFileSync(join(FIXTURES, "monorepo-pnpm", "apps", "web", "tsconfig.json"), "utf8")).include);
    expect(rd(admin, ".gitignore")).toBe("# refract\n/refract/\n*.tokens.d.ts\n");
    expect(jsonc(rd(admin, "tsconfig.json")).include).toEqual(["src", "theme.tokens.d.ts"]);
    // admin's own theme.ts is kept as it is
    expect(rd(admin, "theme.ts")).toBe(readFileSync(join(FIXTURES, "monorepo-pnpm", "apps", "admin", "theme.ts"), "utf8"));
    expect(existsSync(join(web, "theme.ts"))).toBe(false);
    expect(scripts(join(dir, "apps", "web"))["dev"]).toBe("next dev"); // @refractkit/next runs the watch
    expect(jsonc(rd(join(dir, "apps", "web"), "tsconfig.json")).compilerOptions.paths).toEqual({ "@refract-theme": ["./refract/index"], "@refract-theme/*": ["./refract/*"] });
    expect(rd(join(dir, "apps", "web"), "app/layout.tsx").split("\n")[0]).toBe('import "@refract-theme/theme.css";');
    expect(rd(join(dir, "apps", "admin"), "src/main.tsx").split("\n")[0]).toBe('import "@refract-theme/theme.css";');
    expect(rd(join(dir, "apps", "admin"), "vite.config.ts")).toContain("@refract-theme");
    // the root is never touched
    expect(rd(dir, "package.json")).toBe(readFileSync(join(FIXTURES, "monorepo-pnpm", "package.json"), "utf8"));
    expect(existsSync(join(dir, "theme.ts"))).toBe(false);
    // the real builds: an app prints into its own folder and writes nothing under the theme package
    // init ran each app's first build, as a single app's init does
    expect(existsSync(join(dir, "apps", "web", "refract", "theme.css"))).toBe(true);
    expect(existsSync(join(dir, "apps", "admin", "refract", "theme.css"))).toBe(true);
    const before = snapshot(ui);
    const b = await run(join(dir, "apps", "web"), ["build"]);
    expect(b.code, b.out + b.err).toBe(0);
    expect(rd(join(dir, "apps", "web"), "refract/theme.css")).toMatch(/--acme-color-brand\s*:/);
    expect(snapshot(ui)).toEqual(before);
    // the theme package's own build (its prepare) checks the theme and writes its token types and declarations only (Q1099, Q1101): no CSS, no JS
    const u = await run(ui, ["build"]);
    expect(u.code, u.out + u.err).toBe(0);
    expect(existsSync(join(ui, "theme.tokens.d.ts"))).toBe(true);
    expect(existsSync(join(ui, "refract", "index.d.ts"))).toBe(true);
    expect(existsSync(join(ui, "refract", "theme.css"))).toBe(false);
    expect(existsSync(join(ui, "refract", "index.js"))).toBe(false);
    const c = await run(join(dir, "apps", "admin"), ["build"]);
    expect(c.code, c.out + c.err).toBe(0);
    expect(rd(join(dir, "apps", "admin"), "refract/theme.css")).toMatch(/--acme-color-brand\s*:/);
    expect(rd(join(dir, "apps", "admin"), "refract/theme.css")).toContain("--acme-color-brand: oklch(0.4882");
  });
  it("a build with `adapters: []` exits 0, writes no CSS or JS and still reports theme errors (a theme with errors writes no types and no folder)", async () => {
    const ok = project({ "package.json": '{"name":"acme-ui"}', "refract.config.ts": "export default { adapters: [] };\n", "theme.ts": "export default { colors: { brand: '#111111' } };\n" }, { link: true });
    const r = await run(ok, ["build"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(existsSync(join(ok, "refract", "theme.css"))).toBe(false);
    expect(existsSync(join(ok, "theme.tokens.d.ts"))).toBe(true);
    const bad = project({ "package.json": '{"name":"acme-ui"}', "refract.config.ts": "export default { adapters: [] };\n", "theme.ts": 'export default { components: { x: { element: "div", css: { color: { ref: "colors.nothing" } } } } };\n' }, { link: true });
    const b = await run(bad, ["build"]);
    expect(b.code, b.out + b.err).toBe(1);
    expect(existsSync(join(bad, "refract"))).toBe(false);
    expect(existsSync(join(bad, "theme.tokens.d.ts"))).toBe(false);
    // no `adapters` key: the CLI default still prints CSS
    const dflt = project({ "package.json": '{"name":"acme-ui"}', "refract.config.ts": 'export default { prefix: "acme" };\n', "theme.ts": "export default { colors: { brand: '#111111' } };\n" }, { link: true });
    expect((await run(dflt, ["build"])).code).toBe(0);
    expect(existsSync(join(dflt, "refract", "theme.css"))).toBe(true);
  });
  it("the package install lines name the packages at this version", async () => {
    const dir = project({}, { fixture: "monorepo-pnpm", link: true });
    const r = await run(dir, ARGS);
    const lists = r.calls.map((c) => c.args.filter((a) => a.startsWith("@refractkit/")));
    expect(lists).toEqual([[`${CORE}@${lineRange(V)}`, `@refractkit/css@${lineRange(V)}`], [`${CORE}@${lineRange(V)}`, `@refractkit/css@${lineRange(V)}`, `@refractkit/next@${NEXT_PLUGIN_RANGE}`], [`${CORE}@${lineRange(V)}`, `@refractkit/css@${lineRange(V)}`, `@refractkit/vite@${VITE_PLUGIN_RANGE}`]]);
  });
  it("a second run writes nothing (bytes equal) and lists everything present; --dry-run writes nothing", async () => {
    const dir = project({}, { fixture: "monorepo-pnpm", link: true });
    both(dir);
    const d = await run(dir, [...ARGS, "--dry-run"]);
    expect(d.code, d.out + d.err).toBe(0);
    expect(d.calls).toEqual([]);
    expect(d.out).toContain("dry run: nothing installed or written");
    expect(d.out).toContain("write     packages/ui/theme.ts");
    expect(d.out).toContain("write     apps/web/refract.config.ts");
    expect(d.out).toContain('+ "prepare": "refract build --soft || exit 0"');
    expect(existsSync(join(dir, "packages", "ui", "theme.ts"))).toBe(false);
    const first = await run(dir, ARGS);
    expect(first.code, first.out + first.err).toBe(0);
    expect(first.calls).toEqual([]);
    const snap = snapshot(dir);
    const again = await run(dir, ARGS);
    expect(again.code, again.out + again.err).toBe(0);
    expect(again.calls).toEqual([]);
    expect(again.out).toContain("nothing to do");
    expect(again.out).toContain("keep      packages/ui/theme.ts  (exists: kept)");
    expect(again.out).toContain("keep      apps/web/refract.config.ts  (a config exists: kept)");
    expect(again.out).toContain("keep      apps/admin/package.json  (script prepare present)");
    expect(snapshot(dir)).toEqual(snap);
    const json = await run(dir, [...ARGS, "--json"]);
    expect(JSON.parse(json.out).result).toMatchObject({ monorepo: true, nothingToDo: true, packages: [{ path: "packages/ui", role: "theme" }, { path: "apps/web", role: "app", prefix: "acme" }, { path: "apps/admin", role: "app" }] });
  });
  it("--app alone takes the default theme package when it has a theme.ts; the app= form and paths relative to the cwd work from inside the workspace", async () => {
    const dir = project({ "packages/ui/theme.ts": "export default {};\n" }, { fixture: "monorepo-pnpm", link: true });
    const r = await run(dir, ["init", "--app=apps/web"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(join(dir, "apps", "web"), "refract.config.ts")).toContain('themes: [{ theme: "../../packages/ui/theme.ts" }]');
    expect(existsSync(join(dir, "packages", "ui", "refract.config.ts"))).toBe(false);
    // from inside the workspace: paths are relative to the cwd
    const apps = join(dir, "apps");
    const inner = await run(apps, ["init", "--app", "admin", "--theme", "../packages/ui"]);
    expect(inner.code, inner.out + inner.err).toBe(0);
    // admin has a theme of its own, which its config names
    expect(rd(join(apps, "admin"), "refract.config.ts")).toContain('themes: [{ theme: "./theme.ts" }]');
    expect(inner.out).toContain("keep      ../packages/ui/theme.ts  (exists: kept)");
    expect(inner.out).toContain("edit      ../packages/ui/package.json  (script prepare)");
  });
  it("init in an app folder whose config points at another package's theme re-runs --app there: the wiring is repaired, the config kept", async () => {
    const dir = project({}, { fixture: "monorepo-pnpm", link: true });
    both(dir);
    expect((await run(dir, ARGS)).code).toBe(0);
    const web = join(dir, "apps", "web");
    const config = rd(web, "refract.config.ts");
    writeFileSync(join(web, "package.json"), rd(web, "package.json").replace(/"prebuild": "refract build",?\s*/, ""));
    expect(scripts(web)["prebuild"]).toBeUndefined();
    const r = await run(web, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(existsSync(join(web, "theme.ts"))).toBe(false);
    expect(r.out).toContain("keep      refract.config.ts  (a config exists: kept)");
    expect(scripts(web)["prebuild"]).toBe("refract build");
    expect(rd(web, "refract.config.ts")).toBe(config);
  });
  it("the prefix comes from the theme package's config when it writes one, else from its name; a name that gives none writes the suggestion in both", async () => {
    const dir = project({ "packages/ui/refract.config.ts": 'export default { prefix: "zz" };\n' }, { fixture: "monorepo-pnpm", link: true });
    const r = await run(dir, ["init", "--app", "apps/web"]);
    expect(r.code, r.out + r.err).toBe(2); // no theme.ts there yet: the default theme package is not usable
    writeFileSync(join(dir, "packages/ui/theme.ts"), "export default {};\n");
    const ok = await run(dir, ["init", "--app", "apps/web"]);
    expect(ok.code, ok.out + ok.err).toBe(0);
    expect(rd(join(dir, "apps", "web"), "refract.config.ts")).toContain('prefix: "zz"');
    const odd = project({ "packages/ui/package.json": '{"name":"123"}' }, { fixture: "monorepo-pnpm", link: true });
    expect((await run(odd, ARGS)).code).toBe(0);
    expect(rd(join(odd, "packages", "ui"), "refract.config.ts")).toContain('prefix: "app"');
    expect(rd(join(odd, "apps", "web"), "refract.config.ts")).toContain('prefix: "app"');
  });
  it("errors: --app with no theme package found, --app to a folder without package.json, the workspace root alone, the root as a package", async () => {
    const dir = project({}, { fixture: "monorepo-pnpm", link: true });
    const before = listing(dir);
    const none = await run(dir, ["init", "--app", "apps/web"]);
    expect(none.code).toBe(2);
    expect(none.err).toContain("cli.init-no-theme-package");
    expect(none.err).toContain("--theme");
    const nopkg = await run(dir, ["init", "--theme", "packages/ui", "--app", "apps/nothing"]);
    expect(nopkg.code).toBe(2);
    expect(nopkg.err).toContain("cli.init-no-package");
    expect(nopkg.err).toContain("apps/nothing");
    const root = await run(dir, ["init"]);
    expect(root.code).toBe(2);
    expect(root.err).toContain("cli.init-workspace-root");
    expect(root.err).toContain("--theme");
    expect(root.err).toContain("--app");
    const asTheme = await run(dir, ["init", "--theme", "."]);
    expect(asTheme.code).toBe(2);
    expect(asTheme.err).toContain("workspace root");
    const odd = await run(dir, ["init", "--theme", "packages/ui", "--starter"]);
    expect(odd.code).toBe(2);
    expect((await run(dir, ["init", "--app"])).code).toBe(2);
    expect(listing(dir)).toEqual(before);
    expect([none, nopkg, root, asTheme, odd].flatMap((r) => r.calls)).toEqual([]);
  });
  it("npm: the install line is npm install -D -w <path>, printed under --dry-run, from the workspace root", async () => {
    const dir = project({}, { fixture: "monorepo-npm", link: true });
    const d = await run(dir, ["init", "--theme", "packages/ui", "--app", "apps/web", "--dry-run"]);
    expect(d.code, d.out + d.err).toBe(0);
    // npm takes several -w in one command, and the packages that get the same list share it: the Next app also takes @refractkit/next, so each is its own command
    expect(d.out).toContain(`install   npm install -D -w packages/ui ${CORE}@${lineRange(V)} @refractkit/css@${lineRange(V)}`);
    expect(d.out).toContain(`install   npm install -D -w apps/web ${CORE}@${lineRange(V)} @refractkit/css@${lineRange(V)} @refractkit/next@${NEXT_PLUGIN_RANGE}`);
    expect(d.calls).toEqual([]);
    const r = await run(dir, ["init", "--theme", "packages/ui", "--app", "apps/web"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.calls.map((c) => [c.cmd, c.args.filter((a) => !a.startsWith("@refractkit/")), c.cwd])).toEqual([["npm", ["install", "-D", "-w", "packages/ui"], dir], ["npm", ["install", "-D", "-w", "apps/web"], dir]]);
    expect(JSON.parse(rd(join(dir, "apps", "web"), "package.json")).devDependencies).toEqual({ "acme-ui": "*" });
    expect(rd(join(dir, "apps", "web"), "refract.config.ts")).toContain('themes: [{ theme: "../../packages/ui/theme.ts" }]');
  });
  it("yarn and bun install lines; a failing install is exit 1 and nothing is written", async () => {
    const yarn = project({ "packages/ui/package.json": '{"name":"acme-ui"}' }, { fixture: "monorepo-npm", link: true });
    writeFileSync(join(yarn, "package.json"), '{"name":"r","private":true,"workspaces":["apps/*","packages/*"],"packageManager":"yarn@1.22.22"}');
    const y = await run(yarn, ["init", "--theme", "packages/ui", "--dry-run"]);
    expect(y.out).toContain(`install   yarn workspace acme-ui add -D ${CORE}@${lineRange(V)}`);
    const bun = project({ "bun.lock": "" }, { fixture: "monorepo-npm", link: true });
    const b = await run(bun, ["init", "--theme", "packages/ui", "--dry-run"]);
    expect(b.out).toContain(`install   bun add -d ${CORE}@${lineRange(V)}`);
    const dir = project({}, { fixture: "monorepo-pnpm", link: true });
    const before = listing(dir);
    const bad = await run(dir, ARGS, { code: 1 });
    expect(bad.code).toBe(1);
    expect(bad.err).toContain("cli.init-install-failed");
    expect(listing(dir)).toEqual(before);
  });
  it("the example-shaped fixture's plan: every package with the tolerant prepare, prefix acme, the web app on ../../packages/ui/theme.ts", async () => {
    const dir = project({}, { fixture: "monorepo-pnpm", link: true });
    const j = await run(dir, [...ARGS, "--dry-run", "--json"]);
    const res = JSON.parse(j.out).result as R;
    for (const p of res.packages as R[]) expect(JSON.stringify(p.changes)).toContain(SOFT);
    expect((res.packages as R[]).filter((p) => p.role === "app").map((p) => p.prefix)).toEqual(["acme", "acme"]);
  });
  it("the scripts follow the workspace root's manager: a Yarn 4 root gives postinstall and an inlined build, a root pinned to pnpm 8 inlines", async () => {
    const yarn = project({}, { fixture: "monorepo-npm", link: true });
    writeFileSync(join(yarn, "package.json"), '{"name":"r","private":true,"workspaces":["apps/*","packages/*"],"packageManager":"yarn@4.5.0"}');
    const y = await run(yarn, ["init", "--theme", "packages/ui", "--app", "apps/web", "--dry-run"]);
    expect(y.code, y.out + y.err).toBe(0);
    const yr = await run(yarn, ["init", "--theme", "packages/ui", "--app", "apps/web"]);
    expect(yr.code, yr.out + yr.err).toBe(0);
    expect(scripts(join(yarn, "packages", "ui"))).toEqual({ postinstall: SOFT });
    const web = scripts(join(yarn, "apps", "web"));
    expect(web["postinstall"]).toBe(SOFT);
    expect(web["prepare"]).toBeUndefined();
    expect(web["prebuild"]).toBeUndefined();
    expect(web["build"]).toBe("refract build && next build");
    expect(JSON.parse(rd(join(yarn, "apps", "web"), "package.json")).devDependencies["acme-ui"]).toBe("workspace:*");
    const old = project({}, { fixture: "monorepo-pnpm", link: true });
    writeFileSync(join(old, "package.json"), '{"name":"r","private":true,"packageManager":"pnpm@8.15.0"}');
    expect((await run(old, ["init", "--theme", "packages/ui", "--app", "apps/web"])).code).toBe(0);
    const w8 = scripts(join(old, "apps", "web"));
    expect(w8["prebuild"]).toBeUndefined();
    expect(w8["build"]).toBe("refract build && next build");
    expect(w8["prepare"]).toBe(SOFT);
  });
  it("a folder the workspace's patterns do not list is exit 2 naming the file to add it to; nothing is written", async () => {
    const dir = project({ "tooling/theme/package.json": '{"name":"acme-theme"}' }, { fixture: "monorepo-pnpm", link: true });
    const before = listing(dir);
    const r = await run(dir, ["init", "--theme", "tooling/theme", "--app", "apps/web"]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("cli.init-not-in-workspace");
    expect(r.err).toContain("tooling/theme");
    expect(r.err).toContain("pnpm-workspace.yaml");
    expect(r.calls).toEqual([]);
    expect(listing(dir)).toEqual(before);
    const npm = project({ "tooling/app/package.json": '{"name":"acme-app"}' }, { fixture: "monorepo-npm", link: true });
    const n = await run(npm, ["init", "--theme", "packages/ui", "--app", "tooling/app"]);
    expect(n.code).toBe(2);
    expect(n.err).toContain("workspaces in package.json");
    expect(isWorkspaceMember(npm, join(npm, "packages", "ui"))).toBe(true);
  });
  it("a kept config is not rewritten and a warning names what differs: the prefix, or a theme that does not reach the theme package", async () => {
    const dir = project({ "apps/web/refract.config.ts": 'export default { prefix: "zz", themes: [{ theme: "./theme.ts" }] };\n', "apps/web/theme.ts": "export default { colors: { brand: '#111111' } };\n" }, { fixture: "monorepo-pnpm", link: true });
    const r = await run(dir, ["init", "--theme", "packages/ui", "--app", "apps/web", "--dry-run"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.out).toContain('warning   apps/web/refract.config.ts is kept, and its prefix is "zz": the theme package\'s is "acme"');
    expect(r.out).toContain("its theme apps/web/theme.ts does not import the theme package acme-ui");
    // the admin theme of the example imports it: no warning
    const ok = await run(dir, ["init", "--theme", "packages/ui", "--app", "apps/admin", "--dry-run"]);
    expect(ok.out).not.toContain("warning");
    // a config that names another theme out of the folder
    const other = project({ "apps/web/refract.config.ts": 'export default { prefix: "acme", themes: [{ theme: "../admin/theme.ts" }] };\n' }, { fixture: "monorepo-pnpm", link: true });
    const o = await run(other, ["init", "--theme", "packages/ui", "--app", "apps/web", "--dry-run"]);
    expect(o.out).toContain("its config points at apps/admin/theme.ts, not at the theme package acme-ui");
  });
  it("--app finds the theme package from a workspace package whose config has adapters: [] (not only packages/ui), from the workspace root", async () => {
    const dir = project({ "packages/tokens/package.json": '{"name":"acme-tokens"}', "packages/tokens/theme.ts": "export default {};\n", "packages/tokens/refract.config.ts": "export default { adapters: [] };\n" }, { fixture: "monorepo-pnpm", link: true });
    const r = await run(join(dir, "apps"), ["init", "--app", "web"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(join(dir, "apps", "web"), "refract.config.ts")).toContain('themes: [{ theme: "../../packages/tokens/theme.ts" }]');
    expect(rd(join(dir, "apps", "web"), "refract.config.ts")).toContain('prefix: "acme"');
    expect(JSON.parse(rd(join(dir, "apps", "web"), "package.json")).devDependencies["acme-tokens"]).toBe("workspace:*");
    // two of them: an error naming both and the flag
    const two = project({ "packages/tokens/package.json": '{"name":"acme-tokens"}', "packages/tokens/theme.ts": "export default {};\n", "packages/tokens/refract.config.ts": "export default { adapters: [] };\n", "packages/ui/theme.ts": "export default {};\n", "packages/ui/refract.config.ts": "export default { adapters: [] };\n" }, { fixture: "monorepo-pnpm", link: true });
    const t = await run(two, ["init", "--app", "apps/web"]);
    expect(t.code).toBe(2);
    expect(t.err).toContain("packages/tokens");
    expect(t.err).toContain("packages/ui");
    expect(t.err).toContain("--theme");
  });
  it("the relative path is written with / on every OS, and a path across drives is refused", () => {
    expect(posixRelative("C:\\w\\apps\\web", "C:\\w\\packages\\ui\\theme.ts", path.win32)).toBe("../../packages/ui/theme.ts");
    expect(posixRelative("C:\\w\\apps\\web", "D:\\w\\packages\\ui\\theme.ts", path.win32)).toBeUndefined();
    expect(posixRelative("/w/apps/web", "/w/packages/ui/theme.ts", path.posix)).toBe("../../packages/ui/theme.ts");
  });
  it("bun installs in each package's folder (the folder is the cwd), one command per package", async () => {
    const dir = project({ "bun.lock": "" }, { fixture: "monorepo-npm", link: true });
    const r = await run(dir, ["init", "--theme", "packages/ui", "--app", "apps/web"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.calls.map((c) => [c.cmd, c.cwd])).toEqual([["bun", join(dir, "packages", "ui")], ["bun", join(dir, "apps", "web")]]);
    expect(r.calls[0]!.args.slice(0, 2)).toEqual(["add", "-d"]);
    expect(JSON.parse(rd(join(dir, "apps", "web"), "package.json")).devDependencies["acme-ui"]).toBe("workspace:*");
  });
  it("packages that need different lists get one command each", async () => {
    const dir = project({}, { fixture: "monorepo-pnpm", link: true });
    withDeps(join(dir, "packages", "ui"));
    const r = await run(dir, ARGS);
    expect(r.code, r.out + r.err).toBe(0);
    // the Next app and the Vite app need different lists (the Vite app also takes @refractkit/vite): one command each
    expect(r.calls.map((c) => c.args.filter((a) => !a.startsWith("@refractkit/")))).toEqual([["add", "-D", "--filter", "acme-web"], ["add", "-D", "--filter", "acme-admin"]]);
    const mixed = project({}, { fixture: "monorepo-pnpm", link: true });
    const p = JSON.parse(rd(join(mixed, "apps", "web"), "package.json")) as R;
    p.devDependencies = { "@refractkit/core": `^${V}` };
    writeFileSync(join(mixed, "apps", "web", "package.json"), JSON.stringify(p));
    const m = await run(mixed, ARGS);
    // the theme package and the Next app (missing only the CSS adapter) and the Vite app (also the plugin) each need a list of their own
    expect(m.calls).toHaveLength(3);
  });
  it("the re-plan after the install: nothing is pre-installed, the install adds the packages to package.json, and the files are written from that state", async () => {
    const dir = project({}, { fixture: "monorepo-pnpm", link: true });
    let out = "";
    let err = "";
    const code = await main(ARGS, {
      cwd: dir,
      stdout: { write: (t) => (out += t) },
      stderr: { write: (t) => (err += t) },
      init: {
        userAgent: "",
        run: (_cmd, _args, _cwd) => {
          for (const f of ["packages/ui", "apps/web", "apps/admin"]) {
            const file = join(dir, f, "package.json");
            const j = JSON.parse(readFileSync(file, "utf8")) as R;
            j.devDependencies = { ...j.devDependencies, [CORE]: `^${V}`, "@refractkit/css": `^${V}` };
            writeFileSync(file, `${JSON.stringify(j, null, 2)}\n`);
          }
          return 0;
        },
      },
    });
    expect(code, out + err).toBe(0);
    const web = JSON.parse(rd(join(dir, "apps", "web"), "package.json")) as R;
    expect(Object.keys(web.devDependencies)).toEqual([CORE, "@refractkit/css", "acme-ui"]);
    expect(web.scripts.prepare).toBe(SOFT);
    expect(Object.keys(web)).toEqual(["name", "private", "scripts", "dependencies", "devDependencies"]);
    expect(existsSync(join(dir, "apps", "web", "refract", "theme.css"))).toBe(true);
  });
  it("a turbo.json or nx.json at the root prints the outputs line, and edits nothing", async () => {
    const dir = project({ "turbo.json": '{ "tasks": { "build": {} } }\n' }, { fixture: "monorepo-pnpm", link: true });
    const before = rd(dir, "turbo.json");
    const r = await run(dir, [...ARGS, "--dry-run"]);
    expect(r.out).toContain('do this yourself for now: turbo.json: add "refract/**" to the outputs of the build task');
    expect((await run(dir, ARGS)).code).toBe(0);
    expect(rd(dir, "turbo.json")).toBe(before);
    const nx = project({ "nx.json": "{}\n" }, { fixture: "monorepo-pnpm", link: true });
    expect((await run(nx, [...ARGS, "--dry-run"])).out).toContain('nx.json: add "{projectRoot}/refract" to the outputs of the build target');
    expect((await run(project({}, { fixture: "monorepo-pnpm", link: true }), [...ARGS, "--dry-run"])).out).not.toContain("turbo.json");
  });
  it("without the packages installed (no node_modules), an app is not built and the line says so; --dry-run builds nothing", async () => {
    const dir = project({}, { fixture: "monorepo-pnpm" });
    const r = await run(dir, ARGS);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.out).toContain("apps/web: not built: install its packages first");
    expect(existsSync(join(dir, "apps", "web", "refract"))).toBe(false);
    const d = project({}, { fixture: "monorepo-pnpm", link: true });
    await run(d, [...ARGS, "--dry-run"]);
    expect(existsSync(join(d, "apps", "web", "refract"))).toBe(false);
  });
  it("adapters: [] in a config: the build says it checked the theme and notes the empty list, an old refract/ folder stays, and refract check has no folder finding", async () => {
    const files = { "package.json": '{"name":"acme-ui"}', "refract.config.ts": "export default { adapters: [] };\n", "theme.ts": "export default { colors: { brand: '#111111' } };\n", "refract/old.css": "/* old */\n" };
    const dir = project(files, { link: true });
    const b = await run(dir, ["build"]);
    expect(b.code, b.out + b.err).toBe(0);
    expect(b.out + b.err).toContain("checked the theme; adapters: [] prints nothing");
    expect(b.out + b.err).not.toContain("wrote 0 files");
    expect(b.out + b.err).toContain("adapters is empty: nothing is printed");
    expect(rd(dir, "refract/old.css")).toBe("/* old */\n");
    const { "refract/old.css": _old, ...clean } = files;
    const c = await run(project(clean, { link: true }), ["check"]);
    expect(c.code, c.out + c.err).toBe(0);
    expect(c.out + c.err).not.toContain("folder-missing");
  });
});

describe("10. more wiring (step 198b): Jest, unlayered app rules, .dockerignore, link: true", () => {
  /** What Jest does with a module name: the value of the first key (a regular expression, in object order) that matches it. */
  const jestPick = (mapper: Record<string, string>, name: string): string | undefined => Object.entries(mapper).find(([k]) => new RegExp(k).test(name))?.[1];
  const mapperOf = (cfg: string): Record<string, string> => (new Function("module", `${cfg}\nreturn module.exports;`)({ exports: {} }) as R)["moduleNameMapper"] as Record<string, string>;
  const NAMES = ["@refract-theme/theme.css", "@refract-theme", "@refract-theme/components/button"];
  it("Jest: a plain-object config gains the style stub, then the alias, first; the stub exists; Jest's own first-match order gives the stub for theme.css; a second run changes nothing; --dry-run writes nothing", async () => {
    const dir = project({}, { fixture: "jest-config", link: true });
    const before = snapshot(dir);
    const d = await run(dir, ["init", "--dry-run"]);
    expect(d.code, d.out + d.err).toBe(0);
    expect(snapshot(dir)).toEqual(before);
    expect(d.out).toContain("edit      jest.config.js  (moduleNameMapper: a stub for .css and .scss, then the @refract-theme alias (before any key that captures them))");
    expect(d.out).toContain("edit      test/style-stub.cjs");
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    const cfg = rd(dir, "jest.config.js");
    expect(parses("jest.config.js", cfg)).toBe(true);
    expect(cfg).toContain("moduleNameMapper: {\n    '\\\\.(css|scss)$': '<rootDir>/test/style-stub.cjs',\n    '^@refract-theme$': '<rootDir>/refract/index',\n    '^@refract-theme/(.*)$': '<rootDir>/refract/$1',\n    '^@/(.*)$': '<rootDir>/src/$1',\n  },");
    const m = mapperOf(cfg);
    expect(jestPick(m, NAMES[0]!)).toBe("<rootDir>/test/style-stub.cjs");
    expect(jestPick(m, NAMES[1]!)).toBe("<rootDir>/refract/index");
    expect(jestPick(m, NAMES[2]!)).toBe("<rootDir>/refract/components/button".replace("components/button", "$1"));
    expect(rd(dir, "test/style-stub.cjs")).toBe("module.exports = {};\n");
    const snap = snapshot(dir);
    const again = await run(dir, ["init"]);
    expect(again.code, again.out + again.err).toBe(0);
    expect(snapshot(dir)).toEqual(snap);
    expect(again.out).toContain("keep      jest.config.js  (moduleNameMapper has the @refract-theme alias)");
  });
  it("Jest: the jest key of package.json: our keys before a catch-all; a function-shaped config is printed, not edited, honours the stub on disk, and a second run changes nothing", async () => {
    const dir = project({}, { fixture: "jest-key", link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    const jest = (JSON.parse(rd(dir, "package.json")) as R)["jest"] as R;
    const m = jest["moduleNameMapper"] as Record<string, string>;
    expect(Object.keys(m)).toEqual(["\\.(css|scss)$", "^@refract-theme$", "^@refract-theme/(.*)$", "^(.*)$"]);
    for (const n of NAMES) expect(jestPick(m, n), n).not.toBe("<rootDir>/src/$1");
    expect(jest["testEnvironment"]).toBe("jsdom");
    const snap = snapshot(dir);
    expect((await run(dir, ["init"])).code).toBe(0);
    expect(snapshot(dir)).toEqual(snap);
    const fn = project({}, { fixture: "jest-fn", link: true });
    withDeps(fn);
    const own = rd(fn, "jest.config.js");
    const f = await run(fn, ["init"]);
    expect(f.code, f.out + f.err).toBe(0);
    expect(rd(fn, "jest.config.js")).toBe(own);
    expect(rd(fn, "test/style-stub.cjs")).toBe("module.exports = {};\n");
    expect(todoLines(f.out).some((l) => l.includes("jest.config.js: add to Jest's moduleNameMapper") && l.includes("^@refract-theme$") && l.includes("function or another shape"))).toBe(true);
    const s2 = snapshot(fn);
    const f2 = await run(fn, ["init"]);
    expect(f2.out).toMatch(/nothing to (do|change)/);
    expect(edited(f2.out)).toEqual([]);
    expect(snapshot(fn)).toEqual(s2);
  });
  it("Jest: the project's own style mappers stay first and nothing of ours shadows them (identity-obj-proxy, a .module.css key); an existing alias is present", async () => {
    const theirs = "module.exports = {\n  moduleNameMapper: {\n    '\\\\.(css|less)$': 'identity-obj-proxy',\n    '\\\\.module\\\\.css$': 'identity-obj-proxy',\n  },\n};\n";
    const reuse = project({ "jest.config.js": theirs }, { fixture: "jest-config", link: true });
    const d = await run(reuse, ["init", "--dry-run"]);
    expect(d.out).toContain("style imports already map to identity-obj-proxy");
    const r = await run(reuse, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    const cfg = rd(reuse, "jest.config.js");
    const m = mapperOf(cfg);
    expect(Object.keys(m).filter((k) => !k.includes("refract-theme"))).toEqual(["\\.(css|less)$", "\\.module\\.css$"]);
    for (const n of ["a.css", "a.module.css", NAMES[0]!]) expect(jestPick(m, n), n).toBe("identity-obj-proxy");
    expect(jestPick(m, NAMES[1]!)).toBe("<rootDir>/refract/index");
    expect(existsSync(join(reuse, "test", "style-stub.cjs"))).toBe(false);
    const alias = project({ "jest.config.js": "module.exports = {\n  moduleNameMapper: {\n    '\\\\.(css|scss)$': 'identity-obj-proxy',\n    '^@refract-theme$': '<rootDir>/other',\n  },\n};\n" }, { fixture: "jest-config", link: true });
    expect((await run(alias, ["init"])).code).toBe(0);
    const a = rd(alias, "jest.config.js");
    expect(a.match(/\^@refract-theme\$/g)).toHaveLength(1);
    expect(a.indexOf("^@refract-theme/(.*)$")).toBeLessThan(a.indexOf("^@refract-theme$"));
    expect(jestPick(mapperOf(a), NAMES[0]!)).toBe("identity-obj-proxy");
  });
  it("Jest: a JSON config, a .cts config, no mapper, Jest without a config (printed), projects (printed), no Jest at all", async () => {
    const none = project({ "jest.config.json": '{\n  "testEnvironment": "node"\n}\n' }, { fixture: "jest-config", link: true });
    rmSync(join(none, "jest.config.js"));
    expect((await run(none, ["init"])).code).toBe(0);
    const m = (JSON.parse(rd(none, "jest.config.json")) as R)["moduleNameMapper"] as Record<string, string>;
    expect(Object.entries(m)).toEqual([["\\.(css|scss)$", "<rootDir>/test/style-stub.cjs"], ["^@refract-theme$", "<rootDir>/refract/index"], ["^@refract-theme/(.*)$", "<rootDir>/refract/$1"]]);
    const cts = project({ "jest.config.cts": "import type { Config } from 'jest';\n\nconst config: Config = {\n  testEnvironment: 'node',\n};\n\nexport default config;\n" }, { fixture: "jest-config", link: true });
    rmSync(join(cts, "jest.config.js"));
    expect((await run(cts, ["init"])).code).toBe(0);
    expect(rd(cts, "jest.config.cts")).toContain("  testEnvironment: 'node',\n  moduleNameMapper: {\n    '\\\\.(css|scss)$': '<rootDir>/test/style-stub.cjs',");
    expect(parses("jest.config.cts", rd(cts, "jest.config.cts"))).toBe(true);
    const bare = project({}, { fixture: "jest-config", link: true });
    rmSync(join(bare, "jest.config.js"));
    const b = await run(bare, ["init", "--dry-run"]);
    expect(todoLines(b.out).some((l) => l.includes("jest.config.js: add to Jest's moduleNameMapper") && l.includes("no Jest config found"))).toBe(true);
    const projects = project({ "jest.config.js": "module.exports = { projects: ['<rootDir>/a'] };\n" }, { fixture: "jest-config", link: true });
    const before = rd(projects, "jest.config.js");
    const p = await run(projects, ["init"]);
    expect(rd(projects, "jest.config.js")).toBe(before);
    expect(todoLines(p.out).some((l) => l.includes("it sets projects"))).toBe(true);
    const plain = await dry(project({}, { fixture: "vite" }));
    expect(JSON.stringify(plain.changes)).not.toContain("moduleNameMapper");
  });
  it("the output folder is the config's: the alias, the CSS import and Jest's mapper follow out and link", async () => {
    const custom = project({ "refract.config.ts": "export default { out: 'src/theme' };\n", "jest.config.js": "module.exports = {};\n" }, { fixture: "cna-ts", link: true });
    const r = await run(custom, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(jsonc(rd(custom, "tsconfig.json")).compilerOptions.paths).toMatchObject({ "@refract-theme": ["./src/theme/index"], "@refract-theme/*": ["./src/theme/*"] });
    expect(rd(custom, "jest.config.js")).toContain('"^@refract-theme$": "<rootDir>/src/theme/index"');
    const linked = project({ "refract.config.ts": "export default { link: true };\n", "jest.config.js": "module.exports = {};\n" }, { fixture: "cna-ts", link: true });
    const l = await run(linked, ["init"]);
    expect(l.code, l.out + l.err).toBe(0);
    expect(jsonc(rd(linked, "tsconfig.json")).compilerOptions.paths).toMatchObject({ "@refract-theme": ["./theme/out/manifest/index"] });
    expect(rd(linked, "jest.config.js")).toContain('"^@refract-theme/(.*)$": "<rootDir>/theme/out/manifest/$1"');
  });
  it("unlayered rules: the Vite fixture warns per file with the count, the first two selectors and their lines and the layer fix; layered rules, classes, attributes and :root are not counted; no stylesheet changes; a second run says nothing to change and reports the warnings", async () => {
    const dir = project({}, { fixture: "vite-unlayered", link: true });
    withDeps(dir);
    const before = { css: rd(dir, "src/index.css"), layered: rd(dir, "src/layered.css") };
    const r = await run(dir, ["init", "--dry-run"]);
    expect(r.code, r.out + r.err).toBe(0);
    const warns = r.out.split("\n").filter((l) => l.trim().startsWith("warning") && l.includes(".css"));
    expect(warns).toHaveLength(1);
    expect(warns[0]).toContain("src/index.css: 3 rules reaching elements outside any @layer, e.g. `button` (line 6), `a` (line 10)");
    expect(warns[0]).toContain("wrap them in `@layer app { … }` and put `@layer app, refract;` at the top of the first stylesheet, before the theme import");
    const real = await run(dir, ["init"]);
    expect(real.code, real.out + real.err).toBe(0);
    expect(rd(dir, "src/index.css")).toBe(before.css);
    expect(rd(dir, "src/layered.css")).toBe(before.layered);
    const snap = snapshot(dir);
    const again = await run(dir, ["init"]);
    expect(again.out).toContain("nothing to change");
    expect(again.out).toContain("src/index.css: 3 rules");
    expect(snapshot(dir)).toEqual(snap);
    const json = JSON.parse((await run(dir, ["init", "--json"])).out).result as R;
    expect(json["warnings"]).toBe(1);
    expect(json["nothingToDo"]).toBeUndefined();
    const tw = project({ "src/index.css": '@import "tailwindcss";\nbutton { color: red; }\n' }, { fixture: "vite", link: true });
    expect((await run(tw, ["init", "--dry-run"])).out).not.toContain("outside any @layer");
  });
  it("unlayered rules: an untouched create-vite or create-next-app stylesheet says to delete the template rules; * , :where(), :is(), .card * and nested rules count; files pulled in by @import layer() and @starting-style are skipped; scss is scanned; at most 3 files, sorted by code point", async () => {
    const viteIndex = ":root {\n  font-family: system-ui, Avenir, Helvetica, Arial, sans-serif;\n  color-scheme: light dark;\n  font-synthesis: none;\n  text-rendering: optimizeLegibility;\n}\n\na {\n  font-weight: 500;\n  color: #646cff;\n}\n\nbody {\n  margin: 0;\n}\n\nbutton {\n  border-radius: 8px;\n}\n";
    const v = project({ "src/index.css": viteIndex, "src/main.tsx": 'import "./index.css";\n' }, { fixture: "vite", link: true });
    const w = (await run(v, ["init", "--dry-run"])).out.split("\n").find((l) => l.includes("src/index.css:"))!;
    expect(w).toContain("the untouched create-vite stylesheet");
    expect(w).toContain("delete these template rules");
    expect(w).not.toContain("@layer app");
    const rules = (css: string, scss = false): string[] => unlayeredElementRules(css, scss).map((x) => x.selector);
    expect(rules("* { margin: 0 }\n*, *::before { box-sizing: border-box }")).toEqual(["*", "*, *::before"]);
    expect(rules(":where(button) { a: b }\n:is(h1, h2) { a: b }\n.card * { a: b }\n.card { a: b; a { c: d } }")).toEqual([":where(button)", ":is(h1, h2)", ".card *", "a"]);
    expect(rules(".card:is(button) { a: b }\n.x:not(.y) { a: b }\ninput[type=text] { a: b }\na.link { a: b }\n:root { a: b }\n.btn:hover { a: b }")).toEqual([]);
    expect(rules("@layer base { a { c: d } }\n@starting-style { a { c: d } }\n@media (min-width: 1px) { @layer x { a { c: d } } }\n@font-face { font-family: x; }\n@keyframes k { from { a: b } to { a: c } }")).toEqual([]);
    expect(rules("// a { }\nb { c: d }\n/* x { } */", true)).toEqual(["b"]);
    const files: Record<string, string> = { "src/main.tsx": 'import "./a.css";\n', "src/a.css": '@import "./pulled.css" layer(base);\nbody { margin: 0 }\n', "src/pulled.css": "p { margin: 0 }\n", "src/b.scss": "// comment { }\nh1 { margin: 0 }\n", "src/Z.css": "h2 { a: b }\n", "src/c.css": "h3 { a: b }\n", "src/d.css": "h4 { a: b }\n", "src/e.css": "h5 { a: b }\n" };
    const cap = project(files, { fixture: "vite", link: true });
    const out = (await run(cap, ["init", "--dry-run"])).out;
    const names = out.split("\n").filter((l) => l.trim().startsWith("warning")).map((l) => /(src\/[\w.]+\.s?css)|and \d+ more/.exec(l)![0]);
    expect(names).toEqual(["src/Z.css", "src/a.css", "src/b.scss", "and 3 more"]);
    expect(out).not.toContain("src/pulled.css");
  });
  it("a .dockerignore with *.ts warns naming theme.ts and !theme.ts; node_modules alone is silent; the file is never written or changed; a config init will write is checked", async () => {
    const dir = project({}, { fixture: "docker-theme", link: true });
    const text = rd(dir, ".dockerignore");
    const r = await run(dir, ["init", "--dry-run"]);
    expect(r.code, r.out + r.err).toBe(0);
    const warn = r.out.split("\n").find((l) => l.trim().startsWith("warning") && l.includes(".dockerignore"));
    expect(warn).toContain('the pattern "*.ts" hides theme.ts from an image');
    expect(warn).toContain("add the line !theme.ts after it");
    await run(dir, ["init"]);
    expect(rd(dir, ".dockerignore")).toBe(text);
    const quiet = project({ ".dockerignore": "node_modules\n.git\n" }, { fixture: "vite", link: true });
    expect((await run(quiet, ["init", "--dry-run"])).out).not.toContain(".dockerignore");
    const none = project({}, { fixture: "vite", link: true });
    await run(none, ["init"]);
    expect(existsSync(join(none, ".dockerignore"))).toBe(false);
    const cfg = project({ "refract.config.ts": "export default { prefix: 'acme' };\n", ".dockerignore": "refract.config.ts\n" }, { fixture: "vite", link: true });
    expect((await run(cfg, ["init", "--dry-run"])).out).toContain("hides refract.config.ts from an image");
    // init is about to write a config (a package name that gives no prefix): the pattern hides it too
    const willWrite = project({ ".dockerignore": "refract.config.ts\n", "package.json": '{"name":"@x/web","devDependencies":{"vite":"6.0.0"}}' }, { link: true });
    const ww = await run(willWrite, ["init", "--dry-run"]);
    if (ww.out.includes("write     refract.config.ts")) expect(ww.out).toContain("hides refract.config.ts from an image");
  });
  it("a monorepo app's .dockerignore at the workspace root: a hidden theme package is one line, !packages/ui, shown from the .dockerignore's folder", async () => {
    const dir = project({ ".dockerignore": "packages/ui\n" }, { fixture: "monorepo-pnpm", link: true });
    for (const p of ["packages/ui", "apps/web", "apps/admin"]) if (existsSync(join(dir, p, "package.json"))) withDeps(join(dir, p));
    const args = ["init", "--theme", "packages/ui", "--app", "apps/web"];
    expect((await run(dir, args)).code).toBe(0);
    const r = await run(dir, [...args, "--dry-run"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.out).toContain('the pattern "packages/ui" hides packages/ui/theme.ts from an image');
    expect(r.out).toContain("add the line !packages/ui after it");
    expect(r.out).toContain("nothing to change");
  });
  describe("link: true", () => {
    const withConfig = (config: string, manager: "pnpm" | "npm" | "yarn" | "bun"): string => {
      const lock = { pnpm: "pnpm-lock.yaml", npm: "package-lock.json", yarn: "yarn.lock", bun: "bun.lock" }[manager];
      return project({ "refract.config.ts": config, [lock]: manager === "npm" ? "{}" : "" }, { fixture: "link-app", link: true });
    };
    const devDeps = (dir: string): R => (JSON.parse(rd(dir, "package.json")) as R)["devDependencies"];
    it("pnpm adds link:theme/out/manifest under @refractkit/manifest, npm file:, a string names the package; the install line and the helper lines are printed, not run; nothing names a plan step", async () => {
      const pnpm = withConfig("export default { link: true };\n", "pnpm");
      const d = await run(pnpm, ["init", "--dry-run"]);
      expect(d.code, d.out + d.err).toBe(0);
      expect(d.out).toContain('+ "@refractkit/manifest": "link:theme/out/manifest"');
      expect(devDeps(pnpm)["@refractkit/manifest"]).toBeUndefined();
      const r = await run(pnpm, ["init"]);
      expect(r.code, r.out + r.err).toBe(0);
      expect(r.calls.map((c) => `${c.cmd} ${c.args.join(" ")}`).every((c) => !/install\s*$/.test(c) || /-D/.test(c))).toBe(true);
      expect(devDeps(pnpm)["@refractkit/manifest"]).toBe("link:theme/out/manifest");
      expect(existsSync(join(pnpm, "theme", "out", "manifest", "package.json"))).toBe(true);
      const lines = todoLines(r.out);
      expect(lines.some((l) => l.includes("run `pnpm install` once theme/out/manifest is built") && l.includes("fails an install"))).toBe(true);
      for (const frag of ["Jest: add moduleDirectories"]) expect(lines.some((l) => l.includes(frag) && l.includes("later release")), frag).toBe(true);
      // the Next line is no longer a line to do: init wraps the config in withRefract(…) (M2.8.T1.S3)
      expect(lines.some((l) => l.includes("Next (next.config)"))).toBe(false);
      expect(r.out).not.toContain("M2.3");
      expect(lines.some((l) => l.includes("Metro") || l.includes("Storybook"))).toBe(false);
      const snap = snapshot(pnpm);
      const again = await run(pnpm, ["init"]);
      expect(again.code).toBe(0);
      expect(todoLines(again.out).some((l) => l.includes("pnpm install"))).toBe(false);
      expect(snapshot(pnpm)).toEqual(snap);
      const npm = withConfig("export default { link: true, out: 'ds' };\n", "npm");
      expect((await run(npm, ["init"])).code).toBe(0);
      expect(devDeps(npm)["@refractkit/manifest"]).toBe("file:ds/manifest");
      const named = withConfig('export default { link: "@acme/theme" };\n', "yarn");
      expect((await run(named, ["init"])).code).toBe(0);
      expect(devDeps(named)["@acme/theme"]).toBe("link:theme/out/manifest");
      expect(devDeps(named)["@refractkit/manifest"]).toBeUndefined();
      // Bun 1.5+ links a `link:` folder; older Bun (or none found) copies `file:` and needs `bun install` again after a rebuild
      const was = bunVersion.read;
      try {
        for (const [version, spec] of [["1.5.0", "link"], ["1.9.3", "link"], ["1.4.9", "file"], [undefined, "file"]] as const) {
          bunVersion.read = () => version;
          const bun = withConfig('export default { link: "@acme/theme" };\n', "bun");
          const d = await run(bun, ["init", "--dry-run"]);
          expect(d.out, String(version)).toContain(`+ "@acme/theme": "${spec}:theme/out/manifest"`);
          expect(d.out.includes("Bun before 1.5 copies"), String(version)).toBe(spec === "file");
        }
      } finally {
        bunVersion.read = was;
      }
    });
    it("a version range under the link name (the published stub installed by itself) is replaced by the link spec with an edit item; a link spec is kept; --dry-run writes nothing", async () => {
      const dir = withConfig("export default { link: true };\n", "pnpm");
      const pj = JSON.parse(rd(dir, "package.json")) as R;
      pj["devDependencies"] = { ...(pj["devDependencies"] as R), "@refractkit/manifest": "^0.2.0" };
      writeFileSync(join(dir, "package.json"), JSON.stringify(pj, null, 2) + "\n");
      const before = rd(dir, "package.json");
      const d = await dry(dir);
      const edit = d.changes.find((c: R) => c.kind === "edit" && c.path === "package.json" && /stub/.test(c.what));
      expect(edit.what).toContain("replaces the stub's version range");
      expect(edit.lines).toEqual(['"@refractkit/manifest": "link:theme/out/manifest"']);
      expect(rd(dir, "package.json")).toBe(before);
      const r = await run(dir, ["init"]);
      expect(r.code, r.out + r.err).toBe(0);
      expect(devDeps(dir)["@refractkit/manifest"]).toBe("link:theme/out/manifest");
      const again = await dry(dir);
      expect(again.changes.some((c: R) => c.kind === "edit" && /stub/.test(c.what ?? ""))).toBe(false);
    });
    it("no link, no linked dependency and no helper line; Storybook and Metro are found by their files", async () => {
      const dir = project({ "refract.config.ts": "export default {};\n" }, { fixture: "link-app", link: true });
      const r = await run(dir, ["init", "--dry-run"]);
      expect(r.out).not.toContain("manifest\"");
      expect(todoLines(r.out).some((l) => l.includes("later release"))).toBe(false);
      const sb = project({ "refract.config.ts": "export default { link: true };\n", ".storybook/main.ts": "export default {};\n", "metro.config.js": "module.exports = {};\n" }, { fixture: "link-app", link: true });
      const s = await run(sb, ["init", "--dry-run"]);
      expect(todoLines(s.out).some((l) => l.includes("Storybook (.storybook/main)"))).toBe(true);
      expect(todoLines(s.out).some((l) => l.includes("Metro (metro.config)"))).toBe(true);
    });
  });
});

// ---- step 225a (M1.T8.S8a): a project whose `typescript` is the native TypeScript 7, which exports no compiler API ----
describe("8. typescript 7 in the project", () => {
  /** What `typescript@7` puts in `node_modules`: a package whose entry exports `version` and nothing else. */
  const ts7 = (dir: string): void => {
    mkdirSync(join(dir, "node_modules", "typescript"), { recursive: true });
    writeFileSync(join(dir, "node_modules", "typescript", "package.json"), '{"name":"typescript","version":"7.1.2","main":"index.js"}');
    writeFileSync(join(dir, "node_modules", "typescript", "index.js"), 'module.exports = { version: "7.1.2", versionMajorMinor: "7.1" };\n');
  };
  it("loadTypescriptFrom skips a project copy with no compiler API and takes Refract's own when that has one", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}' });
    ts7(dir);
    const { loadTypescriptFrom } = await import("../../src/cli/fix");
    const found = await loadTypescriptFrom(dir);
    expect(typeof found.createSourceFile).toBe("function");
    expect(found.version).not.toBe("7.1.2");
  });
  it("loadTypescriptFrom throws when neither the project's copy nor the fallback has the compiler API", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}' });
    ts7(dir);
    const { loadTypescriptFrom } = await import("../../src/cli/fix");
    await expect(loadTypescriptFrom(dir, async () => ({ version: "7.1.2" }))).rejects.toThrow(/no compiler API/);
    await expect(loadTypescriptFrom(dir, async () => ({ version: "7.1.2" }))).rejects.not.toThrow(/install typescript/);
  });
  it("init --starter on a Vite app whose project TypeScript is 7 uses the fallback compiler: the alias is added and the CSS import is the alias form (fails without the loader change)", async () => {
    const dir = project({}, { fixture: "cv-react-ts", link: true });
    ts7(dir);
    const r = await run(dir, ["init", "--starter"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.out + r.err).not.toContain("internal error");
    expect(todoLines(r.out)).toEqual([]);
    expect(rd(dir, "vite.config.ts")).toContain("@refract-theme");
    expect(rd(dir, "src/main.tsx").split("\n")[0]).toBe("import '@refract-theme/theme.css'");
  });
  it("init --starter on a Vite app with no usable compiler at all finishes by text edits: the CSS import and the alias in the stock config", async () => {
    const dir = project({}, { fixture: "cv-react-ts", link: true });
    ts7(dir);
    const r = await run(dir, ["init", "--starter"], { noTypescript: true });
    expect(r.code, r.out + r.err).toBe(0);
    expect(todoLines(r.out)).toEqual([]);
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
    const cfg = rd(dir, "vite.config.ts");
    expect(cfg).toContain("resolve: { alias: { '@refract-theme': fileURLToPath(new URL('./refract', import.meta.url)) } },");
    expect(rd(dir, "src/main.tsx").split("\n")[0]).toBe("import '@refract-theme/theme.css'");
  });
});

describe("9. fonts.css beside the theme sheet (step 265; ADR 0002 decision 9 \"Font faces\", `init` wires it next to the theme sheet)", () => {
  const faces = `import type { RawThemeInput } from "@refractkit/core";\nexport default { format: 2, colors: { brand: "#336699" }, typography: { fontFamily: { base: "Inter, sans-serif" }, fontFaces: { Inter: "/fonts/inter-var.woff2" } } } satisfies RawThemeInput;\n`;
  it("a theme with font faces: the first build makes fonts.css and init links it right after the theme's CSS; a second run changes nothing", async () => {
    const dir = project({ "theme.ts": faces }, { fixture: "cna-ts", link: true });
    withDeps(dir);
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(existsSync(join(dir, "refract", "fonts.css"))).toBe(true);
    expect(rd(dir, "app/layout.tsx").split("\n").slice(0, 3)).toEqual(['import "@refract-theme/theme.css";', 'import "@refract-theme/fonts.css";', 'import type { Metadata } from "next";']);
    const snap = snapshot(dir);
    expect((await run(dir, ["init"])).out).toMatch(/^nothing to (?:do|change)/);
    expect(snapshot(dir)).toEqual(snap);
  });
  it("a theme with none: no fonts line, and a face added later is wired by running init again", async () => {
    const dir = project({}, { fixture: "cna-ts", link: true });
    withDeps(dir);
    expect((await run(dir, ["init"])).code).toBe(0);
    expect(rd(dir, "app/layout.tsx")).not.toContain("fonts.css");
    writeFileSync(join(dir, "theme.ts"), faces);
    expect((await run(dir, ["build"])).code).toBe(0);
    const again = await run(dir, ["init"]);
    expect(again.code, again.out + again.err).toBe(0);
    expect(rd(dir, "app/layout.tsx").split("\n").slice(0, 2)).toEqual(['import "@refract-theme/theme.css";', 'import "@refract-theme/fonts.css";']);
  });
  it("plain HTML: a link after the theme's, in the same style", async () => {
    const dir = project({ "theme.ts": faces }, { fixture: "wire-html", link: true });
    withDeps(dir);
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(dir, "index.html")).toContain('    <link rel="stylesheet" href="/refract/theme.css">\n    <link rel="stylesheet" href="/refract/fonts.css">\n  </head>');
  });
  it("the fonts line replaces the last theme.css of the theme's line (an attribute or a folder before it may hold the same text)", async () => {
    const dir = project({ "theme.ts": faces }, { fixture: "wire-html", link: true });
    withDeps(dir);
    expect((await run(dir, ["init"])).code).toBe(0);
    const one = rd(dir, "index.html").split("\n").filter((l) => !l.includes("fonts.css")).join("\n").replace('<link rel="stylesheet" href="/refract/theme.css">', '<link data-copy="theme.css" rel="stylesheet" href="/refract/theme.css">');
    writeFileSync(join(dir, "index.html"), one);
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(dir, "index.html")).toContain('<link data-copy="theme.css" rel="stylesheet" href="/refract/theme.css">\n    <link data-copy="theme.css" rel="stylesheet" href="/refract/fonts.css">');
  });
  it("faces removed while a project file still imports fonts.css: the file stays, empty of faces, and the build says which file imports it (Q1418)", async () => {
    const dir = project({ "theme.ts": faces }, { fixture: "cna-ts", link: true });
    withDeps(dir);
    expect((await run(dir, ["init"])).code).toBe(0);
    expect(rd(dir, "refract/fonts.css")).toContain("@font-face");
    writeFileSync(join(dir, "theme.ts"), faces.replace(/fontFaces: \{[^}]*\}, ?/, "").replace(/, fontFaces: \{[^}]*\}/, ""));
    const r = await run(dir, ["build"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(existsSync(join(dir, "refract", "fonts.css"))).toBe(true);
    expect(rd(dir, "refract/fonts.css")).not.toContain("@font-face");
    expect(r.out + r.err).toContain("app/layout.tsx");
    expect(rd(dir, "app/layout.tsx")).toContain("fonts.css");
  });
  const none = faces.replace(/, typography: \{[^]*\} \}/, " }");
  it("a theme that never had faces and a project file importing its fonts.css: the build writes the stub (S2)", async () => {
    const dir = project({ "theme.ts": none }, { fixture: "cna-ts", link: true });
    withDeps(dir);
    expect((await run(dir, ["init"])).code).toBe(0);
    expect(existsSync(join(dir, "refract", "fonts.css"))).toBe(false);
    writeFileSync(join(dir, "app/layout.tsx"), `import "@refract-theme/fonts.css";\n${rd(dir, "app/layout.tsx")}`);
    const r = await run(dir, ["build"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(dir, "refract/fonts.css")).toContain("no font faces");
    expect(r.out + r.err).toContain("app/layout.tsx still imports fonts.css");
  });
  it("a README line or a commented-out import of fonts.css is no import (S1); several files take the plural verb", async () => {
    const dir = project({ "theme.ts": none, "README.md": 'Add `import "@refract-theme/fonts.css";` to your layout.\n', "app/old.ts": '// import "@refract-theme/fonts.css";\n/* import "./refract/fonts.css"; */\nimport "./other/fonts.css";\n' }, { fixture: "cna-ts", link: true });
    withDeps(dir);
    expect((await run(dir, ["init"])).code).toBe(0);
    const r = await run(dir, ["build"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(existsSync(join(dir, "refract", "fonts.css"))).toBe(false);
    writeFileSync(join(dir, "app/a.ts"), 'import "./refract/fonts.css";\n');
    writeFileSync(join(dir, "app/b.ts"), 'import "../refract/fonts.css";\n');
    const r2 = await run(dir, ["build"]);
    expect(r2.code, r2.out + r2.err).toBe(0);
    expect(rd(dir, "refract/fonts.css")).toContain("no font faces");
    expect(r2.out + r2.err).toContain("app/a.ts, app/b.ts still import fonts.css");
  });
  it("faces removed and nothing imports fonts.css: the file goes with them", async () => {
    const dir = project({ "theme.ts": faces }, { fixture: "wire-html", link: true });
    withDeps(dir);
    expect((await run(dir, ["init"])).code).toBe(0);
    expect(existsSync(join(dir, "refract", "fonts.css"))).toBe(true);
    writeFileSync(join(dir, "index.html"), rd(dir, "index.html").split("\n").filter((l) => !l.includes("fonts.css")).join("\n"));
    writeFileSync(join(dir, "theme.ts"), faces.replace(/fontFaces: \{[^}]*\}, ?/, "").replace(/, fontFaces: \{[^}]*\}/, ""));
    const r = await run(dir, ["build"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(existsSync(join(dir, "refract", "fonts.css"))).toBe(false);
  });
});

// ---- step 306 (M1.T9.S73): install paths of the go-live sweep: a library of a pnpm workspace links the manifest, `pnpm deploy` keeps the output ----
describe("11. install paths (step 306)", () => {
  const LIB = JSON.stringify({ name: "acme-lib", version: "0.0.0", dependencies: { "acme-ui": "workspace:*" }, devDependencies: { "@refractkit/manifest": "^0.2.0" } }, null, 2) + "\n";
  const THEME_CFG = 'export default { adapters: ["css"], link: true };\n';
  const WS = (extra: Record<string, string> = {}): string => project({ "packages/ui/refract.config.ts": THEME_CFG, "packages/lib/package.json": LIB, "packages/other/package.json": '{"name":"acme-other","version":"0.0.0"}\n', ...extra }, { fixture: "monorepo-pnpm", link: true });
  const ARGS = ["init", "--theme", "packages/ui", "--app", "apps/web"];
  it("init --theme with link: true links every workspace package that depends on the theme (the stub of its own node_modules is replaced), and none that does not", async () => {
    const dir = WS();
    const before = rd(dir, "packages/lib/package.json");
    const d = await run(dir, [...ARGS, "--dry-run", "--json"]);
    expect(d.code, d.out + d.err).toBe(0);
    expect(JSON.parse(d.out).result.packages.map((p: R) => `${p.path}:${p.role}`)).toEqual(["packages/ui:theme", "packages/lib:dependent", "apps/web:app"]);
    expect(rd(dir, "packages/lib/package.json")).toBe(before);
    const r = await run(dir, ARGS);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.out).toContain("dependent package");
    expect((JSON.parse(rd(dir, "packages/lib/package.json")) as R)["devDependencies"]["@refractkit/manifest"]).toBe("link:../ui/theme/out/manifest");
    // the theme's css adapter is on: the manifest the link points at is a real build output
    expect((await run(join(dir, "packages", "ui"), ["build"])).code).toBe(0);
    expect(existsSync(join(dir, "packages", "ui", "theme", "out", "manifest", "package.json"))).toBe(true);
    expect(rd(dir, "packages/other/package.json")).toBe('{"name":"acme-other","version":"0.0.0"}\n');
    // a second run changes nothing and says so
    const lib = rd(dir, "packages/lib/package.json");
    for (const p of ["packages/ui", "apps/web"]) withDeps(join(dir, p));
    const again = await run(dir, [...ARGS, "--json"]);
    expect(again.code, again.out + again.err).toBe(0);
    expect(JSON.parse(again.out).result.nothingToDo).toBe(true);
    expect(rd(dir, "packages/lib/package.json")).toBe(lib);
  });
  it("a peer dependency on the manifest (what a published library carries) is never rewritten; only the devDependency is added", async () => {
    const peer = JSON.stringify({ name: "acme-lib", version: "0.0.0", dependencies: { "acme-ui": "workspace:*" }, peerDependencies: { "@refractkit/manifest": "*" } }, null, 2) + "\n";
    const dir = WS({ "packages/lib/package.json": peer });
    const r = await run(dir, ARGS);
    expect(r.code, r.out + r.err).toBe(0);
    const lib = JSON.parse(rd(dir, "packages/lib/package.json")) as R;
    expect(lib["peerDependencies"]).toEqual({ "@refractkit/manifest": "*" });
    expect(lib["devDependencies"]["@refractkit/manifest"]).toBe("link:../ui/theme/out/manifest");
  });
  it("a dependent package in a nested workspace folder (packages/**) is found", async () => {
    const dir = project({ "pnpm-workspace.yaml": 'packages:\n  - "apps/*"\n  - "packages/**"\n', "packages/ui/refract.config.ts": THEME_CFG, "packages/group/deep/package.json": LIB.replace("acme-lib", "acme-deep") }, { fixture: "monorepo-pnpm", link: true });
    const r = await run(dir, ARGS);
    expect(r.code, r.out + r.err).toBe(0);
    expect((JSON.parse(rd(dir, "packages/group/deep/package.json")) as R)["devDependencies"]["@refractkit/manifest"]).toBe("link:../../ui/theme/out/manifest");
  });
  it("without link: true in the theme package no dependent package is touched", async () => {
    const dir = project({ "packages/lib/package.json": LIB }, { fixture: "monorepo-pnpm", link: true });
    const r = await run(dir, ARGS);
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(dir, "packages/lib/package.json")).toBe(LIB);
  });
  it("pnpm: an app with a files list gets the output folder once (any covering entry counts); an app without one gets no list, and a note once, on first wiring", async () => {
    const web = JSON.stringify({ name: "acme-web", private: true, files: ["dist"], dependencies: { next: "15.0.0", react: "19.0.0" } }, null, 2) + "\n";
    const dir = project({ "apps/web/package.json": web }, { fixture: "monorepo-pnpm", link: true });
    const all = [...ARGS, "--app", "apps/admin"];
    const r = await run(dir, all);
    expect(r.code, r.out + r.err).toBe(0);
    expect((JSON.parse(rd(dir, "apps/web/package.json")) as R)["files"]).toEqual(["dist", "refract"]);
    expect((JSON.parse(rd(dir, "apps/admin/package.json")) as R)["files"]).toBeUndefined();
    const note = todoLines(r.out).filter((l) => l.includes("pnpm deploy"));
    expect(note).toHaveLength(1);
    expect(note[0]).toContain(".npmignore");
    expect(note[0]).toContain("deployAllFiles");
    for (const p of ["packages/ui", "apps/web", "apps/admin"]) withDeps(join(dir, p));
    const kept2 = rd(dir, "apps/web/package.json");
    const again = await run(dir, [...all, "--json"]);
    expect(again.code).toBe(0);
    expect(rd(dir, "apps/web/package.json")).toBe(kept2);
    expect(again.out).not.toContain("pnpm deploy");
    expect(JSON.parse(again.out).result.nothingToDo).toBe(true);
    for (const covering of [["refract/*"], ["refract/**/*"], ["/refract"], ["./refract/"]]) {
      const d2 = project({ "apps/web/package.json": JSON.stringify({ name: "acme-web", private: true, files: covering, dependencies: { next: "15.0.0" } }) }, { fixture: "monorepo-pnpm", link: true });
      expect((await run(d2, ARGS)).code).toBe(0);
      expect((JSON.parse(rd(d2, "apps/web/package.json")) as R)["files"], covering[0]).toEqual(covering);
    }
  });
});

describe("S76: config file, one script per job, format and adapter flags (R66-R68)", () => {
  const bare = (extra: Record<string, string> = {}): string => project({ "package.json": '{"name":"acme-web"}', ...extra }, { link: true });
  const scripts = (dir: string): Record<string, string> => (JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { scripts?: Record<string, string> }).scripts ?? {};
  it("a bare folder gets refract.config.ts (themes + adapters css), prepare, theme:build and theme:dev, no prebuild; the first build reads the config", async () => {
    const dir = bare();
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(readFileSync(join(dir, "refract.config.ts"), "utf8")).toBe('import type { RefractConfig } from "@refractkit/core/config";\n\nexport default {\n  themes: ["./theme.ts"],\n  adapters: ["css"],\n} satisfies RefractConfig;\n');
    const s = scripts(dir);
    expect(Object.keys(s).sort()).toEqual(["prepare", "theme:build", "theme:dev"]);
    expect(s["theme:dev"]).toBe("refract build --watch");
    expect(r.out).not.toContain("no config file");
    expect(r.out).toContain("script theme:dev:");
    expect(r.out).toContain("script prepare:");
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
    // a second run keeps the config
    const before = readFileSync(join(dir, "refract.config.ts"), "utf8");
    expect((await run(dir, ["init"])).code).toBe(0);
    expect(readFileSync(join(dir, "refract.config.ts"), "utf8")).toBe(before);
  });
  it("an app with build and dev scripts: prebuild written, dev left as it is (the bundler plugin runs the watch), no theme:dev", async () => {
    const dir = project({ "package.json": '{"name":"acme-web","dependencies":{"next":"16.0.0","react":"19.0.0"},"scripts":{"build":"next build","dev":"next dev"}}', "app/layout.tsx": "" }, { link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    const s = scripts(dir);
    expect(s["prebuild"]).toBe("refract build");
    expect(s["dev"]).toBe("next dev");
    expect(s["theme:dev"]).toBeUndefined();
    expect(s["theme:build"]).toBe("refract build");
    // a dev script and no build script: dev wrapped, and no prebuild (nothing to run before)
    const dev = project({ "package.json": '{"name":"acme-web","dependencies":{"next":"16.0.0","react":"19.0.0"},"scripts":{"dev":"next dev"}}', "app/layout.tsx": "" }, { link: true });
    expect((await run(dev, ["init"])).code).toBe(0);
    expect(Object.keys(scripts(dev)).sort()).toEqual(["dev", "prepare", "theme:build"]);
  });
  it("--theme-format json --config-format json --adapter css,json,dtcg: theme.json, refract.config.json, three packages, three outputs", async () => {
    const dir = bare();
    const r = await run(dir, ["init", "--theme-format", "json", "--config-format", "json", "--adapter", "css,json,dtcg"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(existsSync(join(dir, "theme.ts"))).toBe(false);
    const theme = JSON.parse(readFileSync(join(dir, "theme.json"), "utf8")) as Record<string, unknown>;
    expect(theme["$schema"]).toBe("./node_modules/@refractkit/core/schema/theme.schema.json");
    expect(JSON.parse(readFileSync(join(dir, "refract.config.json"), "utf8"))).toEqual({ $schema: "./node_modules/@refractkit/core/schema/refract-config.schema.json", themes: ["./theme.json"], adapters: ["css", "json", "dtcg"] });
    expect(r.calls[0]!.args.filter((a) => a.startsWith("@refractkit/")).map((p) => p.replace(/@\^.*$/, ""))).toEqual(["@refractkit/core", "@refractkit/css", "@refractkit/json", "@refractkit/dtcg"]);
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
    expect(existsSync(join(dir, "refract", "theme.json"))).toBe(true);
    expect(readdirSync(join(dir, "refract")).some((f) => /dtcg/.test(f))).toBe(true);
    expect(r.out + r.err).not.toMatch(/\b[1-9]\d* errors?\b/);
  });
  it("the same with js theme and js config; repeated --adapter flags and the = form", async () => {
    const dir = bare();
    const r = await run(dir, ["init", "--theme-format=js", "--config-format=js", "--adapter", "css", "--adapter=json,dtcg"]);
    expect(r.code, r.out + r.err).toBe(0);
    // a package with no "type" is CommonJS: module.exports, never export default
    expect(readFileSync(join(dir, "theme.js"), "utf8")).toContain('/** @type {import("@refractkit/core").RawThemeInput} */\nmodule.exports = {');
    expect(readFileSync(join(dir, "refract.config.js"), "utf8")).toBe('/** @type {import("@refractkit/core/config").RefractConfig} */\nmodule.exports = {\n  themes: ["./theme.js"],\n  adapters: ["css","json","dtcg"],\n};\n');
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
    expect(existsSync(join(dir, "refract", "theme.json"))).toBe(true);
    expect(readdirSync(join(dir, "refract")).filter((f) => /dtcg/.test(f))).not.toEqual([]);
    expect(r.out + r.err).toContain("0 errors");
  });
  it("without css no stylesheet is wired, and the closing lines say so", async () => {
    const dir = bare();
    const r = await run(dir, ["init", "--adapter", "json,dtcg"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.out).toContain("no css adapter, so no stylesheet is built or linked");
    expect(r.out).not.toContain("before your build script");
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(false);
    // M2: the scripts and the ignores are written for every adapter set
    expect(scripts(dir)).toEqual({ prepare: SOFT, "theme:build": "refract build", "theme:dev": "refract build --watch" });
    expect(readFileSync(join(dir, ".gitignore"), "utf8")).toContain("/refract/");
    expect(r.out).toContain("run `npm run theme:dev` to keep");
    expect(r.out).not.toContain("builds twice");
  });
  it("--starter with a js theme builds and a starter rule reaches the CSS; with a json theme it extends the package by name", async () => {
    for (const fmt of ["js", "json"]) {
      const dir = bare();
      const r = await run(dir, ["init", "--starter", "--theme-format", fmt]);
      expect(r.code, `${fmt}: ${r.out}${r.err}`).toBe(0);
      expect(r.out + r.err).toContain("0 errors");
      const text = readFileSync(join(dir, `theme.${fmt}`), "utf8");
      if (fmt === "json") expect(JSON.parse(text)).toMatchObject({ format: 2, extends: "@refractkit/starter" });
      else expect(text).toContain('const { starter } = require("@refractkit/starter");');
      expect(readFileSync(join(dir, "refract.config.ts"), "utf8")).toContain(`themes: ["./theme.${fmt}"]`);
      expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toMatch(/\.acme-button\b/);
      expect(existsSync(join(dir, "src", "components", "button.theme.ts"))).toBe(true);
    }
  });
  it("bad values are exit 2 naming the allowed ones, and nothing is written", async () => {
    const dir = bare();
    const files = readdirSync(dir).sort();
    const t = await run(dir, ["init", "--theme-format", "yaml"]);
    expect(t.code).toBe(2);
    expect(t.err).toContain("ts, js or json");
    const c = await run(dir, ["init", "--config-format"]);
    expect(c.code).toBe(2);
    const a = await run(dir, ["init", "--adapter", "styled-components"]);
    expect(a.code).toBe(2);
    expect(a.err).toContain("css, json, scss, dtcg");
    expect(a.err).not.toContain("wait for");
    const u = await run(dir, ["init", "--nope"]);
    expect(u.err).toContain("refract init --help");
    const m = await run(dir, ["init", "--adapter", "css,nope"]);
    expect(m.code).toBe(2);
    expect(readdirSync(dir).sort()).toEqual(files);
  });
  it("init --help lists each flag, and refract --help names the new ones; --yes is accepted", async () => {
    const h = await run(bare(), ["init", "--help"]);
    for (const f of ["--dry-run", "--starter", "--force", "--theme-format", "--config-format", "--adapter", "--yes", "--theme", "--app", "--json", "refract init --theme-format json --adapter css,dtcg", "refract init --starter"]) expect(h.out, f).toContain(f);
    const top = await run(bare(), ["--help"]);
    for (const f of ["--theme-format", "--config-format", "--adapter"]) expect(top.out, f).toContain(f);
    const y = await run(bare(), ["init", "--yes", "--dry-run"]);
    expect(y.code).toBe(0);
  });
});

describe("S76 fix round: package type, closing line, re-runs, every adapter set", () => {
  const BIN = join(PKG, "dist", "cli", "bin.cjs");
  const withType = (type: string | undefined): string => project({ "package.json": JSON.stringify({ name: "acme-web", ...(type !== undefined && { type }) }) }, { link: true });
  const scripts = (dir: string): Record<string, string> => (JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { scripts?: Record<string, string> }).scripts ?? {};
  /** What a user sees: a real node process builds the folder, and its stderr is read. */
  const realBuild = (dir: string): { code: number | null; out: string; err: string } => {
    const r = spawnSync(process.execPath, [BIN, "build"], { cwd: dir, encoding: "utf8" });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  for (const type of [undefined, "commonjs", "module"]) {
    it(`js theme and js config in a package with type ${type ?? "(none)"}: 0 errors, no Node warning`, async () => {
      const dir = withType(type);
      const r = await run(dir, ["init", "--theme-format", "js", "--config-format", "js", "--adapter", "css,json,dtcg"]);
      expect(r.code, r.out + r.err).toBe(0);
      const theme = readFileSync(join(dir, "theme.js"), "utf8");
      expect(theme).toContain(type === "module" ? "export default {" : "module.exports = {");
      expect(theme).toContain('@type {import("@refractkit/core").RawThemeInput}');
      const b = realBuild(dir);
      expect(b.code, b.out + b.err).toBe(0);
      expect(b.err).not.toMatch(/MODULE_TYPELESS|ExperimentalWarning|Warning/);
      expect(b.out).toContain("0 errors");
      expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toMatch(/--acme-color-brand\s*:/);
      expect(readdirSync(join(dir, "refract")).filter((f) => /dtcg/.test(f))).not.toEqual([]);
    });
    it(`--starter with a js theme in a package with type ${type ?? "(none)"} builds clean`, async () => {
      const dir = withType(type);
      const r = await run(dir, ["init", "--starter", "--theme-format", "js", "--config-format", "js"]);
      expect(r.code, r.out + r.err).toBe(0);
      const b = realBuild(dir);
      expect(b.code, b.out + b.err).toBe(0);
      expect(b.err).not.toMatch(/MODULE_TYPELESS|ExperimentalWarning|Warning/);
      expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toMatch(/\.acme-button\b/);
    });
  }
  it("a syntax error in a .js config does not say the file needs Node 22.18", async () => {
    const dir = project({ "package.json": '{"name":"acme-web","type":"commonjs"}', "refract.config.js": "export default {};\n", "theme.ts": "export default {};\n" }, { link: true });
    const b = realBuild(dir);
    expect(b.code).not.toBe(0);
    expect(b.out + b.err).toContain("module.exports");
    expect(b.out + b.err).not.toContain("needs Node 22.18");
  });
  it("the closing line names what was written: theme:dev, the wrapped dev, else the watch", async () => {
    const bare = await run(project({ "package.json": '{"name":"acme-web"}' }, { link: true }), ["init"]);
    expect(bare.out).toContain("run `npm run theme:dev` to keep");
    const wrapped = await run(project({ "package.json": '{"name":"acme-web","dependencies":{"vite":"6.0.0"},"scripts":{"dev":"vite","build":"vite build"}}' }, { link: true }), ["init"]);
    expect(wrapped.out).toContain("run `npm run dev` to keep");
    const odd = await run(project({ "package.json": '{"name":"acme-web","dependencies":{"vite":"6.0.0"},"scripts":{"dev":"vite & other"}}' }, { link: true }), ["init"]);
    expect(odd.out).toContain("run `npx refract build --watch` to keep");
  });
  it("the builds-twice note appears only where a build runs the theme first", async () => {
    const none = await run(project({ "package.json": '{"name":"acme-web"}' }, { link: true }), ["init"]);
    expect(none.out).not.toContain("builds twice");
    const some = await run(project({ "package.json": '{"name":"acme-web","scripts":{"build":"tsc"}}' }, { link: true }), ["init"]);
    expect(some.out).toContain("builds twice");
  });
  it("a re-run with flags that differ from the kept files prints one line per flag not applied and exits 0", async () => {
    const dir = withType(undefined);
    expect((await run(dir, ["init"])).code).toBe(0);
    const before = listing(dir);
    const r = await run(dir, ["init", "--theme-format", "json", "--config-format", "json", "--adapter", "css,dtcg", "--starter"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.out).toContain("--theme-format json not applied: theme.ts exists");
    expect(r.out).toContain("--config-format json not applied: refract.config.ts exists");
    expect(r.out).toContain('--adapter dtcg not applied to refract.config.ts');
    expect(r.out).toContain('add "dtcg" to its `adapters`');
    expect(r.out).toContain("--starter not applied");
    expect(existsSync(join(dir, "theme.json"))).toBe(false);
    expect(existsSync(join(dir, "refract.config.json"))).toBe(false);
    expect(listing(dir).filter((l) => !/package\.json|node_modules/.test(l))).toEqual(before.filter((l) => !/package\.json|node_modules/.test(l)));
    // the same flags as the files hold: no line
    const same = await run(dir, ["init", "--adapter", "css"]);
    expect(same.out).not.toContain("not applied");
  });
  it("a kept theme.json is named by the new config, and --adapter json alone writes the scripts and the ignores", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}', "theme.json": JSON.stringify({ format: 2, colors: { brand: "#3b5bdb" } }) }, { link: true });
    const r = await run(dir, ["init", "--adapter", "json"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(readFileSync(join(dir, "refract.config.ts"), "utf8")).toContain('themes: ["./theme.json"]');
    expect(existsSync(join(dir, "theme.ts"))).toBe(false);
    expect(Object.keys(scripts(dir)).sort()).toEqual(["prepare", "theme:build", "theme:dev"]);
    expect(readFileSync(join(dir, ".gitignore"), "utf8")).toContain("/refract/");
    expect(existsSync(join(dir, "refract", "theme.json"))).toBe(true);
  });
  it("a headless library with no build script does not say to run refract build before it", async () => {
    const r = await run(project({ "package.json": '{"name":"acme-web","exports":"./x.js"}' }, { link: true }), ["init", "--dry-run"]);
    expect(r.out).not.toContain("before your build script");
  });
});

describe("12. the bundler plugin (M2.8.T1.S2; ADR 0006 decision 1): @refractkit/vite for a Vite app and a Vite Storybook", () => {
  const PLUGIN = "@refractkit/vite";
  const SB_MAIN = `import type { StorybookConfig } from "@storybook/react-vite";\n\nconst config: StorybookConfig = {\n  stories: ["../src/**/*.stories.tsx"],\n  framework: "@storybook/react-vite",\n};\nexport default config;\n`;
  it("a Vite app installs the plugin, gets refract() in its plugins, and its dev script is not wrapped", async () => {
    const dir = project({}, { fixture: "cv-react-ts", link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.calls[0]!.args).toContain(`${PLUGIN}@${VITE_PLUGIN_RANGE}`);
    // the plugin has its own line, not core's: the constant is the line of packages/vite's version
    expect(VITE_PLUGIN_RANGE).toBe(lineRange((JSON.parse(readFileSync(join(PKG, "..", "vite", "package.json"), "utf8")) as { version: string }).version));
    const cfg = rd(dir, "vite.config.ts");
    expect(cfg).toContain(`import { refract } from '${PLUGIN}'`);
    expect(cfg).toContain("plugins: [react(), refract()]");
    expect(scripts(dir)["dev"]).toBe("vite");
    expect(r.out).toContain("run `npm run dev` to keep");
    expect(r.out).not.toContain("refract dev -- vite");
  });
  it("--dry-run lists the plugin lines and writes nothing", async () => {
    const dir = project({}, { fixture: "cv-react-ts", link: true });
    const before = snapshot(dir);
    const r = await run(dir, ["init", "--dry-run"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("plugins: refract()");
    expect(r.out).toContain(`+ import { refract } from '${PLUGIN}'`);
    expect(r.out).toContain("script dev stays `vite`");
    expect(snapshot(dir)).toEqual(before);
  });
  it("a config with no plugins key gets one; a config whose plugins is not an array is a printed line", async () => {
    const none = project({ "vite.config.ts": 'import { defineConfig } from "vite";\n\nexport default defineConfig({\n  server: { port: 3000 },\n});\n' }, { fixture: "wire-vite-paths", link: true });
    await run(none, ["init"]);
    expect(rd(none, "vite.config.ts")).toContain('import { refract } from "@refractkit/vite";');
    expect(rd(none, "vite.config.ts")).toContain("plugins: [refract()]");
    const odd = project({ "vite.config.ts": 'import { defineConfig } from "vite";\nimport { list } from "./plugins";\n\nexport default defineConfig({\n  plugins: list,\n});\n' }, { fixture: "wire-vite-paths", link: true });
    const r = await run(odd, ["init"]);
    expect(rd(odd, "vite.config.ts")).not.toContain(PLUGIN);
    expect(todoLines(r.out).some((l) => l.includes("vite.config.ts") && l.includes("refract()") && l.includes("plugins is not an array"))).toBe(true);
    expect(scripts(odd)["dev"]).toBe("vite && echo started"); // not wired: the dev script is as it was (this fixture's is not one command refract can wrap)
  });
  it("a re-run keeps the plugin; a dev script an earlier init wrapped is unwrapped", async () => {
    const dir = project({}, { fixture: "cv-react-ts", link: true });
    withDeps(dir);
    expect((await run(dir, ["init"])).code).toBe(0);
    const snap = snapshot(dir);
    const again = await run(dir, ["init"]);
    expect(again.out).toMatch(/nothing to (do|change)/);
    expect(snapshot(dir)).toEqual(snap);
    const old = JSON.parse(rd(dir, "package.json")) as R;
    old["scripts"]["dev"] = "refract dev -- vite";
    writeFileSync(join(dir, "package.json"), `${JSON.stringify(old, null, 2)}\n`);
    const fixed = await run(dir, ["init"]);
    expect(fixed.code, fixed.out + fixed.err).toBe(0);
    expect(scripts(dir)["dev"]).toBe("vite");
  });
  it("Astro and the other commands keep the dev wrapper and do not install a bundler plugin", async () => {
    const astro = project({ "package.json": '{"name":"acme-web","scripts":{"dev":"astro dev"},"dependencies":{"astro":"5.0.0"}}' }, { link: true });
    const r = await run(astro, ["init"]);
    expect(scripts(astro)["dev"]).toBe("refract dev -- astro dev");
    expect(r.calls[0]!.args.some((a) => a.startsWith(PLUGIN))).toBe(false);
  });
  it("a Storybook with the Vite builder and no vite.config gets refract() in viteFinal; the plugin is installed for it", async () => {
    const dir = project({ ".storybook/main.ts": SB_MAIN }, { fixture: "cna-ts", link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.calls[0]!.args).toContain(`${PLUGIN}@${VITE_PLUGIN_RANGE}`);
    const main = rd(dir, ".storybook/main.ts");
    expect(main).toContain(`import { refract } from "${PLUGIN}";`);
    expect(main).toContain("viteFinal: async (config) => ({ ...config, plugins: [...(config.plugins ?? []), refract()] })");
    expect(main).toContain('stories: ["../src/**/*.stories.tsx"],');
    // the import sits after the existing import
    expect(main.indexOf("@storybook/react-vite\";")).toBeLessThan(main.indexOf(PLUGIN));
    const again = await run(dir, ["init"]);
    expect(rd(dir, ".storybook/main.ts")).toBe(main);
    expect(again.code).toBe(0);
  });
  it("a Storybook on a Vite app whose vite.config is wired gets no viteFinal (its Vite builder reads that config): one plugin, one build", async () => {
    const dir = project({ ".storybook/main.ts": SB_MAIN }, { fixture: "cv-react-ts", link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(dir, "vite.config.ts")).toContain("plugins: [react(), refract()]");
    expect(rd(dir, ".storybook/main.ts")).toBe(SB_MAIN);
    expect(r.out).toContain("viteFinal gets none");
    // the plugin is installed once (the app needs it)
    expect(r.calls[0]!.args.filter((a) => a.startsWith(PLUGIN))).toHaveLength(1);
  });
  it("a Storybook that already has viteFinal is a printed line (no vite.config); a webpack Storybook is left alone", async () => {
    const own = project({ ".storybook/main.ts": SB_MAIN.replace("};\nexport", "  viteFinal: async (c) => c,\n};\nexport") }, { fixture: "cna-ts", link: true });
    const r = await run(own, ["init"]);
    expect(rd(own, ".storybook/main.ts")).not.toContain("refract()");
    expect(todoLines(r.out).some((l) => l.includes(".storybook/main.ts") && l.includes("viteFinal exists"))).toBe(true);
    const webpack = project({ ".storybook/main.ts": 'export default { framework: "@storybook/nextjs", stories: [] };\n' }, { fixture: "cna-ts", link: true });
    const w = await run(webpack, ["init"]);
    expect(rd(webpack, ".storybook/main.ts")).toBe('export default { framework: "@storybook/nextjs", stories: [] };\n');
    expect(w.calls[0]!.args.some((a) => a.startsWith(PLUGIN))).toBe(false);
  });
  it("\"already wired\" is read from the code: a comment, a string or an import nothing calls is not wired", async () => {
    const cfg = (extra: string): string => `import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\n${extra}\nexport default defineConfig({\n  plugins: [react()],\n});\n`;
    for (const [name, text] of [
      ["a comment", cfg("// TODO: add refract() from @refractkit/vite to the plugins")],
      ["an unused import", cfg('import { refract } from "@refractkit/vite";')],
      ["a string", cfg('const note = "@refractkit/vite refract() plugins: [refract()]";')],
    ] as const) {
      const dir = project({ "vite.config.ts": text }, { fixture: "wire-vite-paths", link: true });
      const r = await run(dir, ["init"]);
      expect(r.code, name + r.out + r.err).toBe(0);
      expect(rd(dir, "vite.config.ts"), name).toContain("plugins: [react(), refract()]");
      // never a second import of refract
      expect(rd(dir, "vite.config.ts").match(/import \{ refract \}/g)?.length ?? 0, name).toBe(1);
      expect(scripts(dir)["dev"], name).not.toContain("refract dev");
    }
    // wired for real, under another local name and not first in the list: kept
    const wired = project({ "vite.config.ts": 'import { defineConfig } from "vite";\nimport { refract as rk } from "@refractkit/vite";\n\nexport default defineConfig({\n  plugins: [other(), rk()],\n});\n' }, { fixture: "wire-vite-paths", link: true });
    await run(wired, ["init"]);
    const kept = rd(wired, "vite.config.ts");
    expect(kept).toContain("plugins: [other(), rk()],");
    expect(kept.match(/@refractkit\/vite/g)).toHaveLength(1);
    expect(kept).not.toContain("refract()");
  });
  it("without the TypeScript compiler the same two facts are read from the text, comments removed", () => {
    const wired = 'import { refract } from "@refractkit/vite";\nexport default { plugins: [react(), refract()] };\n';
    expect(pluginWired(undefined, "vite.config.ts", wired)).toBe(true);
    expect(pluginWired(undefined, "vite.config.ts", wired.replace("refract()", "other()"))).toBe(false);
    expect(pluginWired(undefined, "vite.config.ts", `// ${wired.split("\n")[0]}\nexport default { plugins: [react()] };\n`)).toBe(false);
    expect(pluginWired(undefined, "vite.config.ts", wired.replace("{ refract }", "{ refract as rk }").replace("refract()", "rk()"))).toBe(true);
    expect(pluginWired(undefined, "vite.config.ts", wired.replace("plugins:", "other:").replace("refract()", "refract()"))).toBe(false);
  });
  it("only a `vite` command is unwrapped: refract dev -- vite-node stays wrapped", async () => {
    const dir = project({}, { fixture: "cv-react-ts", link: true });
    withDeps(dir);
    expect((await run(dir, ["init"])).code).toBe(0);
    const pkg = JSON.parse(rd(dir, "package.json")) as R;
    pkg["scripts"]["dev"] = "refract dev -- vite-node server.ts";
    writeFileSync(join(dir, "package.json"), `${JSON.stringify(pkg, null, 2)}\n`);
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(scripts(dir)["dev"]).toBe("refract dev -- vite-node server.ts");
  });
});

describe("13. the bundler plugin for Next (M2.8.T1.S3; ADR 0006 decision 1): @refractkit/next wraps the export of next.config", () => {
  const PLUGIN = "@refractkit/next";
  const SB_NEXTJS = `import type { StorybookConfig } from "@storybook/nextjs";\n\nconst config: StorybookConfig = {\n  stories: ["../src/**/*.stories.tsx"],\n  framework: "@storybook/nextjs",\n};\nexport default config;\n`;
  it("a Next app installs the plugin, wraps next.config.ts in withRefract, and its dev script is not wrapped", async () => {
    const dir = project({}, { fixture: "cna-ts", link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(r.calls[0]!.args).toContain(`${PLUGIN}@${NEXT_PLUGIN_RANGE}`);
    // the plugin has its own line, not core's: the constant is the line of packages/next's version
    expect(NEXT_PLUGIN_RANGE).toBe(lineRange((JSON.parse(readFileSync(join(PKG, "..", "next", "package.json"), "utf8")) as { version: string }).version));
    expect(rd(dir, "next.config.ts")).toBe(`import type { NextConfig } from "next";\nimport { withRefract } from "${PLUGIN}";\n\nconst nextConfig: NextConfig = {\n  /* config options here */\n};\n\nexport default withRefract(nextConfig);\n`);
    expect(scripts(dir)["dev"]).toBe("next dev");
    expect(r.out).toContain("script dev stays `next dev`");
    expect(r.out).toContain("run `npm run dev` to keep");
    expect(r.out).not.toContain("refract dev -- next dev");
    expect(todoLines(r.out)).toEqual([]);
  });
  it("a next.config.mjs is wrapped the same way; a re-run keeps it and changes nothing; a dev script an earlier init wrapped is unwrapped", async () => {
    const dir = project({}, { fixture: "cna-js", link: true });
    withDeps(dir);
    const r = await run(dir, ["init"], { noTypescript: false });
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(dir, "next.config.mjs")).toBe(`/** @type {import('next').NextConfig} */\nimport { withRefract } from "${PLUGIN}";\n\nconst nextConfig = {\n  /* config options here */\n};\n\nexport default withRefract(nextConfig);\n`);
    const snap = snapshot(dir);
    const again = await run(dir, ["init"]);
    expect(again.out).toMatch(/nothing to (do|change)/);
    expect(snapshot(dir)).toEqual(snap);
    const old = JSON.parse(rd(dir, "package.json")) as R;
    old["scripts"]["dev"] = "refract dev -- next dev";
    writeFileSync(join(dir, "package.json"), `${JSON.stringify(old, null, 2)}\n`);
    const fixed = await run(dir, ["init"]);
    expect(fixed.code, fixed.out + fixed.err).toBe(0);
    expect(scripts(dir)["dev"]).toBe("next dev");
  });
  it("without the TypeScript compiler the stock `export default config;` and `module.exports = config;` are still wrapped (as text); anything else is a printed line", async () => {
    const esm = project({}, { fixture: "cna-js", link: true });
    expect((await run(esm, ["init"], { noTypescript: true })).code).toBe(0);
    expect(rd(esm, "next.config.mjs")).toContain("export default withRefract(nextConfig);");
    expect(rd(esm, "next.config.mjs")).toContain(`import { withRefract } from "${PLUGIN}";`);
    const cjs = project({ "next.config.js": "/** @type {import('next').NextConfig} */\nconst nextConfig = {};\n\nmodule.exports = nextConfig;\n" }, { fixture: "cna-js", link: true });
    rmSync(join(cjs, "next.config.mjs"));
    expect((await run(cjs, ["init"], { noTypescript: true })).code).toBe(0);
    expect(rd(cjs, "next.config.js")).toBe(`/** @type {import('next').NextConfig} */\nconst nextConfig = {};\n\nconst { withRefract } = require("${PLUGIN}");\nmodule.exports = withRefract(nextConfig);\n`);
    const odd = project({}, { fixture: "cna-js", link: true });
    writeFileSync(join(odd, "next.config.mjs"), "const nextConfig = { reactStrictMode: true };\nexport default { ...nextConfig };\n");
    const r = await run(odd, ["init"], { noTypescript: true });
    expect(rd(odd, "next.config.mjs")).not.toContain(PLUGIN);
    expect(todoLines(r.out).some((l) => l.includes("next.config.mjs") && l.includes("withRefract"))).toBe(true);
    expect(scripts(odd)["dev"]).toBe("refract dev -- next dev"); // not wired: the wrapper stays
  });
  it("with the compiler: an inline object, another wrapper around the config, and `module.exports` are wrapped around the whole export", async () => {
    const inline = project({}, { fixture: "cna-ts", link: true });
    writeFileSync(join(inline, "next.config.ts"), 'import withBundle from "@next/bundle-analyzer";\n\nexport default withBundle({ enabled: false })({ reactStrictMode: true });\n');
    await run(inline, ["init"]);
    expect(rd(inline, "next.config.ts")).toBe(`import withBundle from "@next/bundle-analyzer";\nimport { withRefract } from "${PLUGIN}";\n\nexport default withRefract(withBundle({ enabled: false })({ reactStrictMode: true }));\n`);
    const cjs = project({}, { fixture: "cna-js", link: true });
    rmSync(join(cjs, "next.config.mjs"));
    writeFileSync(join(cjs, "next.config.js"), "const nextConfig = { reactStrictMode: true };\n\nmodule.exports = nextConfig;\n");
    await run(cjs, ["init"]);
    expect(rd(cjs, "next.config.js")).toBe(`const nextConfig = { reactStrictMode: true };\n\nconst { withRefract } = require("${PLUGIN}");\nmodule.exports = withRefract(nextConfig);\n`);
  });
  it("a Next app with no config gets one: TypeScript where the project has a tsconfig, else .mjs", async () => {
    const ts = project({}, { fixture: "next", dirs: ["app"], link: true });
    writeFileSync(join(ts, "tsconfig.json"), "{}\n");
    const r = await run(ts, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(ts, "next.config.ts")).toBe(`import type { NextConfig } from "next";\nimport { withRefract } from "${PLUGIN}";\n\nconst nextConfig: NextConfig = {};\n\nexport default withRefract(nextConfig);\n`);
    expect(todoLines(r.out).some((l) => l.includes("next.config"))).toBe(false);
    const js = project({}, { fixture: "next", dirs: ["app"], link: true });
    await run(js, ["init"]);
    expect(rd(js, "next.config.mjs")).toBe(`import { withRefract } from "${PLUGIN}";\n\nexport default withRefract({});\n`);
    expect(existsSync(join(js, "next.config.ts"))).toBe(false);
  });
  it("--dry-run lists the plugin lines and writes nothing", async () => {
    const dir = project({}, { fixture: "cna-ts", link: true });
    const before = snapshot(dir);
    const r = await run(dir, ["init", "--dry-run"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("next.config: withRefract(…)");
    expect(r.out).toContain(`+ import { withRefract } from "${PLUGIN}";`);
    expect(r.out).toContain("script dev stays `next dev`");
    expect(snapshot(dir)).toEqual(before);
  });
  it("a Storybook on @storybook/nextjs (webpack) gets no wiring and a line saying it relies on prebuild and refract build --watch", async () => {
    const dir = project({ ".storybook/main.ts": SB_NEXTJS }, { fixture: "cna-ts", link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(rd(dir, ".storybook/main.ts")).toBe(SB_NEXTJS);
    expect(r.out).toContain("a webpack Storybook (@storybook/nextjs) gets no bundler plugin: it relies on `prebuild` and `refract build --watch`");
    // the plugin is for the app; no Vite plugin line, no viteFinal
    expect(r.calls[0]!.args.some((a) => a.startsWith("@refractkit/vite"))).toBe(false);
    expect(rd(dir, ".storybook/main.ts")).not.toContain("viteFinal");
  });
  it("\"already wired\" is read from the code: a comment, a string or an import nothing calls is not wired; an aliased import, a variable and a wrapper around the call are", () => {
    const wrapped = 'import { withRefract } from "@refractkit/next";\nconst cfg = {};\nexport default withRefract(cfg);\n';
    // no compiler: the same two facts are read from the text
    expect(nextPluginWired(undefined, "next.config.ts", wrapped)).toBe(true);
    expect(nextPluginWired(undefined, "next.config.ts", wrapped.replace("withRefract(cfg)", "cfg"))).toBe(false); // an import nothing calls
    expect(nextPluginWired(undefined, "next.config.ts", `// ${wrapped.split("\n")[0]}\nexport default {};\n`)).toBe(false);
    expect(nextPluginWired(undefined, "next.config.ts", wrapped.replace("{ withRefract }", "{ withRefract as wr }").replace("withRefract(cfg)", "wr(cfg)"))).toBe(true);
    expect(nextPluginWired(undefined, "next.config.js", 'const { withRefract } = require("@refractkit/next");\nmodule.exports = withRefract({});\n')).toBe(true);
  });
  it("\"already wired\" with the compiler: the call must be in the exported expression (or the variable it names), not in a string, a comment or elsewhere", async () => {
    const cfg = (body: string): string => `import { withRefract } from "@refractkit/next";\n${body}\n`;
    const dir = project({}, { fixture: "cna-ts", link: true });
    const ts = (await import("typescript")).default;
    const wired = (text: string): boolean => nextPluginWired(ts, "next.config.ts", text);
    expect(wired(cfg("const c = {};\nexport default withRefract(c);"))).toBe(true);
    expect(wired(cfg("const c = withRefract({});\nexport default c;"))).toBe(true);
    expect(wired(cfg("export default compose(other(), withRefract({}));"))).toBe(false); // another wrapper is outside
    expect(wired(cfg("const c = {};\nexport default c;"))).toBe(false);
    expect(wired(cfg('const note = "withRefract(c)";\nexport default {};'))).toBe(false);
    expect(wired(cfg("// export default withRefract(c);\nexport default {};"))).toBe(false);
    expect(wired(cfg("withRefract({});\nexport default {};"))).toBe(false); // called, but not the export
    expect(wired('import { withRefract } from "other";\nexport default withRefract({});\n')).toBe(false);
    expect(wired('import * as r from "@refractkit/next";\nexport default r.withRefract({});\n')).toBe(true);
    // a wired file is kept by init
    writeFileSync(join(dir, "next.config.ts"), cfg("export default withRefract({ reactStrictMode: true });"));
    const r = await run(dir, ["init"]);
    expect(rd(dir, "next.config.ts")).toBe(cfg("export default withRefract({ reactStrictMode: true });"));
    expect(r.out).toContain(`${PLUGIN} present`);
  });
  it("below Next 16 (the installed copy wins over the declared range) init installs no plugin, writes no next.config, keeps `refract dev --` and says why in one line", async () => {
    const declared = project({ "package.json": '{"name":"acme-web","dependencies":{"next":"15.5.0","react":"19.0.0"},"scripts":{"dev":"next dev"}}', "app/layout.tsx": "" }, { link: true });
    const installed = project({ "package.json": '{"name":"acme-web","dependencies":{"next":"^16.0.0","react":"19.0.0"},"scripts":{"dev":"next dev"}}', "app/layout.tsx": "", "node_modules/next/package.json": '{"name":"next","version":"14.2.3"}' }, { link: true });
    for (const [dir, version] of [[declared, "15.5.0"], [installed, "14.2.3"]] as const) {
      const r = await run(dir, ["init"]);
      expect(r.code, r.out + r.err).toBe(0);
      expect(r.calls.flatMap((c) => c.args).some((a) => a.startsWith(PLUGIN))).toBe(false);
      expect(["js", "mjs", "ts", "mts"].some((x) => existsSync(join(dir, `next.config.${x}`)))).toBe(false);
      expect(scripts(dir)["dev"]).toBe("refract dev -- next dev");
      const why = r.out.split("\n").filter((l) => l.includes("below 16"));
      expect(why, r.out).toHaveLength(1);
      expect(why[0]).toContain(`Next ${version} is below 16: ${PLUGIN} is not installed and next.config is not written; \`dev\` stays \`refract dev -- next dev\``);
    }
    // a config already there is left as it is
    const config = "export default { reactStrictMode: true };\n";
    const kept = project({ "package.json": '{"name":"acme-web","dependencies":{"next":"15.0.0"}}', "next.config.mjs": config, "app/layout.tsx": "" }, { link: true });
    expect((await run(kept, ["init"])).code).toBe(0);
    expect(rd(kept, "next.config.mjs")).toBe(config);
    // an installed Next 16 under an older declared range gets the plugin
    const newer = project({ "package.json": '{"name":"acme-web","dependencies":{"next":">=15"}}', "app/layout.tsx": "", "node_modules/next/package.json": '{"name":"next","version":"16.5.3"}' }, { link: true });
    const r = await run(newer, ["init"]);
    expect(r.calls.flatMap((c) => c.args)).toContain(`${PLUGIN}@${NEXT_PLUGIN_RANGE}`);
    expect(existsSync(join(newer, "next.config.mjs"))).toBe(true);
  });
  it("the config files are picked in Next's order (js, mjs, ts, mts), and `.cjs` is not one", async () => {
    const dir = project({}, { fixture: "cna-ts", link: true });
    writeFileSync(join(dir, "next.config.js"), "const nextConfig = {};\nmodule.exports = nextConfig;\n");
    const ts = rd(dir, "next.config.ts");
    await run(dir, ["init"]);
    expect(rd(dir, "next.config.js")).toContain("module.exports = withRefract(nextConfig);");
    expect(rd(dir, "next.config.ts")).toBe(ts);
    const mts = project({ "next.config.mts": "export default {};\n" }, { fixture: "next", dirs: ["app"], link: true });
    await run(mts, ["init"]);
    expect(rd(mts, "next.config.mts")).toContain("export default withRefract({});");
    const cjs = project({ "next.config.cjs": "module.exports = {};\n" }, { fixture: "next", dirs: ["app"], link: true });
    await run(cjs, ["init"]);
    expect(rd(cjs, "next.config.cjs")).toBe("module.exports = {};\n");
  });
  it("`export default function` gets its own reason and no edit, with and without the compiler", async () => {
    for (const noTypescript of [false, true]) {
      const config = "export default function config() {\n  return {};\n}\n";
      const dir = project({}, { fixture: "cna-js", link: true });
      writeFileSync(join(dir, "next.config.mjs"), config);
      const r = await run(dir, ["init"], { noTypescript });
      expect(rd(dir, "next.config.mjs")).toBe(config);
      const line = todoLines(r.out).find((l) => l.includes("next.config.mjs"));
      expect(line, r.out).toContain("declared as `export default function`");
      expect(line).not.toContain("no `export default`");
    }
  });
  it("a `withRefract` inside another wrapper is not wired: init edits nothing and prints the line that moves it out", async () => {
    const inline = `import { withRefract } from "${PLUGIN}";\nimport withBundle from "@next/bundle-analyzer";\n\nexport default withBundle({ enabled: false })(withRefract({ reactStrictMode: true }));\n`;
    const variable = `import { withRefract } from "${PLUGIN}";\nimport withBundle from "@next/bundle-analyzer";\n\nconst config = withRefract({});\nexport default withBundle({})(config);\n`;
    for (const [text, line] of [
      [inline, "move `withRefract(…)` to the outside: `export default withRefract(withBundle({ enabled: false })({ reactStrictMode: true }))`"],
      [variable, "move `withRefract(…)` to the outside: `export default withRefract(withBundle({})(config))` (and drop the call in `config`)"],
    ] as const) {
      const dir = project({}, { fixture: "cna-ts", link: true });
      writeFileSync(join(dir, "next.config.ts"), text);
      const r = await run(dir, ["init"]);
      expect(rd(dir, "next.config.ts")).toBe(text);
      expect(todoLines(r.out).join("\n"), r.out).toContain(line);
      expect(scripts(dir)["dev"]).toBe("refract dev -- next dev");
    }
    // without the compiler: the move is still asked for, nothing is wrapped twice
    const dir = project({}, { fixture: "cna-js", link: true });
    writeFileSync(join(dir, "next.config.mjs"), variable);
    const r = await run(dir, ["init"], { noTypescript: true });
    expect(rd(dir, "next.config.mjs")).toBe(variable);
    expect(todoLines(r.out).join("\n"), r.out).toContain("to the outside");
    expect(nextPluginWired(undefined, "next.config.ts", inline)).toBe(false);
  });
});

describe("--adapter scss", () => {
  const USE = '@use "refract/scss/theme";';
  const rd = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
  const HERE = 'fileURLToPath(new URL(".", import.meta.url))';
  const VITE_CONFIG = 'import { defineConfig } from "vite";\n\nexport default defineConfig({\n  plugins: [],\n});\n';
  const vite = (sheet: "scss" | "css" | "none", more: Record<string, string> = {}): string =>
    project(
      {
        "vite.config.ts": VITE_CONFIG,
        "src/main.ts": sheet === "none" ? "console.log(1);\n" : `import "./index.${sheet}";\n`,
        ...(sheet !== "none" && { [`src/index.${sheet}`]: "/* app */\n.app { margin: 0 }\n" }),
        ...more,
      },
      { fixture: "vite", link: true },
    );
  const next = (sheet: "scss" | "css" | "none", more: Record<string, string> = {}): string =>
    project(
      {
        "app/layout.tsx": sheet === "none" ? "export default null;\n" : `import "./globals.${sheet}";\n\nexport default null;\n`,
        ...(sheet !== "none" && { [`app/globals.${sheet}`]: "body { margin: 0 }\n" }),
        "next.config.ts": 'import type { NextConfig } from "next";\n\nconst nextConfig: NextConfig = {};\n\nexport default nextConfig;\n',
        ...more,
      },
      { fixture: "next", link: true },
    );
  const init = async (dir: string, adapter = "scss") => {
    const r = await run(dir, ["init", "--adapter", adapter]);
    expect(r.code, r.out + r.err).toBe(0);
    return r;
  };

  it("Vite with an .scss root: the config gets scss, sass is installed, the load path and the @use line are written, theme.css is not imported; a re-run is nothing to do", async () => {
    const dir = vite("scss");
    const r = await init(dir);
    expect(rd(dir, "refract.config.ts")).toContain('adapters: ["scss"]');
    expect(r.calls[0]!.args).toContain("sass@^1.50.0");
    expect(r.calls[0]!.args.some((a) => a.startsWith("@refractkit/scss@"))).toBe(true);
    expect(r.calls[0]!.args.some((a) => a.startsWith("@refractkit/css@"))).toBe(false);
    expect(rd(dir, "src/index.scss")).toBe(`/* app */\n${USE}\n.app { margin: 0 }\n`);
    expect(rd(dir, "vite.config.ts")).toContain(`css: {\n    preprocessorOptions: {\n      scss: {\n        loadPaths: [${HERE}],\n`);
    expect(rd(dir, "vite.config.ts")).toContain(`      sass: {\n        loadPaths: [${HERE}],\n`);
    expect(rd(dir, "vite.config.ts").match(/import \{ fileURLToPath \}/g)).toHaveLength(1);
    expect(rd(dir, "src/main.ts")).not.toContain("theme.css");
    expect(existsSync(join(dir, "refract", "scss", "_theme.scss"))).toBe(true);
    expect(r.out).toContain('add `@use "refract/scss/api" as acme;`');
    expect(r.out).not.toContain("no css adapter");
    const before = listing(dir);
    // the stub install writes nothing: what a real one would record
    const pkg = JSON.parse(rd(dir, "package.json")) as R;
    pkg["devDependencies"] = { ...pkg["devDependencies"], sass: "^1.50.0", "@refractkit/core": "^0.2.0", "@refractkit/scss": "^0.2.0", "@refractkit/vite": VITE_PLUGIN_RANGE };
    writeFileSync(join(dir, "package.json"), `${JSON.stringify(pkg, null, 2)}\n`);
    for (const argv of [["init", "--adapter", "scss"], ["init"]]) {
      const again = await run(dir, argv);
      expect(again.out, argv.join(" ")).toContain("nothing to do");
      expect(again.calls).toEqual([]);
    }
    expect(listing(dir).filter((x) => !x.startsWith("/package.json"))).toEqual(before.filter((x) => !x.startsWith("/package.json")));
  });
  it("Vite with css,scss: the page loads the theme once, from the @use line; with a .css root, or none, from theme.css", async () => {
    const scss = vite("scss");
    const r = await init(scss, "css,scss");
    expect(rd(scss, "src/index.scss")).toContain(USE);
    expect(rd(scss, "src/main.ts")).not.toContain("theme.css");
    expect(r.out).toContain("theme.css is not imported");

    for (const sheet of ["css", "none"] as const) {
      const dir = vite(sheet);
      const c = await init(dir, "css,scss");
      expect(rd(dir, "src/main.ts"), sheet).toContain('import "@refract-theme/theme.css";');
      if (sheet === "css") expect(rd(dir, "src/index.css")).not.toContain("@use");
      expect(existsSync(join(dir, "src", "index.scss"))).toBe(false);
      expect(c.out).toContain("the theme loads once, from theme.css");
      expect(rd(dir, "vite.config.ts")).toContain("loadPaths");
    }
  });
  it("scss alone with a .css root, or none: the @use line is printed with where it belongs; no file is renamed or created", async () => {
    for (const [sheet, says] of [["css", "src/index.css is CSS"], ["none", "no root stylesheet was found"]] as const) {
      const dir = vite(sheet);
      const r = await init(dir);
      expect(r.out).toContain(says);
      expect(r.out).toContain(USE);
      expect(rd(dir, "src/main.ts")).not.toContain("theme.css");
      expect(existsSync(join(dir, "src", "index.scss"))).toBe(false);
      expect(rd(dir, "vite.config.ts")).toContain("loadPaths");
    }
  });
  it("Next: sassOptions.loadPaths and the @use line; .css and no root stylesheet", async () => {
    const dir = next("scss");
    await init(dir);
    expect(rd(dir, "app/globals.scss")).toBe(`${USE}\nbody { margin: 0 }\n`);
    expect(rd(dir, "next.config.ts")).toContain('sassOptions: {\n    loadPaths: ["."],\n  }');
    expect(rd(dir, "next.config.ts")).toContain("export default withRefract(nextConfig)");
    expect(rd(dir, "app/layout.tsx")).not.toContain("theme.css");

    const css = next("css");
    await init(css, "css,scss");
    expect(rd(css, "app/layout.tsx")).toContain("theme.css");
    expect(rd(css, "app/globals.css")).not.toContain("@use");

    const none = next("none");
    const r = await init(none);
    expect(r.out).toContain("no root stylesheet was found");

    // no next.config: the plugin creates it, and it gets the load path too
    const bare = next("scss");
    rmSync(join(bare, "next.config.ts"));
    await init(bare);
    expect(rd(bare, "next.config.mjs")).toContain("sassOptions");
  });
  it("a config init can't edit: the load path is printed and the file untouched", async () => {
    const fn = 'import { defineConfig } from "vite";\nexport default defineConfig(() => ({ plugins: [] }));\n';
    const dir = vite("scss", { "vite.config.ts": fn });
    const r = await init(dir);
    expect(r.out).toContain(`css: { preprocessorOptions: { scss: { loadPaths: [${HERE}] }, sass: { loadPaths: [${HERE}] } } }`);
    expect(rd(dir, "vite.config.ts")).not.toContain("loadPaths");
    const n = next("scss", { "next.config.ts": "export default () => ({});\n" });
    const nr = await init(n);
    expect(nr.out).toContain('sassOptions: { loadPaths: ["."] }');
    expect(rd(n, "next.config.ts")).not.toContain("loadPaths");
  });
  it("an existing css object and loadPaths are extended, not replaced", async () => {
    const dir = vite("scss", { "vite.config.ts": 'export default {\n  css: { preprocessorOptions: { scss: { loadPaths: ["styles"] } } },\n};\n' });
    await init(dir);
    expect(rd(dir, "vite.config.ts")).toContain(`loadPaths: ["styles", ${HERE}]`);
    expect(rd(dir, "vite.config.ts")).toContain("sass: {");
  });
  it("another out: the @use line and the closing line name it", async () => {
    const dir = vite("scss", { "refract.config.ts": 'export default { out: "src/theme-built", adapters: ["scss"] };\n' });
    const r = await init(dir);
    expect(rd(dir, "src/index.scss")).toContain('@use "src/theme-built/scss/theme";');
    expect(r.out).toContain('@use "src/theme-built/scss/api" as acme;');
  });
  it("a kept config without scss wires no Sass: a line says to add it", async () => {
    const dir = vite("scss", { "refract.config.ts": 'export default { adapters: ["css"] };\n' });
    const r = await init(dir, "css,scss");
    expect(rd(dir, "src/index.scss")).not.toContain("@use");
    expect(rd(dir, "src/main.ts")).toContain("theme.css");
    expect(r.out).toContain('add "scss" to its `adapters`');
  });
  it("theme.css already imported stays, and the swap is printed", async () => {
    const dir = vite("scss", { "src/main.ts": 'import "@refract-theme/theme.css";\nimport "./index.scss";\n' });
    const r = await init(dir, "css,scss");
    expect(rd(dir, "src/index.scss")).not.toContain("@use");
    expect(r.out).toContain("the theme loads from theme.css (src/main.ts)");
  });
  it("a root with its own theme module gets the @use under another name", async () => {
    const dir = vite("scss", { "src/index.scss": '@use "./theme";\n', "src/_theme.scss": "" });
    await init(dir);
    expect(rd(dir, "src/index.scss")).toBe('@use "refract/scss/theme" as refract-theme;\n@use "./theme";\n');
  });
  it("font faces: their line follows the theme's, on the first run and once", async () => {
    const theme = 'export default { typography: { fontFaces: { Inter: { src: "/fonts/inter.woff2" } } } };\n';
    const dir = vite("scss", { "theme.ts": theme });
    await init(dir);
    expect(existsSync(join(dir, "refract", "scss", "_fonts.scss")), "the theme has font faces").toBe(true);
    expect(rd(dir, "src/index.scss")).toContain(`${USE}\n@use "refract/scss/fonts";\n`);
    await init(dir);
    expect(rd(dir, "src/index.scss").match(/scss\/fonts/g)).toHaveLength(1);
  });
  it("sass or sass-embedded present: not installed again", async () => {
    for (const name of ["sass", "sass-embedded"]) {
      const dir = vite("scss", { "package.json": JSON.stringify({ name: "acme-web", devDependencies: { vite: "6.0.0", [name]: "1.90.0" } }) });
      const r = await init(dir);
      expect(r.calls[0]!.args.some((a) => a.startsWith("sass"))).toBe(false);
      expect(r.out).toContain(`keep      ${name}  (present)`);
    }
  });
  it("--dry-run --json shows the same changes and writes nothing", async () => {
    const dir = vite("scss");
    const before = listing(dir);
    const d = await dry(dir, {}, "--adapter", "scss");
    expect(listing(dir)).toEqual(before);
    const edits = (d.changes as R[]).filter((c) => c.kind === "edit").map((c) => c.path);
    expect(edits).toEqual(expect.arrayContaining(["src/index.scss", "vite.config.ts"]));
    expect(edits).not.toContain("src/main.ts");
    expect((d.changes as R[]).find((c) => c.kind === "install")!.packages).toContain("sass");
    const real = JSON.parse((await run(dir, ["init", "--adapter", "scss", "--json"])).out) as R;
    expect((real["result"].changes as R[]).filter((c) => c.kind === "edit").map((c) => c.path)).toEqual(edits);
  });
  it("plain sass: the input of the sass script gets the line, --load-path is printed (or found), no script is edited", async () => {
    const script = "sass styles/app.scss:dist/app.css";
    const plain = (s: string): string => project({ "package.json": JSON.stringify({ name: "acme-web", scripts: { css: s } }), "styles/app.scss": "a { color: red }\n", "index.html": "<html><head></head></html>\n" }, { link: true });
    const dir = plain(script);
    const r = await init(dir, "css,scss");
    // no load path yet: the sheet is left alone and the page gets theme.css
    expect(rd(dir, "styles/app.scss")).not.toContain("@use");
    expect(rd(dir, "index.html")).toContain("theme.css");
    expect(r.out).toContain("add `--load-path=.` to your `sass` command");
    expect((JSON.parse(rd(dir, "package.json")) as R)["scripts"].css).toBe(script);
    const with_ = plain("sass --load-path=. styles/app.scss dist/app.css");
    const w = await init(with_);
    expect(w.out).not.toContain("add `--load-path");
    expect(rd(with_, "styles/app.scss")).toContain(USE);
  });
  it("link: the package path, no load path for Vite, node_modules for plain sass", async () => {
    const config = 'export default { link: true, adapters: ["scss"] };\n';
    const dir = vite("scss", { "refract.config.ts": config });
    await init(dir);
    expect(rd(dir, "src/index.scss")).toContain('@use "@refractkit/manifest/scss/theme";');
    expect(rd(dir, "vite.config.ts")).not.toContain("loadPaths");
    const files = (css: string): Record<string, string> => ({ "package.json": JSON.stringify({ name: "acme-web", scripts: { css } }), "refract.config.ts": config, "src/main.scss": "a { b: c }\n" });
    const plain = project(files("sass src/main.scss out.css"), { link: true });
    const r = await init(plain);
    expect(rd(plain, "src/main.scss")).not.toContain("@use");
    expect(r.out).toContain("--load-path=node_modules");
    const flagged = project(files("sass --load-path=node_modules src/main.scss out.css"), { link: true });
    await init(flagged);
    expect(rd(flagged, "src/main.scss")).toContain('@use "@refractkit/manifest/scss/theme";');
  });
  it("package (published, not installed): the line is printed, not written", async () => {
    const dir = vite("scss", { "refract.config.ts": 'export default { package: "@acme/theme", adapters: ["scss"] };\n' });
    const r = await init(dir);
    expect(rd(dir, "src/index.scss")).not.toContain("@use");
    expect(r.out).toContain("install @acme/theme first");
    expect(rd(dir, "vite.config.ts")).not.toContain("loadPaths");
  });
  const FN = 'import { defineConfig } from "vite";\nexport default defineConfig(() => ({ plugins: [] }));\n';
  const todo = (out: string): string[] => out.split("\n").filter((l) => l.startsWith("do this yourself for now:") && l.includes("@use "));
  const plainApp = (files: Record<string, string>, scripts: Record<string, string> = { css: "sass --load-path=. src/main.scss out.css" }): string =>
    project({ "package.json": JSON.stringify({ name: "acme-web", scripts }), ...files }, { link: true });

  it("a .sass root: both syntaxes get the load path, the line has no semicolon, and the advice speaks of Sass files", async () => {
    const dir = vite("none", { "src/main.ts": 'import "./index.sass";\n', "src/index.sass": ".app\n  margin: 0\n" });
    const r = await init(dir);
    expect(rd(dir, "src/index.sass")).toBe('@use "refract/scss/theme"\n.app\n  margin: 0\n');
    const config = rd(dir, "vite.config.ts");
    expect(config).toContain("scss: {");
    expect(config).toContain("sass: {");
    expect(r.out).toContain('in your Sass files add `@use "refract/scss/api" as acme`');
    expect(r.out).not.toContain('as acme;');
  });
  it("Vite: a load path missing under one syntax is added on a re-run; every dot form counts as present", async () => {
    for (const dot of ['"."', '"./"', HERE]) {
      const dir = vite("scss", { "vite.config.ts": `import { fileURLToPath } from "node:url";\nexport default {\n  css: { preprocessorOptions: { scss: { loadPaths: [${dot}] } } },\n};\n` });
      await init(dir);
      const config = rd(dir, "vite.config.ts");
      expect(config, dot).toContain(`scss: { loadPaths: [${dot}] }, sass: {`);
      expect(config.match(/loadPaths/g), dot).toHaveLength(2);
      const again = await init(dir);
      expect(again.out, dot).toContain("Sass load path present");
      expect(rd(dir, "vite.config.ts")).toBe(config);
    }
  });
  it("no load path to write: no @use line, one item with both lines in order; after the config is edited a second run writes the line", async () => {
    const shapes = {
      function: FN,
      spread: 'const base = {};\nexport default { ...base };\n',
      variable: 'const paths = ["src"];\nexport default { css: { preprocessorOptions: { scss: { loadPaths: paths } } } };\n',
      commonjs: "module.exports = {};\n",
    };
    for (const [name, text] of Object.entries(shapes)) {
      const file = name === "commonjs" ? "vite.config.cjs" : "vite.config.ts";
      const more: Record<string, string> = { [file]: text };
      const dir = vite("scss", more);
      if (name === "commonjs") rmSync(join(dir, "vite.config.ts"));
      const r = await init(dir);
      expect(rd(dir, "src/index.scss"), name).not.toContain("@use");
      const items = todo(r.out);
      expect(items, name).toHaveLength(1);
      expect(items[0]).toMatch(new RegExp(`${file.replace(/\./g, "\\.")}: add \`css: \\{ preprocessorOptions.*then run \`refract init\` again.*@use "refract/scss/theme";`));
    }
    // the same with css: the page keeps theme.css until the Sass line is in
    const dir = vite("scss", { "vite.config.ts": FN });
    const r = await init(dir, "css,scss");
    expect(rd(dir, "src/index.scss")).not.toContain("@use");
    expect(rd(dir, "src/main.ts")).toContain("theme.css");
    expect(r.out).not.toContain("theme.css is not imported");
    expect(todo(r.out)[0]).toContain("remove the theme.css import from src/main.ts");
    // the item followed: the config lines pasted, the import removed, init again
    writeFileSync(join(dir, "vite.config.ts"), `import { fileURLToPath } from "node:url";\nimport { defineConfig } from "vite";\nexport default defineConfig(() => ({ css: { preprocessorOptions: { scss: { loadPaths: [${HERE}] }, sass: { loadPaths: [${HERE}] } } } }));\n`);
    writeFileSync(join(dir, "src/main.ts"), 'import "./index.scss";\n');
    const again = await init(dir, "css,scss");
    expect(rd(dir, "src/index.scss")).toContain(USE);
    expect(rd(dir, "src/main.ts")).not.toContain("theme.css");
    expect(todo(again.out)).toEqual([]);
  });
  it("no load path to write: Next, no TypeScript, a plain script without the flag, a .css root", async () => {
    const n = next("scss", { "next.config.ts": "export default () => ({});\n" });
    const nr = await init(n, "css,scss");
    expect(rd(n, "app/globals.scss")).not.toContain("@use");
    expect(rd(n, "app/layout.tsx")).toContain("theme.css");
    expect(todo(nr.out)).toHaveLength(1);
    // without the compiler API only the stock shape is edited
    const stock = vite("scss");
    await run(stock, ["init", "--adapter", "scss"], { noTypescript: true });
    expect(rd(stock, "vite.config.ts").match(/loadPaths/g)).toHaveLength(2);
    expect(rd(stock, "src/index.scss")).toContain(USE);
    const odd = vite("scss", { "vite.config.ts": FN });
    await run(odd, ["init", "--adapter", "scss"], { noTypescript: true });
    expect(rd(odd, "src/index.scss")).not.toContain("@use");
    // two scripts: the flag of the other one does not help the chosen sheet
    const two = plainApp({ "src/main.scss": "a { b: c }\n", "src/admin.scss": "a { b: c }\n" }, { a: "sass src/main.scss a.css", b: "sass --load-path=. src/admin.scss b.css" });
    await init(two);
    expect(rd(two, "src/main.scss")).not.toContain("@use");
    const css = vite("css", { "vite.config.ts": FN });
    const cr = await init(css);
    expect(todo(cr.out)).toHaveLength(1);
    expect(todo(cr.out)[0]).toMatch(/add `css: .*; then src\/index\.css is CSS/);
  });
  it("a sheet that has the @use and no load path gets a warning naming Sass's error, and no theme.css", async () => {
    const dir = vite("scss", { "vite.config.ts": FN, "src/index.scss": `${USE}\n` });
    const r = await init(dir, "css,scss");
    expect(r.out).toContain("Can't find stylesheet to import");
    expect(rd(dir, "src/main.ts")).not.toContain("theme.css");
    expect(rd(dir, "src/index.scss")).toBe(`${USE}\n`);
  });
  it("theme.css under another out is seen, and not imported twice", async () => {
    const config = (adapters: string): string => `export default { out: "./src/design", adapters: ${adapters} };\n`;
    const forms = ["./design/theme.css", "@refract-theme/theme.css"];
    for (const spec of forms) {
      const main = `import "${spec}";\nimport "./index.scss";\n`;
      const dir = vite("scss", { "refract.config.ts": config('["css", "scss"]'), "src/main.ts": main });
      const r = await init(dir, "css,scss");
      expect(rd(dir, "src/main.ts"), spec).toBe(main);
      expect(rd(dir, "src/index.scss"), spec).not.toContain("@use");
      expect(r.out, spec).toContain("the theme loads from theme.css (src/main.ts)");
    }
    // the relative import init writes itself, seen on the run that adds scss
    const dir = vite("scss", { "refract.config.ts": config('["css"]'), "vite.config.ts": FN });
    await run(dir, ["init"]);
    expect(rd(dir, "src/main.ts")).toContain('"./design/theme.css"');
    writeFileSync(join(dir, "refract.config.ts"), config('["css", "scss"]'));
    await run(dir, ["init"]);
    expect(rd(dir, "src/main.ts").match(/theme\.css/g)).toHaveLength(1);
  });
  it("the root stylesheet is the first one the entry imports, whatever its type", async () => {
    const files = { "src/main.ts": 'import "./index.css";\nimport "./card.scss";\n', "src/index.css": "", "src/card.scss": ".card { color: red }\n" };
    for (const adapter of ["scss", "css,scss"]) {
      const dir = vite("none", files);
      const r = await init(dir, adapter);
      expect(rd(dir, "src/card.scss")).toBe(files["src/card.scss"]);
      expect(r.out).toContain("src/index.css is CSS");
      expect(rd(dir, "src/main.ts").includes("theme.css")).toBe(adapter === "css,scss");
    }
  });
  it("an object holding only a comment keeps it", async () => {
    const dir = next("scss", { "next.config.ts": "const nextConfig = {\n  /* config options here */\n};\n\nexport default nextConfig;\n" });
    await init(dir);
    expect(rd(dir, "next.config.ts")).toContain("{\n  /* config options here */\n  sassOptions: {");
  });
  it("a sass range that can't reach 1.50.0, or an older installed copy, gets a warning; the dependency stays", async () => {
    const app = (range: string, more: Record<string, string> = {}): string => vite("scss", { "package.json": JSON.stringify({ name: "acme-web", devDependencies: { vite: "6.0.0", sass: range } }), ...more });
    for (const range of ["~1.32.0", "1.49.9", "<1.50.0", "^0.9.0", "1.32.x", "1.0.0 - 1.40.0"]) {
      const dir = app(range);
      const r = await init(dir);
      expect(r.out, range).toContain(`sass ${JSON.stringify(range)}`);
      expect(r.out, range).toContain('"^1.50.0"');
      expect((JSON.parse(rd(dir, "package.json")) as R)["devDependencies"].sass).toBe(range);
    }
    for (const range of ["^1.32.0", "~1.50.0", ">=1.32.0", "1.x", "*", "^1.0.0 || ~1.20.0"]) {
      expect((await init(app(range))).out, range).not.toContain("older than");
    }
    expect((await init(app("^1.32.0", { "node_modules/sass/package.json": '{"name":"sass","version":"1.32.0"}' }))).out).toContain("older than");
  });
  it("the adapters warning says to run init again", async () => {
    const dir = vite("scss", { "refract.config.ts": 'export default { adapters: ["css"] };\n' });
    expect((await init(dir)).out).toContain('to its `adapters`, then run refract init again');
  });
  it("two sass scripts: the file chosen and the other one are named", async () => {
    const dir = plainApp({ "src/main.scss": "a { b: c }\n", "src/admin.scss": "a { b: c }\n" }, { a: "sass --load-path=. src/main.scss a.css", b: "sass --load-path=. src/admin.scss b.css" });
    const r = await init(dir);
    expect(r.out).toMatch(/keep +src\/admin\.scss +\(.*src\/main\.scss/);
    expect(rd(dir, "src/admin.scss")).not.toContain("@use");
  });
  it("CRLF and a BOM are kept; a commented-out theme line is not the line", async () => {
    const dir = vite("scss", { "src/index.scss": `\uFEFF// ${USE}\r\n/* ${USE} */\r\n.app { margin: 0 }\r\n` });
    await init(dir);
    expect(rd(dir, "src/index.scss")).toBe(`\uFEFF// ${USE}\r\n/* ${USE} */\r\n${USE}\r\n.app { margin: 0 }\r\n`);
    const bare = vite("scss", { "src/index.scss": "\uFEFF.app { margin: 0 }\n" });
    await init(bare);
    expect(rd(bare, "src/index.scss")).toBe(`\uFEFF${USE}\n.app { margin: 0 }\n`);
  });
  it("a config with a spread is not edited", async () => {
    const config = 'const base = {};\nexport default { ...base, plugins: [] };\n';
    const dir = vite("scss", { "vite.config.ts": config });
    await init(dir);
    expect(rd(dir, "vite.config.ts")).not.toContain("loadPaths");
  });
  it("an @layer order behind the theme's line is warned about, on every run while it is so", async () => {
    const dir = vite("scss", { "src/index.scss": "@layer app, refract;\n" });
    for (const run_ of [1, 2]) expect((await init(dir)).out, String(run_)).toContain("`@layer … refract` order comes after the theme's @use");
    writeFileSync(join(dir, "src/index.scss"), `@use "order";\n${USE}\n`);
    expect((await init(dir)).out).not.toContain("@layer");
  });
  it("monorepo flags refuse --adapter scss", async () => {
    const r = await run(project({ "package.json": '{"name":"acme","workspaces":["apps/*"]}' }), ["init", "--app", "apps/web", "--adapter", "scss"]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("--adapter is not available with --theme or --app yet");
  });
});

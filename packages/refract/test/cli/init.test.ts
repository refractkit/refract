// M1.T8.S4b (step 194b): `refract init` detects the project, prints its change list, installs through a hook (never for real), writes theme.ts (or the starter's files) and runs the first build.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";
import ts from "typescript";
import { execOf, installCommand, spawnSpec, spawnRun, themeText } from "../../src/cli/init";
import { insertFirstImport, planWiring, softScript, wrapDev } from "../../src/cli/wire";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const FIXTURES = join(PKG, "test", "cli", "fixtures", "init");
const LINKS: Record<string, string> = {
  refract: PKG,
  "refract-css": join(PKG, "..", "refract-css"),
  "refract-json": join(PKG, "..", "refract-json"),
  "refract-starter": join(PKG, "..", "refract-starter"),
};
const CORE = "@theme-registry/refract";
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
    mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
    for (const [n, target] of Object.entries(LINKS)) symlinkSync(target, join(dir, "node_modules", "@theme-registry", n), "dir");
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
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listing(join(dir, e.name), base) : [`${join(dir, e.name).slice(base.length)}:${statSync(join(dir, e.name)).size}`]));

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
    expect(lib.changes.find((c: R) => c.kind === "not-yet" && /library/.test(c.what))).toBeDefined();
    // `main` alone is what `npm init -y` writes: plain
    expect(await dry(project({}, { fixture: "npm-init-y" }))).toMatchObject({ framework: "plain" });
    expect(await dry(project({ "package.json": '{"name":"acme-web","exports":{".":"./index.js"}}' }))).toMatchObject({ framework: "library" });
    // a Vite package with exports and no index.html is a library; with an index.html it is an app
    expect(await dry(project({ "package.json": '{"name":"acme-web","exports":"./x.js","devDependencies":{"vite":"6.0.0"}}' }))).toMatchObject({ framework: "library" });
    expect(await dry(project({ "package.json": '{"name":"acme-web","exports":"./x.js","devDependencies":{"vite":"6.0.0"}}', "index.html": "<html></html>" }))).toMatchObject({ framework: "vite" });
  });
  it("Astro, Nuxt, SvelteKit, Remix and Angular are named, not plain, and the line says to add the import yourself", async () => {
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
      expect(r.changes.find((c: R) => c.kind === "not-yet").what).toContain("add the import yourself");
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
    expect(r.out).toContain("install   npm install -D @theme-registry/refract@^");
    expect(r.out).toContain("@theme-registry/refract-css@^");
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
    expect(j.changes.find((c: R) => c.kind === "install").packages).toHaveLength(3);
    expect(j.changes.filter((c: R) => c.kind === "write").map((c: R) => c.path)).toEqual(["theme.ts", "src/components/field.theme.ts", "src/components/card.theme.ts", "src/components/dialog.theme.ts", "src/components/menu.theme.ts"]);
    expect(j.changes.find((c: R) => c.kind === "keep").path).toBe("src/components/button.theme.ts");
  });
  it("a package is present only when a dependency list names it at a satisfying version and node_modules holds a copy", async () => {
    const v = (JSON.parse(readFileSync(join(PKG, "package.json"), "utf8")) as { version: string }).version;
    const declared = JSON.stringify({ name: "acme-web", devDependencies: { [CORE]: `^${v}` } });
    const both = await dry(project({ "package.json": declared }, { link: true }));
    expect(both.changes.find((c: R) => c.kind === "keep")).toMatchObject({ package: CORE, reason: "present" });
    expect(both.changes.find((c: R) => c.kind === "install").packages).toEqual(["@theme-registry/refract-css"]);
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
      expect(r.calls).toEqual([{ cmd: m, args: [...flags, `@theme-registry/refract@^${v}`, `@theme-registry/refract-css@^${v}`], cwd: dir }]);
    }
  });
  it("writes theme.ts as ADR 0006's block, no config, and the first build prints --<prefix>-color-brand into ./refract/", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}' }, { link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    const text = readFileSync(join(dir, "theme.ts"), "utf8");
    expect(text).toBe(`import type { RawThemeInput } from "@theme-registry/refract";

export default {
  colors: { brand: "#4c6ef5", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
} satisfies RawThemeInput;
`);
    expect(existsSync(join(dir, "refract.config.ts"))).toBe(false);
    expect(readdirSync(dir).filter((f) => f.startsWith("refract.config"))).toEqual([]);
    expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toMatch(/--acme-color-brand\s*:/);
    expect(r.out).toContain("prefix: acme");
    expect(r.out).toContain("refract dev");
    expect(r.out).toContain("run `npx refract dev`");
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
    expect(r.calls[0]!.args.filter((a) => a.startsWith("@theme-registry/"))).toHaveLength(3);
    const text = readFileSync(join(dir, "theme.ts"), "utf8");
    expect(text).toContain('import starter from "@theme-registry/refract-starter";');
    expect(text).toContain("extends: starter");
    expect(text).toContain("refract check --list");
    for (const f of ["button", "field", "card", "dialog", "menu"]) expect(existsSync(join(dir, "src", "components", `${f}.theme.ts`))).toBe(true);
    expect(readFileSync(join(dir, "src", "components", "button.theme.ts"), "utf8")).toBe(readFileSync(join(LINKS["refract-starter"]!, "templates", "components", "button.theme.ts"), "utf8"));
    expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toMatch(/\.acme-button\b/);
    expect(existsSync(join(dir, "refract.config.ts"))).toBe(false);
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
    const deps = { [CORE]: `^${v}`, "@theme-registry/refract-css": `^${v}` };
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
    const dir = project({ "package.json": JSON.stringify({ name: "acme-web", devDependencies: { [CORE]: `^${v}`, "@theme-registry/refract-css": `^${v}` } }) }, { link: true });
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
    expect(r.err).toContain("pnpm add -D @theme-registry/refract@^");
    expect(listing(dir)).toEqual(before);
    // a throwing runner is the same failure
    let err = "";
    const code = await main(["init"], { cwd: dir, stdout: { write: () => undefined }, stderr: { write: (t) => (err += t) }, init: { run: () => Promise.reject(new Error("boom")), userAgent: "" } });
    expect(code).toBe(1);
    expect(err).toContain("cli.init-install-failed");
    expect(listing(dir)).toEqual(before);
  });
  it("--adapter json writes the config, installs the json package, and the first build writes theme.json; scss (a stub package) and unknown adapters are exit 2", async () => {
    const dir = project({ "package.json": '{"name":"acme-web"}' }, { link: true });
    const r = await run(dir, ["init", "--adapter", "json"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(readFileSync(join(dir, "refract.config.ts"), "utf8")).toBe('import type { RefractConfig } from "@theme-registry/refract/config";\n\nexport default {\n  adapters: [{ use: "json" }],\n} satisfies RefractConfig;\n');
    const pkgs = r.calls[0]!.args.filter((a) => a.startsWith("@theme-registry/"));
    expect(pkgs.map((p) => p.replace(/@\^.*$/, ""))).toEqual(["@theme-registry/refract", "@theme-registry/refract-json"]);
    expect(existsSync(join(dir, "refract", "theme.json"))).toBe(true);
    for (const name of ["scss", "styled-components", "swift"]) {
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
    for (const [lock, exec] of [["pnpm-lock.yaml", "pnpm exec"], ["yarn.lock", "yarn"], ["bun.lock", "bunx"], ["package-lock.json", "npx"]]) {
      const dir = project({ "package.json": '{"name":"acme-web","dependencies":{"next":"15.0.0"}}', [lock!]: "", "src/app/layout.tsx": "export default null;\n" }, { link: true });
      const r = await run(dir, ["init"]);
      expect(r.code, r.out + r.err).toBe(0);
      expect(r.out).toContain(`run \`${exec} refract dev\` (or \`${exec} refract build --watch\`)`);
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
    expect(r.err).toContain("written before it: theme.ts");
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
  pkg["devDependencies"] = { ...pkg["devDependencies"], [CORE]: `^${v}`, "@theme-registry/refract-css": `^${v}` };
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
    expect(scripts(dir)).toMatchObject({ dev: "refract dev -- next dev", build: "next build", prepare: SOFT, prebuild: "refract build", "theme:build": "refract build" });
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
    expect(scripts(dir)["dev"]).toBe("refract dev -- next dev");
  });
  it("create-vite react-ts (oxlint, no ESLint config): wired, no line left; single quotes and no semicolons are kept in every inserted line", async () => {
    const dir = project({}, { fixture: "cv-react-ts", link: true });
    const r = await run(dir, ["init"]);
    expect(r.code, r.out + r.err).toBe(0);
    expect(todoLines(r.out)).toEqual([]);
    expect(rd(dir, "vite.config.ts")).toBe(`import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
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
    expect(scripts(dir)).toMatchObject({ dev: "refract dev -- vite", build: "tsc -b && vite build", prepare: SOFT, prebuild: "refract build" });
  });
  it("create-vite react (JS, no TypeScript): everything but the Vite alias, which is printed; the CSS import is the relative one", async () => {
    const dir = project({}, { fixture: "cv-react", link: true });
    const r = await run(dir, ["init"], { noTypescript: true });
    expect(r.code, r.out + r.err).toBe(0);
    expect(todoLines(r.out)).toHaveLength(1);
    expect(todoLines(r.out)[0]).toContain('vite.config.js: add `resolve.alias["@refract-theme"] = fileURLToPath(new URL("./refract", import.meta.url))`');
    expect(rd(dir, "src/main.jsx").split("\n")[0]).toBe("import '../refract/theme.css'");
    expect(existsSync(join(dir, "eslint.config.js"))).toBe(false);
    expect(rd(dir, "vite.config.js")).toBe(readFileSync(join(FIXTURES, "cv-react", "vite.config.js"), "utf8"));
    expect(scripts(dir)["dev"]).toBe("refract dev -- vite");
    expect(rd(dir, "package.json").endsWith("}\n")).toBe(true);
  });
  it("every real template is idempotent: a second run lists everything present and writes nothing", async () => {
    for (const [fixture, hooks] of [["cna-ts", {}], ["cna-js", { noTypescript: true }], ["cv-react-ts", {}], ["cv-react", { noTypescript: true }]] as const) {
      const dir = project({}, { fixture, link: true });
      withDeps(dir);
      expect((await run(dir, ["init"], hooks)).code).toBe(0);
      const after = snapshot(dir);
      const second = await run(dir, ["init"], hooks);
      expect(second.code, fixture + second.out + second.err).toBe(0);
      expect(second.out, fixture).toContain("nothing to do");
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
    expect(rd(used, "vite.config.ts")).toBe(before);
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
    expect(rd(dir, "package.json")).toBe(`{\r\n\t"name": "acme-web",\r\n\t"dependencies": { "next": "15.0.0" },\r\n\t"scripts": {\r\n\t\t"prepare": "${SOFT}",\r\n\t\t"prebuild": "refract build",\r\n\t\t"theme:build": "refract build"\r\n\t}\r\n}\r\n`);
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

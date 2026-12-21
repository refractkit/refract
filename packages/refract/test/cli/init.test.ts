// M1.T8.S4b (step 194b): `refract init` detects the project, prints its change list, installs through a hook (never for real), writes theme.ts (or the starter's files) and runs the first build.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";
import { execOf, installCommand, spawnSpec, spawnRun, themeText } from "../../src/cli/init";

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
const run = async (cwd: string, argv: string[], hooks: { code?: number; userAgent?: string; log?: string } = {}) => {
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
  it("--json: { framework, router?, packageManager, prefix, changes } with the kinds install, write, keep, build, not-yet", async () => {
    const dir = project({ "src/components/button.theme.ts": "export default {};\n" }, { fixture: "next", dirs: ["src/app"], link: true });
    const j = await dry(dir, {}, "--starter");
    expect(Object.keys(j).sort()).toEqual(["changes", "dryRun", "framework", "packageManager", "prefix", "router"]);
    expect(j.prefix).toEqual({ value: "acme", from: "package" });
    const kinds = new Set(j.changes.map((c: R) => c.kind));
    expect([...kinds].sort()).toEqual(["build", "install", "keep", "not-yet", "write"]);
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
      expect(r.out).toContain('add `import "../../refract/theme.css";` to `src/app/layout.tsx`');
    }
    const cases: [Record<string, string>, string][] = [
      [{ "app/layout.jsx": "" }, 'add `import "../refract/theme.css";` to `app/layout.jsx`'],
      [{ "pages/_app.js": "" }, 'add `import "../refract/theme.css";` to `pages/_app.js`'],
    ];
    for (const [files, line] of cases) {
      const dir = project({ "package.json": '{"name":"acme-web","dependencies":{"next":"15.0.0"}}', ...files });
      expect((await run(dir, ["init", "--dry-run"])).out).toContain(line);
    }
    const vite = project({ "package.json": '{"name":"acme-web","devDependencies":{"vite":"6.0.0"}}', "src/main.ts": "" });
    expect((await run(vite, ["init", "--dry-run"])).out).toContain('add `import "../refract/theme.css";` to `src/main.ts`');
    const plain = project({ "package.json": '{"name":"acme-web"}', "index.html": "<html></html>" });
    expect((await run(plain, ["init", "--dry-run"])).out).toContain('add `<link rel="stylesheet" href="/refract/theme.css">` to `index.html`');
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

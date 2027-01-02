// What the repo holds of themes, configs and token files, each built in a temp project with every published adapter, and every message code that comes out. Run after `pnpm -r build`:
// the adapters and the importer are loaded from their built packages, as a project loads them.
import { execFile } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { main } from "../../src/cli/index";
import { checkConfig } from "../../src/config";
import { build } from "../../src/build";
import { PROBES } from "./probes";

const PACKAGES = fileURLToPath(new URL("../../..", import.meta.url));
const REPO = join(PACKAGES, "..");
const GOLDEN = join(PACKAGES, "theme-fixtures", "golden");
const IMPORTS = join(PACKAGES, "refract-dtcg-import", "test", "fixtures");
const LINKED = { core: "refract", css: "refract-css", json: "refract-json", dtcg: "refract-dtcg", "dtcg-import": "refract-dtcg-import", starter: "refract-starter" };
/** The published adapters. */
export const ADAPTERS = ["css", "json", "dtcg"];

export interface Seen {
  code: string;
  level: string;
  /** The corpus entry that printed it. */
  from: string;
}
export interface CorpusRun {
  seen: Seen[];
  /** How many entries of each part ran. */
  ran: { docs: number; configs: number; golden: number; starter: number; imports: number; probes: number };
  /** An entry that gave no readable answer. */
  broken: string[];
}

const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

/** The `ts theme`, `json theme` and `ts config` blocks of the docs. */
const docsBlocks = (): { at: string; lang: string; kind: string; text: string }[] =>
  walk(join(REPO, "docs"))
    .filter((f) => f.endsWith(".md"))
    .sort()
    .flatMap((file) => {
      const text = readFileSync(file, "utf8");
      return [...text.matchAll(/^```(ts|json) (theme|config)\b[^\n]*\n([\s\S]*?)^```[ \t]*$/gm)].map((m) => ({ at: `${relative(REPO, file)}:${text.slice(0, m.index).split("\n").length}`, lang: m[1]!, kind: m[2]!, text: m[3]! }));
    });

export async function runCorpus(): Promise<CorpusRun> {
  const root = mkdtempSync(join(tmpdir(), "refract-codes-"));
  const out: CorpusRun = { seen: [], ran: { docs: 0, configs: 0, golden: 0, starter: 0, imports: 0, probes: 0 }, broken: [] };
  let made = 0;
  const project = (files: Record<string, string>, without: string[] = []): string => {
    const dir = join(root, `p${made++}`);
    mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
    const linked = Object.entries(LINKED).filter(([name]) => !without.includes(name));
    for (const [name, folder] of linked) symlinkSync(join(PACKAGES, folder), join(dir, "node_modules", "@refractkit", name), "dir");
    const pkg = { name: "acme-web", type: "module", devDependencies: Object.fromEntries(linked.map(([n]) => [`@refractkit/${n}`, "*"])) };
    for (const [name, text] of Object.entries({ "package.json": JSON.stringify(pkg), ...files })) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
    return dir;
  };
  const cli = async (from: string, cwd: string, argv: string[]): Promise<boolean> => {
    let stdout = "";
    let stderr = "";
    await main([...argv, "--json"], { cwd, init: { run: () => 0, userAgent: "" }, stdout: { write: (t) => (stdout += t) }, stderr: { write: (t) => (stderr += t) } });
    try {
      const envelope = JSON.parse(stdout) as { ok: boolean; messages: { code: string; level: string }[] };
      for (const m of envelope.messages) out.seen.push({ code: m.code, level: m.level, from });
      return envelope.ok;
    } catch {
      out.broken.push(`${from}: ${(stderr || stdout).slice(0, 300)}`);
      return false;
    }
  };
  const config = (themes: unknown[]): string => JSON.stringify({ themes, adapters: ADAPTERS.map((use) => ({ use })) });

  const jobs: (() => Promise<void>)[] = [];
  for (const block of docsBlocks()) {
    if (block.kind === "theme")
      jobs.push(async () => {
        out.ran.docs++;
        const file = `theme.${block.lang}`;
        await cli(block.at, project({ [file]: block.text, "refract.config.json": config([{ name: "docs", theme: `./${file}` }]) }), ["build"]);
      });
    else
      jobs.push(async () => {
        out.ran.configs++;
        const dir = project({ "refract.config.ts": block.text });
        try {
          const mod = (await import(pathToFileURL(join(dir, "refract.config.ts")).href)) as { default: unknown };
          for (const m of checkConfig(mod.default, "refract.config.ts")) out.seen.push({ code: m.code, level: m.level, from: block.at });
        } catch (e) {
          out.broken.push(`${block.at}: ${(e as Error).message.slice(0, 300)}`);
        }
      });
  }

  // the golden themes, each folder's TS and JSON forms, every theme as a root of its own (a child's `extends` brings its parent); the folders keep their places, for the themes' own imports
  const golden = (from: string, themes: unknown[], copy: string): void => {
    jobs.push(async () => {
      out.ran.golden++;
      const at = project({ "refract.config.json": config(themes) });
      cpSync(join(GOLDEN, copy), join(at, copy), { recursive: true });
      cpSync(join(GOLDEN, "types"), join(at, "types"), { recursive: true });
      await cli(from, at, ["build"]);
    });
  };
  for (const [folder, forms] of [["", ["theme", "json"]], ["extras", ["theme", "json"]], ["structures", ["theme", "json"]], ["harmony", ["theme", "json"]], ["utilities", ["theme"]]] as const)
    for (const form of forms) {
      const copy = join(folder, form);
      for (const file of readdirSync(join(GOLDEN, copy)).filter((f) => /\.(ts|json)$/.test(f))) golden(`golden/${copy}/${file}`, [{ name: "main", theme: `./${copy}/${file}` }], copy);
    }
  // and the root golden's own theme list: the parent with its brand island
  golden("golden/refract.config.ts", [{ name: "diffract", theme: "./theme/theme.ts" }, { name: "blue", theme: "./theme/brand-blue.ts", route: "island" }], "theme");

  // the starter theme with its component templates, as `init --starter` sets them up
  jobs.push(async () => {
    out.ran.starter++;
    const at = project({
      "theme.ts": `import starter from "@refractkit/starter";\nexport default { extends: starter, colors: { brand: { ladder: "#6d28d9" } } };\n`,
      "refract.config.json": config([{ name: "main", theme: "./theme.ts", include: ["components/*.theme.ts"] }]),
    });
    cpSync(join(PACKAGES, "refract-starter", "templates", "components"), join(at, "components"), { recursive: true });
    await cli("starter", at, ["build"]);
  });

  // token files through the importer, then what it wrote through the adapters
  const sources: [string, string, string][] = [
    ["import/single", join(IMPORTS, "single"), "tokens.json"],
    ["import/foreign", join(IMPORTS, "foreign"), "resolver.json"],
    ["import/dtcg", join(GOLDEN, "expected", "dtcg"), "theme.resolver.json"],
    ["import/dtcg-profile", join(GOLDEN, "expected", "dtcg-profile"), "theme.resolver.json"],
  ];
  for (const [from, dir, file] of sources)
    jobs.push(async () => {
      out.ran.imports++;
      const at = project({});
      cpSync(dir, at, { recursive: true });
      const before = new Set(readdirSync(at));
      if (!(await cli(from, at, ["import", file]))) return void out.broken.push(`${from}: the import failed`);
      // what the import wrote: `theme.json` and a `theme.<name>.json` per child (the source files may be named the same way)
      const written = readdirSync(at).filter((f) => !before.has(f) && /^theme(\..+)?\.json$/.test(f)).sort();
      writeFileSync(join(at, "refract.config.json"), config(written.map((f) => ({ name: f === "theme.json" ? "main" : f.slice(6, -5), theme: `./${f}` }))));
      await cli(`${from} build`, at, ["build"]);
    });

  for (const [code, probe] of Object.entries(PROBES))
    jobs.push(async () => {
      out.ran.probes++;
      const { files, argv, setup } = probe();
      const at = project(files);
      setup?.(at);
      await cli(`probe ${code}`, at, argv);
    });
  // the one build option no command line can get wrong: a `gzipSize` that throws
  jobs.push(async () => {
    out.ran.probes++;
    const { css } = (await import(pathToFileURL(join(PACKAGES, "refract-css", "dist", "index.esm.js")).href)) as { css: unknown };
    const r = await build({ format: 2, colors: { brand: { ladder: "#3b5bdb", live: true } } } as never, { prefix: "df", adapters: ["css"] } as never, {
      adapters: { css },
      gzipSize: () => {
        throw new Error("no gzip");
      },
    } as never);
    for (const m of r.messages) out.seen.push({ code: m.code, level: m.level, from: "probe build.gzip-size-failed" });
  });

  // `init --starter` with an install that installs nothing. The built command line in a process of its own, with a stand-in `npm` and no `NODE_PATH`: the test runner's finds every workspace package
  jobs.push(async () => {
    out.ran.probes++;
    const at = project({ "bin/npm": "#!/bin/sh\nexit 0\n" }, ["starter"]);
    chmodSync(join(at, "bin", "npm"), 0o755);
    const env: NodeJS.ProcessEnv = { ...process.env, PATH: `${join(at, "bin")}${delimiter}${process.env["PATH"] ?? ""}` };
    delete env["NODE_PATH"];
    delete env["npm_config_user_agent"];
    const stdout = await new Promise<string>((done) => execFile(process.execPath, [join(PACKAGES, "refract", "dist", "cli", "bin.cjs"), "init", "--starter", "--json"], { cwd: at, env, timeout: 30_000 }, (_, text) => done(text)));
    try {
      for (const m of (JSON.parse(stdout) as { messages: { code: string; level: string }[] }).messages) out.seen.push({ code: m.code, level: m.level, from: "probe cli.init-starter-missing" });
    } catch {
      out.broken.push(`probe cli.init-starter-missing: ${stdout.slice(0, 300)}`);
    }
  });

  try {
    let next = 0;
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (next < jobs.length) await jobs[next++]!();
    }));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  return out;
}

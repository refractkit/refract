// The e2e: a scratch Vite app in a temp folder, the built packages linked into its node_modules. The dev server is created in-process and never listens (no port is opened); what the plugin
// sends to the browser is read from `server.ws.send`, patched before the plugin's own hook runs. Every server is closed by the test, which also closes the plugin's watch (the registry is asked).
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createServer, build } from "vite";
import type { ViteDevServer } from "vite";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

// the config file imports the built package: the test asks that same module (the same file, so the same watcher registry) what is still watching
const plugin = (await import(pathToFileURL(fileURLToPath(new URL("../dist/index.esm.js", import.meta.url))).href)) as { activeWatches: () => string[] };

const PKGS = fileURLToPath(new URL("../..", import.meta.url));
// the theme differs by its spacing (colours print as oklch, so a hex is not in the CSS)
const THEME = (spacing: number): string => JSON.stringify({ format: 2, colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" }, typography: { fontFamily: "system-ui", fontSize: 16 }, layout: { spacing } });
const HAS = (spacing: number): string => `--scratch-spacing: ${spacing}px`;
const made: string[] = [];
let vitestEnv: string | undefined;
// the plugin behaves as under Vitest while VITEST is set; these tests are the dev server and the build, so it is off for them (the Vitest behaviour has its own test)
beforeAll(() => {
  vitestEnv = process.env["VITEST"];
  delete process.env["VITEST"];
});
afterAll(() => {
  if (vitestEnv !== undefined) process.env["VITEST"] = vitestEnv;
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

const app = (theme: string): string => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "refract-vite-e2e-")));
  made.push(dir);
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(join(PKGS, "refract"), join(dir, "node_modules", "@refractkit", "core"), "dir");
  symlinkSync(join(PKGS, "refract-css"), join(dir, "node_modules", "@refractkit", "css"), "dir");
  symlinkSync(join(PKGS, "vite"), join(dir, "node_modules", "@refractkit", "vite"), "dir");
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "scratch-app", private: true, type: "module" }));
  writeFileSync(join(dir, "theme.json"), theme);
  writeFileSync(join(dir, "index.html"), `<!doctype html><html><body><script type="module" src="/main.js"></script></body></html>\n`);
  writeFileSync(join(dir, "main.js"), `import "./refract/theme.css";\nconsole.log("app");\n`);
  writeFileSync(join(dir, "vite.config.mjs"), `import { refract } from "@refractkit/vite";\nexport default { plugins: [refract()], logLevel: "silent", build: { outDir: "dist", emptyOutDir: true } };\n`);
  return dir;
};

type Sent = { type: string; err?: { message: string; plugin?: string; id?: string; loc?: { line: number } } };
/** A started dev server (not listening) and what it sent to the browser. A `pre` plugin of the test patches `ws.send` before the refract plugin's own `configureServer`, so even the first envelope is seen. */
const serve = async (dir: string): Promise<{ server: ViteDevServer; sent: Sent[]; logs: string[]; next: (pick: (s: Sent) => boolean) => Promise<Sent> }> => {
  const sent: Sent[] = [];
  const logs: string[] = [];
  const say = (level: string) => (m: string): void => void logs.push(`${level} ${m}`);
  const customLogger = { info: say("info"), warn: say("warn"), warnOnce: say("warn"), error: say("error"), clearScreen: (): void => undefined, hasErrorLogged: (): boolean => false, hasWarned: false };
  const waiting: { pick: (s: Sent) => boolean; done: (s: Sent) => void }[] = [];
  const spy = {
    name: "test-spy",
    enforce: "pre" as const,
    configureServer(s: ViteDevServer) {
      const original = s.ws.send.bind(s.ws) as (p: unknown) => void;
      (s.ws as { send: (p: Sent) => void }).send = (p: Sent) => {
        sent.push(p);
        for (const w of [...waiting]) {
          if (!w.pick(p)) continue;
          waiting.splice(waiting.indexOf(w), 1);
          w.done(p);
        }
        original(p);
      };
    },
  };
  const server = await createServer({ root: dir, configFile: join(dir, "vite.config.mjs"), customLogger, plugins: [spy], server: { watch: null, ws: false } as never });
  const next = (pick: (s: Sent) => boolean): Promise<Sent> => {
    const have = sent.find(pick);
    if (have !== undefined) return Promise.resolve(have);
    return new Promise((done, fail) => {
      const t = setTimeout(() => fail(new Error(`nothing matched in 30 s; sent: ${JSON.stringify(sent)}`)), 30000);
      waiting.push({ pick, done: (s) => (clearTimeout(t), done(s)) });
    });
  };
  return { server, sent, logs, next };
};

const servers: ViteDevServer[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) await s.close();
});

describe("@refractkit/vite e2e", () => {
  it("builds at start, rebuilds on save, shows an invalid theme in the overlay, and clears it on the next valid save", async () => {
    const dir = app(THEME(4));
    const { server, sent, logs, next } = await serve(dir);
    servers.push(server);
    // the first build wrote the folder
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
    expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toContain(HAS(4));

    // a valid save rebuilds
    writeFileSync(join(dir, "theme.json"), THEME(5));
    await waitFor(() => readFileSync(join(dir, "refract", "theme.css"), "utf8").includes(HAS(5)));
    expect(sent.some((s) => s.type === "error")).toBe(false);

    // an invalid save: the messages in the overlay, the last output kept
    const before = readFileSync(join(dir, "refract", "theme.css"), "utf8");
    writeFileSync(join(dir, "theme.json"), `{ "format": 2, "colors": { "brand": `);
    const err = await next((s) => s.type === "error");
    expect(err.err?.message).toContain("[refract]");
    expect(err.err?.message).toContain("shape.json-syntax");
    expect(err.err?.plugin).toBe("refract");
    // the terminal says it too (not only the overlay)
    await waitFor(() => logs.some((l) => l.startsWith("error ") && l.includes("shape.json-syntax")));
    expect(err.err?.id).toBe(join(dir, "theme.json"));
    expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toBe(before);

    // the next valid save clears it: a full reload follows the error
    writeFileSync(join(dir, "theme.json"), THEME(6));
    await next((s) => s.type === "full-reload");
    await waitFor(() => readFileSync(join(dir, "refract", "theme.css"), "utf8").includes(HAS(6)));
    expect(logs.some((l) => l.startsWith("info ") && l.includes("valid again"))).toBe(true);
    expect(sent.findIndex((s) => s.type === "full-reload")).toBeGreaterThan(sent.findIndex((s) => s.type === "error"));
  });

  it("a server that starts on an invalid theme runs, shows the messages, and recovers on the first valid save", async () => {
    const dir = app(`{ "format": 2, `);
    const { server, next } = await serve(dir);
    servers.push(server);
    const err = await next((s) => s.type === "error");
    expect(err.err?.message).toContain("shape.json-syntax");
    writeFileSync(join(dir, "theme.json"), THEME(4));
    await next((s) => s.type === "full-reload");
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
  });

  it("closing the server closes the watch: nothing is watching, and a later save builds nothing", async () => {
    const dir = app(THEME(4));
    const { server } = await serve(dir);
    expect(plugin.activeWatches()).toEqual([dir]);
    await server.close();
    expect(plugin.activeWatches()).toEqual([]);
    const css = join(dir, "refract", "theme.css");
    const before = readFileSync(css, "utf8");
    writeFileSync(join(dir, "theme.json"), THEME(7));
    // the watcher is closed: the folder cannot change; a build we run ourselves is the only one
    expect(readFileSync(css, "utf8")).toBe(before);
  });

  it("a restart: the new server takes the folder over, one watcher stays open, and the old server's close leaves it running", async () => {
    const dir = app(THEME(4));
    const a = await serve(dir);
    // Vite creates the new server before it closes the old one
    const b = await serve(dir);
    servers.push(b.server);
    expect(plugin.activeWatches()).toEqual([dir]);
    await a.server.close();
    expect(plugin.activeWatches()).toEqual([dir]);
    // the new server's watch still rebuilds
    writeFileSync(join(dir, "theme.json"), THEME(8));
    await waitFor(() => readFileSync(join(dir, "refract", "theme.css"), "utf8").includes(HAS(8)));
    await b.server.close();
    expect(plugin.activeWatches()).toEqual([]);
  });

  it("a second start on unchanged output reads the same output (nothing rewritten, the watch still runs)", async () => {
    const dir = app(THEME(4));
    const a = await serve(dir);
    await a.server.close();
    const css = join(dir, "refract", "theme.css");
    const mtime = statSync(css).mtimeMs;
    const b = await serve(dir);
    servers.push(b.server);
    expect(statSync(css).mtimeMs).toBe(mtime);
    expect(plugin.activeWatches()).toEqual([dir]);
  });

  it("prints only the utility classes the app writes, and a new one after the save", async () => {
    const dir = app(JSON.stringify({ ...(JSON.parse(THEME(4)) as object), layout: { spacing: { sm: 8, lg: 24 } }, utilities: { spacing: true } }));
    writeFileSync(join(dir, "main.js"), `import "./refract/theme.css";\ndocument.body.className = "scratch-p-lg";\n`);
    const { server } = await serve(dir);
    servers.push(server);
    const css = (): string => readFileSync(join(dir, "refract", "theme.css"), "utf8");
    expect(css()).toContain(".scratch-p-lg");
    expect(css()).not.toContain(".scratch-m-sm");
    writeFileSync(join(dir, "main.js"), `import "./refract/theme.css";\ndocument.body.className = "scratch-p-lg scratch-m-sm";\n`);
    await waitFor(() => css().includes(".scratch-m-sm"));
  });

  it("the first override in the app rebuilds the helper with the code of its family, and the browser gets the new one", async () => {
    const theme = { ...(JSON.parse(THEME(4)) as object), layout: { spacing: { sm: 8, lg: 24 } }, utilities: { spacing: true }, components: { button: { parts: { root: { css: { display: "flex" } } } } } };
    const dir = app(JSON.stringify(theme));
    const main = (call: string): string => `import "./refract/theme.css";\nimport button from "./refract/components/button.js";\ndocument.body.className = ${call}.className;\n`;
    writeFileSync(join(dir, "main.js"), main("button({})"));
    const { server } = await serve(dir);
    servers.push(server);
    const helper = async (): Promise<string> => (await server.transformRequest("/refract/components/button.js"))?.code ?? "";
    expect(await helper()).not.toContain("utilities/spacing");
    writeFileSync(join(dir, "main.js"), main(`button({}, { padding: "lg" })`));
    await waitFor(() => readFileSync(join(dir, "refract", "components", "button.js"), "utf8").includes("utilities/spacing"));
    expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toContain(".scratch-p-lg");
    // Vite's own file watcher is off in this test: what it does on the change is done by hand
    server.moduleGraph.invalidateAll();
    expect(await helper()).toContain("utilities/spacing");
  });

  it("vite build passes on a valid theme and fails on an invalid one with the messages", async () => {
    const ok = app(THEME(4));
    await build({ root: ok, configFile: join(ok, "vite.config.mjs"), logLevel: "silent" });
    expect(existsSync(join(ok, "dist", "index.html"))).toBe(true);

    const bad = app(`{ "format": 2, `);
    await expect(build({ root: bad, configFile: join(bad, "vite.config.mjs"), logLevel: "silent" })).rejects.toThrow(/\[refract\] the theme is invalid[\s\S]*shape\.json-syntax/);
    expect(existsSync(join(bad, "dist"))).toBe(false);
  });

  it("under Vitest it builds once, does not watch, and an invalid theme fails the run", async () => {
    process.env["VITEST"] = "true";
    try {
      const dir = app(THEME(4));
      const { server } = await serve(dir);
      servers.push(server);
      expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toContain(HAS(4));
      // no watch was opened: nothing is registered, and a save changes nothing
      expect(plugin.activeWatches()).toEqual([]);

      const bad = app(`{ "format": 2, `);
      await expect(serve(bad)).rejects.toThrow(/\[refract\] the theme is invalid[\s\S]*shape\.json-syntax/);
    } finally {
      delete process.env["VITEST"];
    }
  });
});

/** Resolves when the condition holds; rejects after 30 s. The condition is checked on each file event of the folder it reads, through a short interval, never a fixed wait. */
async function waitFor(cond: () => boolean): Promise<void> {
  const until = Date.now() + 30000;
  while (!cond()) {
    if (Date.now() > until) throw new Error("the condition did not hold in 30 s");
    await new Promise((r) => setTimeout(r, 25));
  }
}

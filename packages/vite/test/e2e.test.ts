// The e2e: a scratch Vite app in a temp folder, the built packages linked into its node_modules. The dev server is created in-process and never listens (no port is opened); what the plugin
// sends to the browser is read from `server.ws.send`. Every server is closed by the test, which also stops the plugin's watch child.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, build } from "vite";
import type { ViteDevServer } from "vite";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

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
/** A started dev server (not listening) and what it sent to the browser. */
const serve = async (dir: string): Promise<{ server: ViteDevServer; sent: Sent[]; next: (pick: (s: Sent) => boolean) => Promise<Sent> }> => {
  const server = await createServer({ root: dir, configFile: join(dir, "vite.config.mjs"), logLevel: "silent", server: { watch: null, ws: false } as never });
  const sent: Sent[] = [];
  const waiting: { pick: (s: Sent) => boolean; done: (s: Sent) => void }[] = [];
  const original = server.ws.send.bind(server.ws) as (p: unknown) => void;
  (server.ws as { send: (p: Sent) => void }).send = (p: Sent) => {
    sent.push(p);
    for (const w of [...waiting]) {
      if (!w.pick(p)) continue;
      waiting.splice(waiting.indexOf(w), 1);
      w.done(p);
    }
    original(p);
  };
  const next = (pick: (s: Sent) => boolean): Promise<Sent> => {
    const have = sent.find(pick);
    if (have !== undefined) return Promise.resolve(have);
    return new Promise((done, fail) => {
      const t = setTimeout(() => fail(new Error(`nothing matched in 30 s; sent: ${JSON.stringify(sent)}`)), 30000);
      waiting.push({ pick, done: (s) => (clearTimeout(t), done(s)) });
    });
  };
  return { server, sent, next };
};

const servers: ViteDevServer[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) await s.close();
});

describe("@refractkit/vite e2e", () => {
  it("builds at start, rebuilds on save, shows an invalid theme in the overlay, and clears it on the next valid save", async () => {
    const dir = app(THEME(4));
    const { server, sent, next } = await serve(dir);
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
    expect(err.err?.id).toBe(join(dir, "theme.json"));
    expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toBe(before);

    // the next valid save clears it: a full reload follows the error
    writeFileSync(join(dir, "theme.json"), THEME(6));
    await next((s) => s.type === "full-reload");
    await waitFor(() => readFileSync(join(dir, "refract", "theme.css"), "utf8").includes(HAS(6)));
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

  it("closing the server stops the watch child (a later save builds nothing)", async () => {
    const dir = app(THEME(4));
    const { server } = await serve(dir);
    await server.close();
    const css = join(dir, "refract", "theme.css");
    const before = readFileSync(css, "utf8");
    writeFileSync(join(dir, "theme.json"), THEME(7));
    // a build would write within the debounce; the watcher is gone, so a build we run ourselves is the only one
    await new Promise((r) => setTimeout(r, 400));
    expect(readFileSync(css, "utf8")).toBe(before);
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
      writeFileSync(join(dir, "theme.json"), THEME(5));
      await new Promise((r) => setTimeout(r, 400));
      expect(readFileSync(join(dir, "refract", "theme.css"), "utf8")).toContain(HAS(4));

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

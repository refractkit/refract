// The e2e: a scratch Next 16 app in a folder under `.e2e/` (inside this package, so `next`, `react` and the built core resolve from this package's node_modules, with no symlink Turbopack would refuse), the built
// plugin imported by its file. Next runs as a child process on a free port the test picks (never a fixed one); it is its own process group, killed and awaited in `finally`, so none is left behind.
import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const PKG = fileURLToPath(new URL("..", import.meta.url));
const NEXT_BIN = join(PKG, "node_modules", "next", "dist", "bin", "next");
const ROOT = join(PKG, ".e2e");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

// the theme differs by its spacing (colours print as oklch, so a hex is not in the CSS)
const THEME = (spacing: number): string => JSON.stringify({ format: 2, colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" }, typography: { fontFamily: "system-ui", fontSize: 16 }, layout: { spacing } });
const HAS = (spacing: number): string => `--scratch-spacing: ${spacing}px`;
const INVALID = `{ "format": 2, "colors": { "brand": `;

const app = (theme: string): string => {
  mkdirSync(join(ROOT, "node_modules", "@refractkit"), { recursive: true });
  // the app imports the plugin by its name, as an installed package would (a `file:` import would be a webpack-cache warning)
  if (!existsSync(join(ROOT, "node_modules", "@refractkit", "next"))) symlinkSync(PKG, join(ROOT, "node_modules", "@refractkit", "next"), "dir");
  const dir = realpathSync(mkdtempSync(join(ROOT, "app-")));
  made.push(dir);
  mkdirSync(join(dir, "app"));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "scratch-app", private: true, type: "module" }));
  writeFileSync(join(dir, "theme.json"), theme);
  writeFileSync(join(dir, "app", "layout.js"), `import "../refract/theme.css";\nexport default function Layout({ children }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n`);
  writeFileSync(join(dir, "app", "page.js"), `export default function Page() {\n  return <p>scratch</p>;\n}\n`);
  writeFileSync(join(dir, "next.config.mjs"), `import { withRefract } from "@refractkit/next";\nexport default withRefract({ reactStrictMode: true });\n`);
  return dir;
};
const css = (dir: string): string => readFileSync(join(dir, "refract", "theme.css"), "utf8");

/** A port nothing listens on now, picked by the OS (never a fixed one: 4173 is somebody's own server). */
const freePort = (): Promise<number> =>
  new Promise((done, fail) => {
    const s = createServer();
    s.once("error", fail);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => done(port));
    });
  });

/** Resolves when the condition holds; rejects after `ms`. Checked on a short interval, never a fixed wait. */
async function waitFor(what: string, cond: () => boolean, ms = 60000): Promise<void> {
  const until = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > until) throw new Error(`${what}: did not hold in ${ms / 1000} s`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

interface Run {
  /** Everything the process printed so far. */
  output: () => string;
  exited: Promise<number | null>;
  child: ChildProcess;
}
/** Runs `next <args>` in `dir` as its own process group; `stop` kills the group and awaits it. */
function next(dir: string, args: string[], extraEnv: Record<string, string> = {}): Run {
  const env: Record<string, string | undefined> = { ...process.env, NEXT_TELEMETRY_DISABLED: "1", ...extraEnv };
  // the plugin acts as under Vitest while these are set; this is a real Next process
  for (const k of Object.keys(env)) if (k === "VITEST" || k.startsWith("VITEST_") || k === "TURBOPACK" || k.startsWith("REFRACT_NEXT_OWNER")) delete env[k];
  const child = spawn(process.execPath, [NEXT_BIN, ...args], { cwd: dir, env: env as NodeJS.ProcessEnv, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let text = "";
  child.stdout?.on("data", (d: Buffer) => void (text += d.toString()));
  child.stderr?.on("data", (d: Buffer) => void (text += d.toString()));
  const exited = new Promise<number | null>((done) => child.once("exit", (code) => done(code)));
  return { output: () => text, exited, child };
}
const stop = async (r: Run): Promise<void> => {
  if (r.child.exitCode === null && r.child.signalCode === null && r.child.pid !== undefined) {
    try {
      process.kill(-r.child.pid, "SIGTERM");
    } catch {
      // already gone
    }
  }
  const t = setTimeout(() => {
    try {
      if (r.child.pid !== undefined) process.kill(-r.child.pid, "SIGKILL");
    } catch {
      // already gone
    }
  }, 10000);
  await r.exited;
  clearTimeout(t);
};

/** What the webpack HMR socket said: Next's overlay is drawn from the `errors` of these. */
interface Hmr {
  messages: { type?: string; errors?: unknown[] }[];
  close: () => void;
}
function hmr(port: number): Hmr {
  const messages: Hmr["messages"] = [];
  const ws = new WebSocket(`ws://127.0.0.1:${port}/_next/hmr`);
  ws.addEventListener("message", (e) => {
    try {
      messages.push(JSON.parse(String(e.data)) as Hmr["messages"][number]);
    } catch {
      // not a JSON frame
    }
  });
  return { messages, close: () => ws.close() };
}
const errorsOf = (h: Hmr, from: number): string => JSON.stringify(h.messages.slice(from).flatMap((m) => m.errors ?? []));

for (const bundler of ["webpack", "turbopack"] as const) {
  describe(`@refractkit/next e2e: next dev (${bundler})`, () => {
    it("starts, rebuilds on save, shows an invalid theme, and clears it on the next valid save", async () => {
      const dir = app(THEME(4));
      const port = await freePort();
      const r = next(dir, ["dev", bundler === "webpack" ? "--webpack" : "--turbopack", "-p", String(port), "-H", "127.0.0.1"]);
      let socket: Hmr | undefined;
      try {
        await waitFor("ready", () => /Ready in/.test(r.output()) || r.child.exitCode !== null);
        expect(r.child.exitCode, r.output()).toBeNull();
        // Next prints "Ready" before it has loaded the config: the first build comes with the load
        await waitFor("first build", () => existsSync(join(dir, "refract", "theme.css")) || r.child.exitCode !== null);
        const res = await fetch(`http://127.0.0.1:${port}/`);
        expect(res.status, r.output()).toBe(200);
        expect(css(dir)).toContain(HAS(4));
        if (bundler === "webpack") socket = hmr(port);

        // a valid save rebuilds
        writeFileSync(join(dir, "theme.json"), THEME(5));
        await waitFor("rebuild", () => css(dir).includes(HAS(5)));

        // an invalid save: the messages shown, the last output kept
        const before = css(dir);
        const mark = socket?.messages.length ?? 0;
        writeFileSync(join(dir, "theme.json"), INVALID);
        if (socket !== undefined) {
          // the overlay: webpack's compilation error, sent over the HMR socket
          const h = socket;
          await waitFor("overlay error", () => errorsOf(h, mark).includes("shape.json-syntax"));
          expect(errorsOf(h, mark)).toContain("[refract] the theme is invalid");
          // webpack prints its own compilation error: the plugin does not print the same messages a second time
          expect(r.output().split("the theme is invalid; the last output is kept").length - 1).toBeLessThanOrEqual(1);
        } else {
          // Turbopack has no build hook: the terminal says it
          await waitFor("terminal error", () => r.output().includes("[refract] the theme is invalid; the last output is kept") && r.output().includes("shape.json-syntax"));
        }
        expect(css(dir)).toBe(before);
        expect(r.child.exitCode).toBeNull();

        // the next valid save clears it
        const mark2 = socket?.messages.length ?? 0;
        writeFileSync(join(dir, "theme.json"), THEME(6));
        await waitFor("recovery", () => css(dir).includes(HAS(6)));
        if (socket !== undefined) {
          const h = socket;
          await waitFor("overlay cleared", () => h.messages.slice(mark2).some((m) => (m.type === "built" || m.type === "sync") && (m.errors ?? []).length === 0));
        } else await waitFor("terminal recovery", () => r.output().includes("[refract] the theme is valid again: rebuilt"));
        const again = await fetch(`http://127.0.0.1:${port}/`);
        expect(again.status, r.output()).toBe(200);
      } finally {
        socket?.close();
        await stop(r);
      }
    });
  });
}

describe("@refractkit/next e2e: next build", () => {
  it("passes on a valid theme and fails on an invalid one with the messages", async () => {
    const ok = app(THEME(4));
    const good = next(ok, ["build", "--webpack"]);
    try {
      expect(await good.exited, good.output()).toBe(0);
    } finally {
      await stop(good);
    }
    expect(existsSync(join(ok, ".next", "BUILD_ID"))).toBe(true);

    const bad = app(INVALID);
    const failed = next(bad, ["build", "--webpack"]);
    try {
      expect(await failed.exited).not.toBe(0);
    } finally {
      await stop(failed);
    }
    expect(failed.output()).toMatch(/\[refract\] the theme is invalid[\s\S]*shape\.json-syntax/);
    expect(existsSync(join(bad, ".next", "BUILD_ID"))).toBe(false);
  });

  it("the Turbopack build too", async () => {
    const bad = app(INVALID);
    const failed = next(bad, ["build", "--turbopack"]);
    try {
      expect(await failed.exited).not.toBe(0);
    } finally {
      await stop(failed);
    }
    expect(failed.output()).toMatch(/\[refract\] the theme is invalid[\s\S]*shape\.json-syntax/);
    const ok = app(THEME(4));
    const good = next(ok, ["build", "--turbopack"]);
    try {
      expect(await good.exited, good.output()).toBe(0);
    } finally {
      await stop(good);
    }
  });
});

// The worker `fresh-loader.ts` starts for one rebuild: it imports the config, theme and include modules it is asked for and answers with their default export, so every module they import
// is loaded fresh in a thread that goes away after the run. No relative imports, so Node itself can run this file (type stripping), which is how its test runs it.
// A request is `{ id, file }`; the answer is `{ id, hasDefault, data }` or `{ id, error: { message, stack, code } }` (a thrown value is rebuilt in the other thread, where the failure is
// described), or `{ id, unclonable: true }` when the value cannot be sent (a function in it), plus `loaded`: the files under the project this worker has loaded since its last answer
// (never `node_modules`), each with a hash of what it held, so they become sources of the watch.
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { registerHooks } from "node:module";
import { sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parentPort, workerData } from "node:worker_threads";

const port = parentPort!;
const root = String((workerData as { root: string }).root);
const roots = [root, realpathSync(root)].map((r) => r + sep);
const self = fileURLToPath(import.meta.url);
const known = new Set<string>();
let fresh: { file: string; hash: string | null }[] = [];

registerHooks({
  load(url, context, nextLoad) {
    if (url.startsWith("file:")) {
      const file = fileURLToPath(url);
      if (file !== self && !known.has(file) && roots.some((r) => file.startsWith(r)) && !file.split(sep).includes("node_modules")) {
        known.add(file);
        let hash: string | null = null;
        try {
          hash = createHash("sha1").update(readFileSync(file)).digest("hex");
        } catch {
          // gone
        }
        fresh.push({ file, hash });
      }
    }
    // a project `.ts` file is ES module TypeScript whatever the package's `type` says (npm 11's `npm init -y` writes "commonjs"), and no syntax detection or its warning runs
    if (url.startsWith("file:") && url.split("?")[0]!.endsWith(".ts") && !url.includes("/node_modules/")) return nextLoad(url, { ...context, format: "module-typescript" });
    return nextLoad(url, context);
  },
});

port.on("message", async (m: { id: number; file: string }) => {
  const reply = async (body: object): Promise<void> => {
    const loaded = fresh;
    fresh = [];
    try {
      port.postMessage({ id: m.id, loaded, ...body });
    } catch {
      port.postMessage({ id: m.id, loaded, unclonable: true });
    }
  };
  try {
    const mod = (await import(pathToFileURL(m.file).href)) as { default?: unknown };
    await reply({ hasDefault: "default" in mod && mod.default !== undefined, data: mod.default });
  } catch (e) {
    const err = e as { message?: unknown; stack?: unknown; code?: unknown };
    await reply({ error: { message: String(err?.message ?? e), stack: typeof err?.stack === "string" ? err.stack : undefined, code: typeof err?.code === "string" ? err.code : undefined } });
  }
});

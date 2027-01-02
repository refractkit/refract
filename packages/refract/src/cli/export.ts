// `refract export dtcg` (ADR 0009 decision 1, Q260–Q267, Q1172; step 212): "export dtcg is a build of the adapter". The config is loaded once; every adapter instance whose adapter is the dtcg
// adapter (`dtcg` or `@refractkit/dtcg` as `use`, whatever its `name`) is built, as `refract build --only <those names>`: the files are the ones that build writes
// (`<out>/dtcg/`, or the instance's own folder). With none it is an error naming the line to add. `--only` and `--watch` are refused: this verb names the instances itself.
import type { Message, RefractConfig } from "../config.js";
import { configFileOf, loadConfig } from "./config.js";
import type { LoadedConfig } from "./config.js";
import { UNREADABLE } from "./project.js";

const DTCG_USE = new Set(["dtcg", "@refractkit/dtcg"]);

export const EXPORT_HELP = `usage: refract export dtcg [--json] [--strict] [--check]

Builds the adapter instances of refract.config.* that print DTCG (refract build --only <them>): theme.resolver.json and the token files, into <out>/dtcg/ (or the instance's own folder).
It needs a dtcg instance in the config: adapters: ["css", "dtcg"]. refract import <out>/dtcg/theme.resolver.json reads the files back into a raw theme.
`;

/** The names of the config's dtcg instances: each instance's `name`, else the short name `dtcg` when `use` is the short name, else `use` itself (the name an instance takes from the package it names, as core resolves it). */
export function dtcgInstances(adapters: unknown): string[] {
  if (!Array.isArray(adapters)) return [];
  const names: string[] = [];
  for (const a of adapters as unknown[]) {
    if (typeof a === "string") {
      if (DTCG_USE.has(a)) names.push(a);
    } else if (typeof a === "object" && a !== null) {
      const { use, name, for: form } = a as { use?: unknown; name?: unknown; for?: unknown };
      if (typeof use === "string" && DTCG_USE.has(use)) names.push(typeof name === "string" ? name : form === "figma" ? "figma" : use);
    }
  }
  return names;
}

/** Runs `export <target>`: a usage error for a target that is not `dtcg` (or a flag it refuses), the config's own messages when it does not load, an error for no instance, else `build --only` them with the config already loaded. */
export async function runExport(args: readonly string[], cwd: string, build: (args: string[], loaded: LoadedConfig, prune: true) => Promise<number>, fail: (code: number, messages: Message[]) => number): Promise<number> {
  const [target, ...rest] = args;
  const usage = (problem: string, fix: string): number => fail(2, [{ code: "cli.usage", level: "error", path: "", problem, fix }]);
  if (target === undefined || target.startsWith("-")) return usage("export needs what to export", "write refract export dtcg");
  if (target !== "dtcg") return usage(`unknown export target ${target}`, "the target is dtcg: refract export dtcg");
  const refused = rest.find((a) => a === "--only" || a.startsWith("--only=") || a === "--watch" || a === "--brotli");
  if (refused !== undefined) return usage(`export takes no ${refused.split("=")[0]}: it builds the dtcg instances of the config`, refused === "--brotli" ? "run refract build --brotli for the size of the CSS" : refused === "--watch" ? "run refract build --only dtcg --watch" : "run refract build --only <names> to build others");
  const loaded = await loadConfig(cwd);
  if (loaded.config === undefined) return fail(loaded.messages.some((m) => UNREADABLE.has(m.code)) ? 2 : 1, loaded.messages);
  const names = dtcgInstances((loaded.config as RefractConfig & { adapters?: unknown }).adapters);
  if (names.length === 0)
    return usage(
      "the config has no dtcg adapter instance, so there is nothing to export with",
      `add "dtcg" to adapters in ${configFileOf(cwd).file}: ${configFileOf(cwd).json ? '"adapters"' : "adapters"}: ["css", "dtcg"] (and install @refractkit/dtcg)`,
    );
  // `prune`: the files these instances wrote before and no longer write are removed, as a whole build does (never another instance's)
  return build(["--only", [...new Set(names)].join(","), ...rest], loaded, true);
}

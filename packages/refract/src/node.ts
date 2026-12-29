// `@refractkit/core/node` (step 195, Q1090): core's Node-only entry for a package that adds a command (ADR 0011 decision 8: "a command package reads a project through
// core's Node-only entry `./node`"). `loadProject({ cwd, config?, theme? })` loads the project as `refract check` does, with the same config, include, partial and in-memory
// build (`cli/project.ts`'s `loadThemes`, which `build` and `check` run too: not a second copy of it), in a model-only mode (no adapter loaded, no content scan, no output sized), and writes nothing. Per selected theme it returns `{ name, model?, messages }` and the project its `prefix`; the model is the one
// `./query` reads (`parts`, `checks`, …), a theme that does not load or build is listed with its messages and no model, and the messages that belong to no theme (the config's, the project's)
// are `messages` of the result. Node-only: it reads files and imports the theme and the config. Load it and `./query` in the same module format (both import or both require).
//
//   import { loadProject } from "@refractkit/core/node";
//   import { checks } from "@refractkit/core/query";
//   const { themes, messages } = await loadProject({ cwd: process.cwd() });
//   for (const t of themes) if (t.model) checks(t.model);
//
// `loadProject({ cwd, manifest: true })` (step 196, `refract explain`) adds `manifest` to each theme: the manifest the build makes in memory (variables and classes per token and part), parsed; the default stays model-only.
//
// `build({ cwd, only? })` and `watch({ cwd, only?, onResult })` (step 108b) are `refract build` and `refract build --watch` as functions, run in the caller's process: a bundler plugin builds without a child process to leave behind.
// `build` resolves with the report `refract build --json` prints (an invalid theme is `ok: false`, not an exception) plus `folders`, every folder the themes print to; `watch` calls `onResult` with a report after the first
// build and after every rebuild, and `close()` stops it.
//
//   import { build, watch } from "@refractkit/core/node";
//   const report = await build({ cwd: process.cwd() });
//   const w = watch({ cwd: process.cwd(), onResult: (r) => console.log(r.ok) });
//   await w.close();
//
// Decided here: it is its own rollup entry beside `./query` (so the models share one reader registry with it, which `./query` insists on), it has no size budget (core's size
// budget is the browser-reachable entries), and every export is @experimental until M2.1: a change ships in a 0.2.x patch with a changelog note.
import { loadProject as load } from "./cli/project.js";
import { resolvePackage as resolve } from "./cli/extends-loader.js";
import type { LoadedProject, LoadedTheme } from "./cli/project.js";
import type { RefractConfig } from "./config.js";
export { build, watch } from "./cli/programmatic.js";
export type { BuildOptions, Report, Watch, WatchOptions } from "./cli/programmatic.js";

/**
 * One selected theme: its name, its model (absent when the theme did not load or build), and the messages that name it.
 * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
 */
export type ProjectTheme = LoadedTheme;
/**
 * What `loadProject` returns: every selected theme, the project's variable prefix, and the messages that belong to no theme.
 * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
 */
export type Project = LoadedProject;
/**
 * Loads a project from `cwd` as `refract check` does and hands back each theme's model; writes nothing. `config` stands in for the refract.config.* file; `theme` limits the run to one theme, by its name (not an adapter instance's). `manifest: true` also returns each theme's in-memory manifest (the printed names per token and part, as `check --list` reads them; still nothing written, still no adapter loaded).
 * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
 */
export const loadProject = (options: { cwd: string; config?: RefractConfig; theme?: string; manifest?: boolean }): Promise<Project> => load(options);

/**
 * The entry file of an installed package (`@acme/base`, `acme-theme/theme.json`), looked up from `cwd` up to the project (or workspace) root, never beyond: `exports["."]` under import, node, default, require; else `module`, `main`. `undefined` when it is not installed. The lookup a `themes` entry and `extends` use.
 * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
 */
export const resolvePackage = (cwd: string, spec: string): string | undefined => resolve(cwd, spec);

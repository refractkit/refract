// The loader of `extends` (Q1169): core's `load` option, for `refract build` and `refract import`. A file target is read from the path core worked out (relative to the theme's own file):
// a `.json` file as JSON (`{ theme, format: "json" }`), any other as a module through the config-module loading (its default export, Node's type stripping for `.ts`). A package target
// (`@acme/ds/raw`) is looked up from the project folder like an installed package, its `exports` read with the `import` condition and its subpaths (`./raw`, `./raw/*`), else its `main`.
// A file a package resolves to stays inside the package folder.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { packageDir } from "./commands.js";
import { importConfigModule } from "./load-module.js";

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const CONDITIONS = ["import", "node", "default", "require"];

/** The file an `exports` target names under the conditions, or undefined. */
function pickTarget(t: unknown): string | undefined {
  if (typeof t === "string") return t;
  if (Array.isArray(t)) return t.map(pickTarget).find((x) => x !== undefined);
  if (!isObj(t)) return undefined;
  for (const c of CONDITIONS) if (c in t) return pickTarget(t[c]);
  return undefined;
}

/** The file of `spec` (`@acme/ds/raw`) in the installed package, looked up from `cwd`; undefined when the package or the subpath is not there. */
export function resolvePackage(cwd: string, spec: string): string | undefined {
  const parts = spec.split("/");
  const pkgName = spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]!;
  const sub = parts.slice(spec.startsWith("@") ? 2 : 1).join("/");
  const dir = packageDir(cwd, pkgName);
  if (dir === undefined) return undefined;
  let json: Json;
  try {
    json = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as Json;
  } catch {
    return undefined;
  }
  const key = sub === "" ? "." : `./${sub}`;
  let rel: string | undefined;
  const exp = json["exports"];
  if (exp !== undefined) {
    const map: Json = isObj(exp) && Object.keys(exp).some((k) => k.startsWith(".")) ? exp : { ".": exp };
    if (key in map) rel = pickTarget(map[key]);
    else
      for (const [k, v] of Object.entries(map)) {
        const star = k.indexOf("*");
        if (star < 0 || !key.startsWith(k.slice(0, star)) || !key.endsWith(k.slice(star + 1)) || key.length < k.length - 1) continue;
        const t = pickTarget(v);
        if (t !== undefined) rel = t.replace("*", key.slice(star, key.length - (k.length - star - 1)));
        break;
      }
  } else if (sub === "") rel = (typeof json["module"] === "string" ? json["module"] : typeof json["main"] === "string" ? json["main"] : "index.js");
  else for (const c of [sub, `${sub}.json`, `${sub}.js`]) if (existsSync(join(dir, c))) rel = `./${c}`;
  if (rel === undefined) return undefined;
  const file = resolve(dir, rel);
  return file.startsWith(resolve(dir) + sep) && existsSync(file) ? file : undefined;
}

/** The loader for the project in `cwd`: what core's `load` option takes. Throws (core reports `merge.extends-unresolved` with the text) for a target it cannot read. */
export function makeLoad(cwd: string): (target: { kind: string; path?: string; name?: string; spec?: string }) => Promise<unknown> {
  let n = 0;
  return async (target) => {
    const file = target.kind === "package" ? resolvePackage(cwd, target.name ?? "") : target.path === undefined ? undefined : resolve(cwd, target.path);
    if (file === undefined && target.kind === "package") {
      // the package is there and its `./raw` is not: it was built without raw.js
      const name = target.name ?? "";
      const parts = name.split("/");
      const pkg = name.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]!;
      if (name !== pkg && parts[parts.length - 1] === "raw" && packageDir(cwd, pkg) !== undefined) throw new Error(`${pkg} has no raw theme (no ./raw export): build it with package or link and without raw: false, or with raw: true`);
      throw new Error(`the package ${name} (or that subpath of it) is not installed in ${cwd}`);
    }
    if (file === undefined) throw new Error("no file");
    if (!existsSync(file)) throw new Error(`${target.spec ?? file} does not exist`);
    if (file.endsWith(".json")) return { theme: JSON.parse(readFileSync(file, "utf8")) as unknown, format: "json" };
    const r = await importConfigModule(file, ++n);
    if ("failure" in r) throw new Error(r.failure.problem);
    return r.data;
  };
}

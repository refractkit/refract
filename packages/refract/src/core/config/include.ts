// `include` (ADR 0006 decision 2, ADR 0013 decision 6): include files are partials that hold only `components` and domain `mixins`. The CLI reads them; this is the merge, a pure function
// that touches no disk, so a bundler or a test calls it too. The theme is never changed: a copy comes back, with the messages and where each merged name came from.
import { isObj } from "../is-obj.js";
import type { Message } from "../messages/index.js";

export interface IncludeFile {
  /** The file as it is shown in messages (a path relative to the config's folder). */
  file: string;
  /** The file is JSON (`"{path}"` aliases); a code file uses `ref()`. Each file is read in its own format, whatever the theme's. */
  json?: boolean;
  /** What the file holds: its default export, or its JSON. */
  raw: unknown;
}
export interface MergedIncludes {
  theme: unknown;
  messages: Message[];
  /** `components.<name>` or `<domain>.mixins.<path>` of every name an include file added, to that file. */
  origins: Record<string, string>;
}

/** A mixin has one of these keys; a node with none is a group of mixins (the grammar's own test). */
const MIXIN_KEYS = ["css", "apply", "use", "when", "vars", "pseudo", "states", "at", "$description", "$extensions"];
const isMixin = (v: unknown): boolean => !isObj(v) || MIXIN_KEYS.some((k) => k in v);
const FIX_SHAPE = "an include file holds components and mixins; put tokens in the theme";
/** A key that would set a prototype instead of an entry. */
const UNSAFE = ["__proto__", "constructor", "prototype"];
const ALIAS = /^\{([A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9][A-Za-z0-9_-]*)*)\}$/;
export { MIXIN_KEYS };

/**
 * Binds the merge to the subsystems' keys (core never names a domain: the package root hands them over, as it does for `build`). Merges the include files into the theme in the order given: an include file adds components and mixins; a name already there is an error naming both files, and the later one is skipped. */
export const createMergeIncludes = (DOMAINS: readonly string[]) => (theme: unknown, includes: readonly IncludeFile[], options: { file?: string; json?: boolean } = {}): MergedIncludes => {
  const themeFile = options.file ?? "the theme";
  const messages: Message[] = [];
  const origins: Record<string, string> = {};
  if (!isObj(theme) || includes.length === 0) return { theme, messages, origins };
  const out: Record<string, unknown> = { ...theme };
  const owner = new Map<string, string>(); // a name or mixin path in `out`, to the file that wrote it
  const copied = new Set<string>(); // objects of `out` that are ours (copied), so the theme's own are never written into

  const own = (parent: Record<string, unknown>, key: string): Record<string, unknown> => {
    const cur = parent[key];
    const c = isObj(cur) ? { ...cur } : {};
    parent[key] = c;
    return c;
  };
  const ownComponents = (): void => {
    if (copied.has("components")) return;
    copied.add("components");
    own(out, "components");
  };
  const ownerOf = (path: string): string => {
    const hit = owner.get(path) ?? [...owner].find(([k]) => k.startsWith(`${path}.`))?.[1];
    return hit ?? themeFile;
  };
  const seed = (node: unknown, path: string): void => {
    if (!isObj(node) || isMixin(node)) return void owner.set(path, themeFile);
    for (const [k, v] of Object.entries(node)) seed(v, `${path}.${k}`);
  };
  const duplicate = (file: string, path: string, what: string): void => {
    const first = ownerOf(path);
    messages.push({ code: "config.include-duplicate", level: "error", path, problem: `${what} ${path} is written in ${first} and in ${file}`, fix: `keep it in one file: remove it from ${file} or from ${first}`, file, sources: [{ path, theme: first }] });
  };

  // the theme's own names
  if (isObj(theme["components"])) for (const [k, v] of Object.entries(theme["components"])) if (k !== "mixins") owner.set(`components.${k}`, themeFile); else seed(v, "components.mixins");
  for (const d of DOMAINS) if (isObj(theme[d]) && theme[d]["mixins"] !== undefined) seed(theme[d]["mixins"], `${d}.mixins`);

  const unsafe = (file: string, path: string, key: string): void =>
    void messages.push({ code: "config.include-shape", level: "error", path, problem: `the key ${key} (${path}) in the include file ${file} is not a name`, fix: `rename it: ${UNSAFE.join(", ")} are never used as names`, file });
  const mixins = (file: string, target: Record<string, unknown>, from: Record<string, unknown>, path: string): void => {
    for (const [k, v] of Object.entries(from)) {
      const p = `${path}.${k}`;
      if (UNSAFE.includes(k)) {
        unsafe(file, p, k);
        continue;
      }
      const there = target[k];
      if (there === undefined) {
        target[k] = v;
        const mark = (n: unknown, q: string): void => {
          if (!isObj(n) || isMixin(n)) {
            owner.set(q, file);
            origins[q] = file;
          } else for (const [a, b] of Object.entries(n)) mark(b, `${q}.${a}`);
        };
        mark(v, p);
      } else if (isObj(v) && !isMixin(v) && isObj(there) && !isMixin(there)) {
        const c = { ...there };
        target[k] = c;
        mixins(file, c, v, p);
      } else duplicate(file, p, "the mixin");
    }
  };

  // each file is read in its own format: a JSON file's `"{path}"` becomes `{ ref }` in a code theme; a code file's alias-looking string is its own error in a JSON theme
  const unify = (file: string, json: boolean, value: unknown, path: string): unknown => {
    if (json === (options.json === true)) return value;
    const walk = (v: unknown, p: string): unknown => {
      if (typeof v === "string") {
        const ref = ALIAS.exec(v)?.[1];
        if (ref === undefined) return v;
        if (!json) messages.push({ code: "ref.alias-in-ts", level: "error", path: p, problem: `${JSON.stringify(v)} is JSON's alias form`, fix: `write ref(${JSON.stringify(ref)})`, file });
        return { ref };
      }
      if (Array.isArray(v)) return v.map((x, i) => walk(x, `${p}[${i}]`));
      if (!isObj(v) || "literal" in v) return v;
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, `${p}.${k}`)]));
    };
    return walk(value, path);
  };
  for (const { file, raw, json = false } of includes) {
    if (!isObj(raw)) {
      messages.push({ code: "config.include-shape", level: "error", path: "", problem: `the include file ${file} is not an object`, fix: "export default an object with components and mixins", file });
      continue;
    }
    const bad = (path: string, what: string, fix = FIX_SHAPE): void => void messages.push({ code: "config.include-shape", level: "error", path, problem: `${what} in the include file ${file}`, fix, file });
    for (const [key, value0] of Object.entries(raw)) {
      if (key === "$schema") continue;
      if (UNSAFE.includes(key)) {
        unsafe(file, key, key);
        continue;
      }
      const value = key === "components" ? unify(file, json, value0, "components") : value0;
      if (key === "format") {
        if (value !== 2) bad("format", `format ${typeof value === "string" ? JSON.stringify(value) : String(value)} is not this grammar`, "write format: 2");
      } else if (key === "components") {
        if (!isObj(value)) {
          bad("components", "components is not an object");
          continue;
        }
        for (const [name, c] of Object.entries(value)) {
          if (UNSAFE.includes(name)) unsafe(file, `components.${name}`, name);
          else if (name === "mixins") {
            if (!isObj(c)) bad("components.mixins", "components.mixins is not an object");
            else {
              ownComponents();
              const comps = out["components"] as Record<string, unknown>;
              const group = own(comps, "mixins");
              mixins(file, group, c, "components.mixins");
            }
          } else if (owner.has(`components.${name}`)) duplicate(file, `components.${name}`, "the component");
          else {
            ownComponents();
            (out["components"] as Record<string, unknown>)[name] = c;
            owner.set(`components.${name}`, file);
            origins[`components.${name}`] = file;
          }
        }
      } else if (DOMAINS.includes(key) && isObj(value)) {
        for (const [k, v] of Object.entries(value)) {
          if (k !== "mixins") bad(`${key}.${k}`, `the key ${key}.${k}, a token`);
          else if (!isObj(v)) bad(`${key}.mixins`, `${key}.mixins is not an object`);
          else {
            const dom = own(out, key);
            mixins(file, own(dom, "mixins"), unify(file, json, v, `${key}.mixins`) as Record<string, unknown>, `${key}.mixins`);
          }
        }
      } else bad(key, `the key ${key}`, `an include file can't set ${key}: put it in the theme`);
    }
  }
  return { theme: out, messages, origins };
};

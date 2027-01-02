// A scoped child that extended an imported object is written as a child of the theme, or of the island it sat inside. The object may have been neither (a theme between them), and the profile
// does not hold it. So the written child is built over its written parent and exported again, and its token file is compared with the one that was imported, with the tolerances of edit detection.
import type { Message } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { dtcg } from "@refractkit/dtcg";
import { aliasOf, changeText, edited } from "./tolerance.js";
import { type Json, filesOf, isObj, walk, withRefs } from "./util.js";

/** A scoped child that takes its parent from `written`. */
export interface Imported {
  name: string;
  /** The island it sits inside, whose written theme is its parent; absent for the theme itself. */
  outer: string | undefined;
}
type Themes = Readonly<Record<string, { route: string; theme: Json }>>;
interface Token {
  type: unknown;
  value: unknown;
}
type Tokens = Map<string, Token>;
type BuildFn = (raw: unknown, config: unknown, options: unknown) => Promise<{ outputs?: Record<string, Record<string, unknown>>; messages: Message[] }>;

/** The tokens of the files a resolver lists for `sources`, by path. */
const tokensOf = (resolver: Json, files: Readonly<Record<string, unknown>>, sources: unknown): Tokens => {
  const out: Tokens = new Map();
  for (const name of filesOf(resolver, sources)) {
    let doc: unknown = files[name];
    if (typeof doc === "string") {
      try {
        doc = JSON.parse(doc);
      } catch {
        continue; // the import says so itself
      }
    }
    if (isObj(doc)) walk(doc, { group: () => {}, token: (path, t) => void out.set(path, { type: t["$type"], value: t["$value"] }) });
  }
  return out;
};
/** The base set's tokens and a child's own: an island has a set of its own, a brand-mode child a context of the generated `brand` mode. */
const sidesOf = (resolver: Json, files: Readonly<Record<string, unknown>>, name: string): { base: Tokens; own: Tokens } => {
  const at = (o: unknown, k: string): Json => (isObj(o) && isObj(o[k]) ? (o[k] as Json) : {});
  const island = at(resolver["sets"], `island.${name}`)["sources"];
  return {
    base: tokensOf(resolver, files, [{ $ref: "#/sets/base" }]),
    own: tokensOf(resolver, files, island ?? at(at(resolver["modifiers"], "brand"), "contexts")[name]),
  };
};
/** A value with its aliases followed, as the child's files and then the base files give them. */
const followed = (v: unknown, side: { base: Tokens; own: Tokens }, depth = 0): unknown => {
  const a = aliasOf(v);
  if (a !== undefined) {
    const target = side.own.get(a) ?? side.base.get(a);
    return target === undefined || depth > 20 ? v : followed(target.value, side, depth + 1);
  }
  if (Array.isArray(v)) return v.map((x) => followed(x, side, depth));
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, followed(x, side, depth)]));
  return v;
};
const escaped = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whether a message already names the token. */
const named = (messages: readonly Message[], path: string): boolean => {
  const word = new RegExp(`(^|[^\\w.-])${escaped(path)}(?![\\w-]|\\.\\w)`);
  return messages.some((m) => m.path === path || word.test(m.problem));
};
const SHOWN = 5;

export interface Compared {
  resolver: Json;
  files: Readonly<Record<string, unknown>>;
  /** The theme as written: the parent of a child that sits in no island. */
  raw: Json;
  themes: Themes;
  /** As core's `load` and `file` options: how an `extends` path of the written theme is read. */
  via: { load?: unknown; file?: string };
  written: (child?: string) => string;
}

/** One `import.extends-imported` warning for each child whose token file holds values the written child does not build. */
export async function lostToParent(children: readonly Imported[], ctx: Compared, messages: readonly Message[]): Promise<Message[]> {
  const out: Message[] = [];
  for (const child of children) {
    // the written themes, each `extends` replaced by the parent's raw object: the theme, the islands around the child, the child
    const chain: Imported[] = [child];
    for (let o = child.outer; o !== undefined && ctx.themes[o] !== undefined && !chain.some((c) => c.name === o); o = chain[0]!.outer) chain.unshift(children.find((c) => c.name === o) ?? { name: o, outer: undefined });
    const parent = withRefs(ctx.raw) as Json;
    const raws = new Map<string, Json>();
    for (const c of chain) {
      const { extends: _e, ...own } = ctx.themes[c.name]!.theme;
      raws.set(c.name, { ...(withRefs(own) as Json), extends: (c.outer === undefined ? undefined : raws.get(c.outer)) ?? parent });
    }
    const themes = [{ name: "main", theme: parent }, ...chain.map((c) => ({ name: c.name, route: ctx.themes[c.name]!.route, theme: `${c.name}.json` }))];
    const scoped = Object.fromEntries(chain.map((c) => [c.name, { raw: raws.get(c.name), ...(ctx.via.file !== undefined && { file: ctx.via.file }) }]));
    let built: Awaited<ReturnType<BuildFn>> | undefined;
    try {
      built = await (build as unknown as BuildFn)(parent, { prefix: "df", adapters: [{ use: "dtcg", profile: true }], themes }, { adapters: { dtcg }, theme: "main", scoped, ...ctx.via });
    } catch {
      built = undefined;
    }
    const files = Object.fromEntries(Object.entries(built?.outputs?.["dtcg"] ?? {}).map(([k, v]) => [k.slice(k.lastIndexOf("/") + 1), v]));
    const resolver = files["theme.resolver.json"];
    const path = `themes.${child.name}.extends`;
    const where = ctx.written(child.name);
    if (built === undefined || built.messages.some((m) => m.level === "error") || resolver === undefined) {
      out.push({ code: "import.extends-imported", level: "warning", path, problem: `the \`${child.name}\` theme extended an object, and the theme written for it could not be built here, so its values were not compared with its token file`, fix: `build \`${where}\` and compare its values with the token file` });
      continue;
    }
    const was = sidesOf(ctx.resolver, ctx.files, child.name);
    const now = sidesOf(JSON.parse(String(resolver)) as Json, files, child.name);
    const lost: string[] = [];
    for (const [token, t] of was.own) {
      const got = now.own.get(token) ?? now.base.get(token);
      if (got !== undefined && !edited(String(t.type), followed(got.value, now), followed(t.value, was))) continue;
      if (!named(messages, token)) lost.push(`${token} (${changeText(undefined, t.value).new})`);
    }
    if (lost.length === 0) continue;
    const list = `${lost.slice(0, SHOWN).join(", ")}${lost.length > SHOWN ? `, and ${lost.length - SHOWN} more` : ""}`;
    out.push({ code: "import.extends-imported", level: "warning", path, problem: `the \`${child.name}\` theme extended an object that is neither the theme nor an island it sits in (or its token file was edited): the written theme does not build ${lost.length === 1 ? "this value" : "these values"} of the file: ${list}`, fix: `write ${lost.length === 1 ? "it" : "them"} in the child's file (\`${where}\`), or point its \`extends\` at the parent's file` });
  }
  return out;
}

// The config's grammar (ADR 0006 decision 2's key table, ADR 0010 decisions 1, 10, 11 and 12, ADR 0001 §9, ADR 0003 decision 7, ADR 0007 decision 2): `refract.config.ts|js|json` on the
// same builder as the raw theme, so the TS type, the JSON Schema and the check come from the one definition. Keys are closed; an unknown key is an error with the nearest key named.
// This step (M1.T2.S7) accepts every key with its shape and checks the rules across keys that the shape cannot say. What a key does (the defaults, `content`, `include`, `out`/`alias`
// folders, `link`, `strictTokens`) is M1.T2.S12's and the build's (M1.T2.S8).
import { AREAS, CODES } from "../messages/codes.js";
import { arr, bool, choice, def, lit, nearest, num, obj, oneOf, opt, rec, req, str, unknown } from "../schema/builder.js";
import type { IssueText, RefineIssue, RefineRule, StrNode } from "../schema/builder.js";
import { ADAPTER_OPTIONS, ADAPTER_SHORT, instanceName, isBuiltIn, isReservedName, optionsOf } from "./adapters.js";
import { LEGACY_CONFIG_DENY, legacyAdapterText, legacyTargetText } from "./legacy.js";
import { hasOwn, isObj } from "../is-obj.js";
import type { DeclaredCodes } from "../messages/declared.js";

/** A prefix is empty (unprefixed names) or starts a CSS identifier. */
const PREFIX = str({ pattern: /^(?:[A-Za-z_][A-Za-z0-9_-]*)?$/, what: "a prefix", patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a prefix`, fix: 'use letters, digits, hyphens and underscores, starting with a letter, or "" for unprefixed names' }) });
const nonEmpty = (what: string, fix: string): StrNode => str({ pattern: /\S/, what, patternMsg: () => ({ problem: `${what} is empty`, fix }) });
const list = (xs: readonly string[]): string => xs.join(", ");

// ---- messages (Q499): `{ <code>: "off" | "note" | "warning" | "error" }`

/** `<area>.<name>`, each lowercase letters, digits and hyphens: an area can be an adapter's name (`styled-components`). `defineAdapter` holds the same form (its entry does not carry this one; a test keeps them equal). */
export const CODE_KEY = /^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/;
/** The areas of the codes that packages print, not core, with the package that declares them: their codes are valid once an installed package declares them. */
export const PACKAGE_AREAS: Readonly<Record<string, string>> = { css: "@refractkit/css", dtcg: "@refractkit/dtcg", migrate: "@refractkit/migrate", import: "an importer package (@refractkit/dtcg-import)" };
const LEVEL_RANK = { off: 0, note: 1, warning: 2, error: 3 } as const;
const MESSAGE_LEVELS = ["off", "note", "warning", "error"] as const;

/**
 * The faults of a `messages` map, in two passes. `declared === false` (the config's own check, before the adapters load): core's codes, a code in a core area that the registry lacks warning
 * with the nearest. Else (after they load, `declared` being the codes the adapters and importers declare): the codes core does not own, outside its areas or in a package's (`import.*` is both),
 * a declared code set like a core code, an undeclared one warning with the nearest of its area (core's `import.*` included) or in a declaring package's area, a package area no installed package declares in `config.message-package`
 * naming the package, any other area not a message area. In both, a code registered or declared as an error can't be lowered.
 */
export function messageIssues(v: Readonly<Record<string, unknown>>, declared: DeclaredCodes | false): RefineIssue[] {
  const out: RefineIssue[] = [];
  const codes: Readonly<Record<string, { level: string; package?: string }>> = { ...CODES, ...declared, ...CODES }; // core's first (the nearest of two equally near is core's) and last (a package never takes a core code)
  for (const [k, level] of Object.entries(v)) {
    const area = k.split(".")[0]!;
    if ((hasOwn(CODES, k) || ((AREAS as readonly string[]).includes(area) && !hasOwn(PACKAGE_AREAS, area))) === (declared !== false)) continue; // each pass its own codes
    const near = nearest(k, Object.keys(codes).filter((c) => declared === false || c.startsWith(`${area}.`)));
    // whose code it was meant to be: the nearest's, core's or a package's; with none near, the package that declares codes in the area
    const by = codes[near ?? Object.keys(codes).find((c) => c.startsWith(`${area}.`) && codes[c]!.package) ?? ""]?.package;
    const text: IssueText | undefined = hasOwn(codes, k)
      ? codes[k]!.level === "error" && typeof level === "string" && LEVEL_RANK[level as keyof typeof LEVEL_RANK] < 3
        ? { problem: `${k} is an error and can't be lowered to "${level}"`, fix: 'remove it, or write "error"', code: "config.message-level" }
        : undefined
      : declared === false || near || by
        ? { problem: `${k} is not a message code of ${by ?? "this version"}`, fix: near ? `did you mean "${near}"?` : "check the spelling against the codes the build prints", code: "config.message-unknown" }
        : hasOwn(PACKAGE_AREAS, area)
          ? { problem: `${k} is a code of ${PACKAGE_AREAS[area]}, which is not in use here or declares no codes yet`, fix: "remove it, or install the package and list it in `adapters`; until it declares the code, the message prints at its own level", code: "config.message-package" }
          : { problem: `"${k}" starts with "${area}", which is not a message area`, fix: `write a code of an area: ${list([...new Set([...AREAS, ...Object.keys(codes).map((c) => c.split(".")[0]!)])])}`, code: "config.message-code" };
    if (text !== undefined) out.push({ path: [k], text });
  }
  return out;
}
const MessageLevels = def("MessageLevels", () =>
  rec(
    str({ pattern: CODE_KEY, what: "a message code", patternMsg: (k) => ({ problem: `${JSON.stringify(k)} is not a message code`, fix: "write <area>.<name>, such as shape.near-key" }) }),
    oneOf(MESSAGE_LEVELS),
    { what: "a map of message codes to levels", refine: (v) => messageIssues(v, false) },
  ),
);

// ---- adapters (ADR 0010 decisions 10 and 11)

const outFolder = str({
  pattern: /^(?![/\\])(?![A-Za-z]:)(?!(?:.*[/\\])?\.\.(?:[/\\]|$)).+$/,
  what: "a folder",
  patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a folder under the theme's own`, fix: 'write a relative folder that stays inside it ("./public")' }),
});

/** `@refractkit/dtcg` is the built-in `dtcg`: the package name of a built-in is another spelling of it. */
const builtInName = (use: string): string => (typeof use === "string" && use.startsWith("@refractkit/") && optionsOf(use.slice("@refractkit/".length)) !== undefined ? use.slice("@refractkit/".length) : use);

/** The options a built-in adapter takes are checked here; another adapter's own are accepted, and the config's rules note it. */
const instanceRules = (v: Record<string, unknown>): RefineIssue[] => {
  const use = builtInName(v["use"] as string);
  const allowed = optionsOf(use);
  const out: RefineIssue[] = [];
  if (typeof v["name"] === "string" && isReservedName(v["name"], use))
    out.push({ path: ["name"], kind: "reserved", text: { problem: `${JSON.stringify(v["name"])} is reserved: it is a subpath of the output already`, fix: "give the adapter instance another name" } });
  // 0.1's target options are errors on any instance, a package's too: the replacement is named.
  // On a package adapter only the two keys that were the target's own are 0.1's: any other key is the package's.
  const targets = Object.keys(v).flatMap((k) => (v[k] !== undefined && (allowed || k === "adapter" || k === "outDir") ? [[k, legacyTargetText(k)] as const] : []));
  for (const [k, text] of targets) if (text) out.push({ path: [k], text });
  if (!allowed) return out;
  // the Figma form is a set of its own: it has no profile and holds every token
  if (use === "dtcg" && v["for"] === "figma")
    for (const k of ["profile", "partial"])
      if (v[k] === true) out.push({ path: [k], text: { problem: `for: "figma" takes no ${k}`, fix: `remove ${k}, or set it on a second dtcg instance`, code: "config.adapter-option" } });
  for (const k of Object.keys(v)) {
    if (v[k] === undefined || allowed.includes(k) || legacyTargetText(k)) continue;
    if (k === "prefix") {
      out.push({ path: [k], text: { problem: `${use} takes no option "prefix"`, fix: "set the top-level prefix: it names classes, attributes and variables for every instance", code: "config.adapter-option" } });
      continue;
    }
    const legacy = legacyAdapterText(k, v[k]);
    if (legacy) {
      out.push({ path: [k], text: legacy });
      continue;
    }
    out.push({
      path: [k],
      text:
        k === "strategy"
          ? { problem: "strategy is a theme-level setting, never an adapter instance option", fix: "move it to the top level of the config", code: "config.adapter-option" }
          : { problem: `${use} takes no option "${k}"`, fix: `its options are ${list(allowed.filter((a) => a !== "use"))}`, code: "config.adapter-option" },
    });
  }
  return out;
};

const BUILT_INS = Object.keys(ADAPTER_OPTIONS);
const PACKAGE_SHAPED = /^(?:@[^\s/]+\/[^\s/]+|[^\s/@.][^\s/]*-[^\s/]*|\.{0,2}\/\S*)$/;
const USE_PATTERN = new RegExp(`^(?:${[...BUILT_INS.map((b) => b), PACKAGE_SHAPED.source.slice(1, -1)].join("|")})$`);
/** An adapter is a built-in, or a package: `@scope/name`, a name with a dash, or a path. Anything else is a typo, with the nearest built-in (or the built-in a short name stands for). */
const useText = (v: string): IssueText => {
  const near = BUILT_INS.find((b) => ADAPTER_SHORT[b] === v) ?? nearest(v, BUILT_INS);
  return { problem: `${JSON.stringify(v)} is not an adapter`, fix: near ? `did you mean "${near}"?` : `the built-in adapters are ${list(BUILT_INS)}; a package is written @scope/name, or a name with a dash` };
};
const useName = (): StrNode =>
  str({ pattern: USE_PATTERN, what: "an adapter name", tsType: `${BUILT_INS.map((b) => JSON.stringify(b)).join(" | ")} | (string & {})`, patternMsg: useText });

/** The keys of an instance core owns for every adapter (the rest of a package adapter's keys are its own schema's: the built-in option shapes below are not applied to them). */
const CORE_INSTANCE_KEYS: readonly string[] = ["use", "name", "theme", "out", "skip", "minify", "banner", "tokens"];

const AdapterInstance = def("AdapterInstance", () =>
  obj(
    {
      use: req(useName(), 'write the adapter, such as "css"'),
      name: opt(
        str({
          pattern: /^[a-z][a-z0-9-]*$/,
          what: "an adapter instance name",
          patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a subpath name`, fix: "use lowercase letters, digits and hyphens: it is the subpath ./<name>/*" }),
        }),
      ),
      theme: opt(nonEmpty("the name of a themes entry", "name the themes entry this instance builds from")),
      out: opt(outFolder),
      files: opt(oneOf(["components"], { msg: () => ({ problem: 'files takes "components"', fix: 'write files: "components" for a file per component, or remove it' }) })),
      values: opt(
        choice(
          [
            [{ type: "string" }, oneOf(["baked"], { msg: () => ({ problem: 'values takes "baked" or { baked: { <mode>: "<value>" } }', fix: 'write values: "baked"' }) })],
            [{ type: "object" }, obj({ baked: req(rec(str(), str(), { what: "a mode combination" })) }, { what: "a baked combination" })],
          ],
          { expect: 'values: "baked" or { baked: { <mode>: "<value>" } }' },
        ),
      ),
      skip: opt(arr(str())),
      sourceMap: opt(bool()),
      minify: opt(bool()),
      tokens: opt(
        choice(
          [
            [{ type: "string" }, oneOf(["used", "all"], { msg: () => ({ problem: 'tokens takes "used", "all" or { keep: [...] }', fix: 'write tokens: "used" to print only the tokens something reads, tokens: "all", or tokens: { keep: ["colors.brand.**"] }' }) })],
            [{ type: "object" }, obj({ keep: req(arr(nonEmpty("a token path or glob", 'write a dotted path ("colors.accent") or a glob ("colors.brand.*", "layout.**")'))) }, { what: "a tokens object" })],
          ],
          { expect: 'tokens: "used", "all" or { keep: ["<path or glob>"] }' },
        ),
      ),
      banner: opt(str({ what: "the banner text", typeHint: (v) => (v === true || isObj(v) ? "write the banner text as a string" : undefined) })),
      forcedColors: opt(bool()),
      readable: opt(bool()),
      shadow: opt(oneOf(["inherit", "isolated"])),
      js: opt(bool()),
      prefix: opt(PREFIX),
      derivations: opt(bool()),
      for: opt(oneOf(["figma"], { msg: () => ({ problem: 'for takes "figma"', fix: 'write for: "figma", or remove it' }) })),
      partial: opt(bool()),
      profile: opt(bool()),
      meta: opt(bool()),
      modes: opt(bool()),
    },
    { rest: { key: str(), value: unknown() }, what: "an adapter instance", missingAt: { problem: "an adapter instance names its adapter", fix: 'write { use: "css" }, or the name as a string ("css")' }, refine: instanceRules, skipForm: (k, v) => { const a = typeof v["use"] === "string" ? optionsOf(builtInName(v["use"])) : undefined; return a ? !a.includes(k) : !CORE_INSTANCE_KEYS.includes(k); } },
  ),
);

const instanceNameOf = (item: unknown): string => {
  if (typeof item === "string") return instanceName(item);
  if (isObj(item) && typeof item["use"] === "string") return instanceName(item["use"], typeof item["name"] === "string" ? item["name"] : undefined, item["for"]);
  return "";
};
const Adapters = arr(
  choice([[{ type: "string" }, useName()], [{ type: "object" }, AdapterInstance]], { expect: 'an adapter name or { use: "<adapter>", …options }' }),
  {
    // an explicit empty list is "the model and the messages only" (ADR 0001, Q1099); no key at all is the default (css)
    uniqueBy: instanceNameOf,
    unique: (item) => ({ problem: `the adapter instance name "${instanceNameOf(item)}" is used twice`, fix: "give the second instance a `name`", code: "name.clash" }),
  },
);

// ---- themes (ADR 0010 decisions 8 and 12, ADR 0001 §9)

/** One class or one attribute selector (0,1,0): a brand-mode child's `selector`. */
export const SELECTOR = /^(?:\.[A-Za-z_][\w-]*|\[[A-Za-z_][\w-]*(?:=(?:"[^"]*"|'[^']*'|[\w-]+))?\])$/;
const selectorRules: RefineRule[] = [
  {
    reads: ["route", "selector"],
    rule: (v): RefineIssue[] =>
      v["selector"] !== undefined && v["route"] !== "mode"
        ? [
            {
              path: ["selector"],
              text: {
                problem: v["route"] === "island" ? "an island takes no selector: it is applied by the attribute data-<prefix>-brand=\"<name>\"" : 'a selector is allowed only with route: "mode"',
                fix: v["route"] === "island" ? "remove selector, or write route: \"mode\"" : 'write route: "mode", or remove selector',
                code: "config.selector",
              },
            },
          ]
        : [],
  },
];

const ThemeEntry = def("ThemeEntry", () =>
  obj(
    {
      name: opt(str({ pattern: THEME_NAME, what: "a theme name", patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a theme name`, fix: "use letters, digits, hyphens and underscores; it names the folder and the brand value" }) })),
      theme: req(
        choice([[{ type: "string" }, nonEmpty("a theme file path", 'write the path of the theme file ("./theme.ts")')], [{ type: "object" }, rec(str(), unknown(), { what: "a raw theme" })]], { expect: "a path of a theme file, or a raw theme" }),
        'write the path of the theme file ("./theme.ts")',
      ),
      route: opt(oneOf(["island", "mode"], { msg: () => ({ problem: 'route takes "island" or "mode"', fix: 'write route: "island" for a file of its own, route: "mode" inside the main sheet, or remove it for a theme that builds its own output' }) })),
      selector: opt(str({ pattern: SELECTOR, what: "a selector", patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not one class or one attribute selector`, fix: 'use the data attribute data-<prefix>-brand="<name>" (no selector needed), or write one class (".acme") or one attribute ("[data-tenant=acme]")', code: "config.selector" }) })),
      include: opt(arr(nonEmpty("an include path", 'write the path or glob of the include files ("src/**/*.theme.ts")'))),
      out: opt(nonEmpty("a folder", 'write the output folder ("./site-theme")')),
      alias: opt(nonEmpty("an alias", 'write the import alias ("@site/theme")')),
      package: opt(nonEmpty("a package name", 'write the package name ("@acme/theme")')),
      additions: opt(oneOf(["note", "error"])),
      brands: opt(oneOf(["mode", "island"])),
      messages: opt(MessageLevels),
    },
    { what: "a themes entry", refine: selectorRules },
  ),
);

const fileName = (p: string): string => p.replace(/^.*[/\\]/, "").replace(/\.[^.]*$/, "");
/** The name an entry goes by: its `name`, else its file's. An entry given as a raw theme with no `name` has none. */
const entryName = (e: unknown): string | undefined => {
  if (typeof e === "string") return fileName(e);
  if (!isObj(e)) return undefined;
  if (typeof e["name"] === "string") return e["name"];
  return typeof e["theme"] === "string" ? fileName(e["theme"]) : undefined;
};
export { entryName as themeEntryName };
const anonymous = new WeakMap<object, string>();
let anonymousCount = 0;
const THEME_NAME = /^[A-Za-z][A-Za-z0-9_-]*$/;
const Themes = arr(
  choice([[{ type: "string" }, nonEmpty("a theme file path", 'write the path of the theme file ("./theme.ts")')], [{ type: "object" }, ThemeEntry]], { expect: "a theme file path or a themes entry" }),
  {
    minItems: { n: 1, msg: { problem: "themes is empty", fix: 'list a theme ("./theme.ts"), or remove the key for the default' } },
    uniqueBy: (e) => {
      const n = entryName(e);
      if (n !== undefined) return n;
      if (typeof e !== "object" || e === null) return "";
      if (!anonymous.has(e)) anonymous.set(e, `\0${anonymousCount++}`);
      return anonymous.get(e)!;
    },
    unique: (e) => ({ problem: `the theme name "${entryName(e)}" is used twice`, fix: "give one of them a `name` in the long form", code: "name.clash" }),
  },
);

// ---- the config

/** The theme entries as the check reads them: a short form (a path) is an entry; with no `themes` the one default entry `./theme.ts`. */
export const themeNames = (themes: unknown): string[] => (Array.isArray(themes) ? themes.flatMap((e) => entryName(e) ?? []) : ["theme"]);

const configRules: RefineRule[] = [
  {
    // A name taken from a file (`theme.native.ts` gives "theme.native") must be a theme name too.
    reads: ["themes"],
    rule: (v): RefineIssue[] =>
      Array.isArray(v["themes"])
        ? v["themes"].flatMap((e, i) => {
            const named = isObj(e) && typeof e["name"] === "string";
            const file = typeof e === "string" ? e : isObj(e) && typeof e["theme"] === "string" ? e["theme"] : undefined;
            const derived = file === undefined || named ? undefined : fileName(file);
            return derived !== undefined && !THEME_NAME.test(derived)
              ? [{ path: ["themes", i], text: { problem: `the theme name taken from ${JSON.stringify(file)} is ${JSON.stringify(derived)}, which is not a theme name`, fix: "set `name` in the long form: { name: \"…\", theme: " + JSON.stringify(file) + " }", code: "name.invalid" as const } }]
              : [];
          })
        : [],
  },
  {
    reads: ["link", "package"],
    rule: (v): RefineIssue[] =>
      v["link"] !== undefined && v["package"] !== undefined
        ? [{ path: ["link"], text: { problem: "link and package are both set: a linked package is not published, a package is", fix: "keep link, or package", code: "config.link-package" } }]
        : [],
  },
  {
    // A note is its own rule: a note under `adapters` would hold back the rules that read it, if it came from the instance.
    reads: ["adapters"],
    rule: (v): RefineIssue[] =>
      Array.isArray(v["adapters"])
        ? v["adapters"].flatMap((a, i) => {
            const use = isObj(a) ? a["use"] : undefined;
            return typeof use === "string" && !isBuiltIn(use) && Object.keys(a as object).some((k) => k !== "use")
              ? [{ path: ["adapters", i], text: { problem: `"${use}" is not a built-in adapter, so its options are not checked`, fix: "check them against the adapter's own documentation", code: "config.adapter-unchecked" as const } }]
              : [];
          })
        : [],
  },
  {
    reads: ["strategy", "adapters"],
    rule: (v): RefineIssue[] =>
      v["strategy"] !== "atomic" || !Array.isArray(v["adapters"])
        ? []
        : v["adapters"].flatMap((a, i) =>
            isObj(a) && a["files"] !== undefined && typeof a["use"] === "string" && isBuiltIn(builtInName(a["use"]))
              ? [{ path: ["adapters", i, "files"], text: { problem: 'files: "components" is not available under strategy "atomic": atoms are shared across components', fix: 'remove files, or use strategy "composed"', code: "config.atomic-files" as const } }]
              : [],
          ),
  },
  {
    reads: ["themes", "adapters"],
    rule: (v): RefineIssue[] => {
      if (!Array.isArray(v["adapters"])) return [];
      const names = themeNames(v["themes"]);
      return v["adapters"].flatMap((a, i) =>
        isObj(a) && typeof a["theme"] === "string" && !names.includes(a["theme"])
          ? [{ path: ["adapters", i, "theme"], text: { problem: `"${a["theme"]}" names no themes entry`, fix: `the entries are ${list(names)}`, code: "config.unknown-theme" as const } }]
          : [],
      );
    },
  },
];

const Budget = def("Budget", () =>
  obj(
    {
      css: opt(str({ pattern: /^\d+(?:\.\d+)?kB$/, what: "a size in kB", patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a size in kB`, fix: 'write a size such as "120kB"' }) })),
      classAtoms: opt(num({ int: true, gt: 0, rangeMsg: (v) => ({ problem: `${v} is not a count of atoms`, fix: "write a positive whole number" }) })),
      strict: opt(bool()),
    },
    { what: "a budget" },
  ),
);

const NOT_A_CONFIG_KEY = (what: string, fix: string): IssueText => ({ problem: `${what} is not a key of the config`, fix });

export const RefractConfig = def("RefractConfig", () =>
  obj(
    {
      $schema: opt(str()),
      prefix: opt(PREFIX),
      strategy: opt(oneOf(["composed", "atomic"])),
      root: opt(nonEmpty("a root selector", 'write the theme root (":root", or ":host" for shadow DOM)')),
      out: opt(nonEmpty("a folder", 'write the output folder ("refract")')),
      alias: opt(nonEmpty("an alias", 'write the import alias ("@refract-theme")')),
      link: opt(choice([[{ type: "boolean" }, lit(true, { msg: () => ({ problem: "link: false is not a choice", fix: "remove link" }) })], [{ type: "string" }, nonEmpty("a package name", 'write the package name ("@acme/theme"), or true')]], { expect: "true or a package name" })),
      raw: opt(bool()),
      package: opt(nonEmpty("a package name", 'write the package name ("@acme/theme")')),
      fontsBase: opt(str({ pattern: /^(?:\/|https?:\/\/)[^?#\s]*$/, what: "a base", patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a /path or an http(s) URL`, fix: 'write the deploy root ("https://cdn.example.com")' }) })),
      content: opt(arr(nonEmpty("a file glob", 'write a glob ("./src/**/*.tsx")'))),
      additions: opt(oneOf(["note", "error"])),
      brands: opt(oneOf(["mode", "island"])),
      themes: opt(Themes),
      adapters: opt(Adapters),
      budget: opt(Budget),
      messages: opt(MessageLevels),
      cssProperties: opt(arr(str({ pattern: /^[a-z][A-Za-z0-9]*$/, what: "a CSS property name", patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not written as a css key`, fix: 'write the property in camelCase ("itemFlow")' }) }))),
      strictTokens: opt(bool()),
    },
    {
      what: "the config",
      deny: {
        ...LEGACY_CONFIG_DENY,
        forcedColors: NOT_A_CONFIG_KEY("forcedColors", "it is an option of an adapter instance: adapters: [{ use: \"css\", forcedColors: true }]"),
        readable: NOT_A_CONFIG_KEY("readable", "it is an option of an adapter instance: adapters: [{ use: \"css\", readable: true }]"),
        strict: NOT_A_CONFIG_KEY("strict", 'it is additions: "error" (an unscoped child\'s addition not marked $new), or budget.strict'),
      },
      tsDeny: ["forcedColors", "readable", "strict"],
      refine: configRules,
    },
  ),
);


// The raw theme's closed top level (A0002.3).
import { choice, def, lit, num, obj, oneOf, opt, req, str, unknown } from "../schema/builder.js";
import type { AnyNode } from "../schema/builder.js";
import { brandDomainOf, domainOf, fluidSlotsOf, SlotTable } from "../subsystem.js";
import type { Subsystem } from "../subsystem.js";
import { componentsBlock } from "./component.js";
import { MODES, STATES } from "./conditions.js";
import { brands } from "./brands.js";
import { BREAKPOINTS, CONTAINERS, presets } from "./context.js";
import { globals } from "./globals.js";
import { utilities } from "./utilities.js";
import { META } from "./meta.js";
import { name } from "./names.js";
import { useFunctions } from "./values.js";
import type { Source } from "./values.js";
import { CORE_FUNCTIONS } from "../core-registry.js";
import { functionsOf } from "../functions/tables.js";

const FORMAT_FIX = "write format: 2 (refract migrate rewrites a 0.1 theme)";
const unit = oneOf(["px", "em", "rem"], { msg: (v) => ({ problem: `queryUnit ${typeof v === "string" ? JSON.stringify(v) : "value"} is not a unit`, fix: "write px, em or rem" }) });

// Required in the data, optional in the TS type: an imported parent object is written `satisfies RawThemeInput`, so it has no `format` until the loader adds it.
const Parent = obj(
  { format: req(lit(2)) },
  {
    tsOptionalKeys: ["format"],
    rest: { key: str(), value: unknown() },
    what: "an imported raw theme",
    missingAt: { problem: "not a raw theme", fix: "in JSON write a path or a package name; in TS import the parent theme (it has format: 2)" },
    retired: { prefix: { problem: "0.1's extends: { prefix } is external: { prefix } in 0.2", fix: 'write external: { prefix: "<v>" }; extends names a parent theme (refract migrate rewrites both)' } },
  },
);

/** The top-level keys core owns: a subsystem's key may not be one of them. */
export const CORE_KEYS = ["$schema", "format", "extends", "external", "brands", "modes", "states", "presets", "breakpoints", "containers", "rootSize", "queryUnit", "components", "globals", "utilities", "$description", "$extensions"];

/** The raw theme for a source: a TS theme and a JSON theme differ only in JSON's alias string (Q248). */
const composed = new WeakMap<readonly Subsystem[], Partial<Record<Source, ReturnType<typeof compose>>>>();
/** The raw theme for a source, composed once per list (the same list asked twice gets the same grammar). */
export const rawThemeOf = (source: Source, subsystems: readonly Subsystem[]): ReturnType<typeof compose> => {
  // the function table the grammar's modifier case is built from: core's, then each subsystem's (the registry check has made the names unique)
  useFunctions(functionsOf([{ functions: CORE_FUNCTIONS }, ...subsystems]));
  const by = composed.get(subsystems) ?? {};
  composed.set(subsystems, by);
  return (by[source] ??= compose(source, subsystems));
};

const compose = (source: Source, subsystems: readonly Subsystem[]) => {
  const seen = new Set<string>();
  for (const { key } of subsystems) {
    if (seen.has(key)) throw new Error(`rawThemeOf: two subsystems share the key "${key}"`);
    if (CORE_KEYS.includes(key)) throw new Error(`rawThemeOf: "${key}" is a top-level key of core`);
    seen.add(key);
  }
  const table = new SlotTable();
  // Eager: a slot-name clash is a programming error, found when the grammar is composed.
  // Named once each (`ColorsDomain`), so a brand's entry and the child theme share one `ColorsDomainPartial`.
  const sfx = source === "json" ? "Json" : "";
  const domainDefs = Object.fromEntries(subsystems.map((sub) => [sub.key, def(`${sub.key[0]!.toUpperCase()}${sub.key.slice(1)}Domain${sfx}`, () => domainOf(source, sub, table))]));
  for (const d of Object.values(domainDefs)) d.get(); // eager, as before
  const brandDefs = Object.fromEntries(subsystems.map((sub) => [sub.key, def(`${sub.key[0]!.toUpperCase()}${sub.key.slice(1)}BrandDomain${sfx}`, () => brandDomainOf(source, sub, table))]));
  const domains = Object.fromEntries(Object.entries(domainDefs).map(([k, d]) => [k, opt(d)]));
  const root = def("RawTheme", () =>
  obj(
    {
      $schema: opt(str()),
      format: req(lit(2, { msg: (v) => ({ problem: `format ${typeof v === "string" ? JSON.stringify(v) : String(v)} is not this grammar`, fix: typeof v === "number" && v > 2 ? "this Refract reads format 2: upgrade Refract" : FORMAT_FIX }) }), "add format: 2 (refract check --fix adds it to a 0.2 theme; refract migrate rewrites a 0.1 theme)", { tsOptional: true, missingEdit: { value: 2 } }),
      extends: opt(choice([[{ type: "string" }, str({ pattern: /^[\s\S]+$/, what: "a path or a package name", patternMsg: () => ({ problem: "extends is empty", fix: 'write a path or a package name ("@scope/theme/raw")' }) })], [{ type: "object" }, Parent]], { expect: "a path, a package name or an imported raw theme" })),
      external: opt(obj({ prefix: req(name()) }, { what: "external settings" })),
      brands: opt(brands(brandDefs, sfx, Object.fromEntries(subsystems.map((sub) => [sub.key, fluidSlotsOf(source, sub)])))),
      modes: opt(MODES),
      states: opt(STATES),
      presets: opt(presets(source)), // schema only; built in M3.1
      breakpoints: opt(BREAKPOINTS), // M1.T1.S16 adds `true`, edges and units
      containers: opt(CONTAINERS), // M1.T1.S16 adds the `$sizes` rules
      rootSize: opt(num({ gt: 0, rangeMsg: (v) => ({ problem: `rootSize ${v} is not above 0`, fix: "write a number above 0 (16)" }) })),
      queryUnit: opt(unit),
      ...domains,
      components: opt(componentsBlock(source)),
      globals: opt(globals(source)),
      utilities: opt(utilities()),
      ...META,
    },
    { where: "the top level", what: "a raw theme", keep: ["format"], tsKeep: ["extends"], deny: CONFIG_KEYS_IN_THEME, tsDeny: ["prefix", "adapters", "themes", "out"] },
  ),
  );
  return withHints(root, table.structured);
};

/** Keys of refract.config.ts written in the theme: the build says where they go (the theme's own keys of the same name, `brands`, stay theme keys). */
const CONFIG_KEYS_IN_THEME: Readonly<Record<string, { problem: string; fix: string }>> = Object.fromEntries(
  ["prefix", "strategy", "root", "out", "alias", "link", "raw", "package", "fontsBase", "content", "additions", "themes", "adapters", "budget", "messages", "strictTokens", "forcedColors", "readable", "strict"].map((k) => [k, {
    problem: `${k} is a key of refract.config.ts, not of the theme`,
    fix: k === "prefix" ? 'move it to refract.config.ts: prefix: "ds" (the prefix of tokens from outside the theme is external: { prefix })' : `move it to refract.config.ts`,
  }]));
/** A root that carries the composed slices' hint data (`hints`, read by the shape check); its child-theme form carries it too. */
function withHints<T extends AnyNode>(root: T, hints: readonly unknown[]): T {
  const carried = { ...root, hints } as T;
  const p = root.partial;
  if (p) (carried as { partial?: () => AnyNode }).partial = () => withHints(p.call(root) as AnyNode, hints);
  return carried;
}


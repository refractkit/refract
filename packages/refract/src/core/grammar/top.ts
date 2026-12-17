// The raw theme's closed top level (A0002.3).
import { choice, def, lit, num, obj, oneOf, opt, req, str, unknown } from "../schema/builder.js";
import { componentsBlock, foundationMixins } from "./component.js";
import { MODES, STATES } from "./conditions.js";
import { BREAKPOINTS, CONTAINERS, presets } from "./context.js";
import { globals } from "./globals.js";
import { structures } from "./structure.js";
import { META } from "./meta.js";
import { name, tokenName } from "./names.js";
import { PRE_SLICE_OPAQUE, tokenNodes } from "./token.js";
import type { Source } from "./values.js";

/** The domains. S8 replaces this list by the subsystems' schema hook. */
export const DOMAINS = ["colors", "typography", "layout", "borders", "effects", "animation"] as const;

/** A domain: its tokens (A0002.5). Until M1.T1.S8/S15 a slot of a structured kind is read loosely (PRE_SLICE_OPAQUE); `layout` holds the structure settings. */
const domain = (d: string, source: Source) =>
  obj(
    { mixins: opt(foundationMixins(source)), ...Object.fromEntries((PRE_SLICE_OPAQUE[d] ?? []).map((k) => [k, opt(unknown())])), ...(d === "layout" ? structures(source) : {}), ...META },
    { rest: { key: tokenName(d), value: tokenNodes(d, source).token }, kebabUnique: true, where: d, what: `the ${d} domain` },
  );

const FORMAT_FIX = "write format: 2 (refract migrate rewrites a 0.1 theme)";
const unit = oneOf(["px", "em", "rem"], { msg: (v) => ({ problem: `queryUnit ${typeof v === "string" ? JSON.stringify(v) : "value"} is not a unit`, fix: "write px, em or rem" }) });

const Parent = obj(
  { format: req(lit(2)) },
  {
    rest: { key: str(), value: unknown() },
    what: "an imported raw theme",
    missingAt: { problem: "not a raw theme", fix: "in JSON write a path or a package name; in TS import the parent theme (it has format: 2)" },
    retired: { prefix: { problem: "0.1's extends: { prefix } is external: { prefix } in 0.2", fix: 'write external: { prefix: "<v>" }; extends names a parent theme (refract migrate rewrites both)' } },
  },
);

const domainsOf = (source: Source) =>
  Object.fromEntries(DOMAINS.map((d) => [d, opt(domain(d, source))])) as Record<(typeof DOMAINS)[number], ReturnType<typeof opt<ReturnType<typeof domain>>>>;

/** The raw theme for a source: a TS theme and a JSON theme differ only in JSON's alias string (Q248). */
const rawTheme = (source: Source) => def("RawTheme", () =>
  obj(
    {
      $schema: opt(str()),
      format: req(lit(2, { msg: (v) => ({ problem: `format ${typeof v === "string" ? JSON.stringify(v) : String(v)} is not this grammar`, fix: typeof v === "number" && v > 2 ? "this Refract reads format 2: upgrade Refract" : FORMAT_FIX }) }), "add format: 2 (refract check --fix adds it to a 0.2 theme; refract migrate rewrites a 0.1 theme)"),
      extends: opt(choice([[{ type: "string" }, str({ pattern: /^[\s\S]+$/, what: "a path or a package name", patternMsg: () => ({ problem: "extends is empty", fix: 'write a path or a package name ("@scope/theme/raw")' }) })], [{ type: "object" }, Parent]], { expect: "a path, a package name or an imported raw theme" })),
      external: opt(obj({ prefix: req(name()) }, { what: "external settings" })),
      brands: opt(unknown()), // M1.T1.S16
      modes: opt(MODES),
      states: opt(STATES),
      presets: opt(presets(source)), // schema only; built in M3.1
      breakpoints: opt(BREAKPOINTS), // M1.T1.S16 adds `true`, edges and units
      containers: opt(CONTAINERS), // M1.T1.S16 adds the `$sizes` rules
      rootSize: opt(num({ gt: 0, rangeMsg: (v) => ({ problem: `rootSize ${v} is not above 0`, fix: "write a number above 0 (16)" }) })),
      queryUnit: opt(unit),
      ...domainsOf(source),
      components: opt(componentsBlock(source)),
      globals: opt(globals(source)),
      utilities: opt(unknown()), // M1.T1.S16
      ...META,
    },
    { where: "the top level", what: "a raw theme", keep: ["format"] },
  ),
);

/** A TS theme's grammar (the `.d.ts` is emitted from it): `"{path}"` is an error naming ref(). */
export const RawTheme = rawTheme("ts");
/** A JSON theme's grammar (the JSON Schema is emitted from it): reads `"{path}"` as a reference. */
export const RawThemeJson = rawTheme("json");

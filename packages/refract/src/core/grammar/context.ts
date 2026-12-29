// The theme's context keys (A0002.13, A0012): `breakpoints`, `containers` and `presets`.
// Shape only: widths ordering, two names with one width, a container size's rem conversion, `breakpoints: true`, the edge and unit
// rules (M1.T1.S16), that an `at` / `container` condition names a declared one, and a preset's content beyond its shape (M1.T2, M3.1).
import { arr, choice, def, lit, num, obj, oneOf, opt, rec, req, str } from "../schema/builder.js";
import type { IssueText, RefineIssue } from "../schema/builder.js";
import { STATES } from "./conditions.js";
import { META } from "./meta.js";
import { name, RESERVED } from "./names.js";
import type { Source } from "./values.js";

const LENGTH = /^\d+(?:\.\d+)?(?:px|rem|em)$/;
const PX_REM = /^\d+(?:\.\d+)?(?:px|rem)$/;
const EMPTY = (what: string, fix: string) => ({ n: 1, msg: { problem: `an empty ${what}`, fix, code: "shape.empty" } satisfies IssueText, inPartial: false as const });

const width = choice(
  [
    [{ type: "number" }, num({ min: 0, rangeMsg: (v) => ({ problem: `a breakpoint of ${v} is below 0`, fix: "write a width of 0 or more (px), or a length string" }) })],
    [{ type: "string" }, str({ pattern: LENGTH, what: "a length", patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a length`, fix: 'write a number (px) or a px, rem or em string ("48em")' }) })],
  ],
  { expect: 'a min-width: a number (px) or a length string ("48em")' },
);
/** A width in px (rem and em at 16 px, the build's root size is not known here: two names with one width are the same breakpoint either way). */
export const px = (w: unknown): number => (typeof w === "number" ? w : parseFloat(String(w)) * (String(w).endsWith("px") ? 1 : 16));
/** The same-width message, shared with the model's re-check of merged breakpoints and container sizes. */
export const sameWidthText = (what: string, first: string, name: string, at: number): IssueText => ({ problem: `${what} ${JSON.stringify(first)} and ${JSON.stringify(name)} have the same width (${at}px)`, fix: `give each its own width, or remove ${JSON.stringify(name)}` });
/** A written width as a length: a number is px; a string keeps its px, rem or em. */
export function parseLength(w: number | string): { value: number; unit: "px" | "rem" | "em" } {
  if (typeof w === "number") return { value: w, unit: "px" };
  const m = /^(\d+(?:\.\d+)?)(px|rem|em)$/.exec(w);
  return m ? { value: parseFloat(m[1]!), unit: m[2] as "px" | "rem" | "em" } : { value: parseFloat(w), unit: "px" };
}
/**
 * Two names with one width: the later one is the error, naming the first. A `refine` is dropped by `partial()`, so a
 * child theme is not checked here: the model re-checks the merged breakpoints.
 */
const sameWidth = (v: Record<string, unknown>): RefineIssue[] => {
  const seen = new Map<number, string>();
  const out: RefineIssue[] = [];
  for (const [k, w] of Object.entries(v)) {
    if (w === undefined) continue;
    const at = px(w);
    const first = seen.get(at);
    if (first === undefined) seen.set(at, k);
    else out.push({ path: [k], kind: "clash", text: sameWidthText("breakpoints", first, k, at) });
  }
  return out;
};
const plainName = name();
const bpReserved = name({ reserved: [RESERVED.breakpoint] });
/** A breakpoint's name is not shaped like a width: `"40em"` in an `at` key would be the width, so the name would never be read. */
const bpName = str({
  ...plainName.opts,
  ...bpReserved.opts,
  pattern: /^(?!\d*\.?\d+(?:px|rem|em)$)[A-Za-z0-9][A-Za-z0-9_-]*$/,
  patternMsg: (v): IssueText => (/^\d*\.?\d+(?:px|rem|em)$/.test(v) ? { problem: `${JSON.stringify(v)} is shaped like a width, so an at key would read it as one`, fix: `name it for what it is (breakpoints: { tablet: ${JSON.stringify(parseFloat(v) * (v.endsWith("px") ? 1 : 16))} })`, code: "name.invalid" } : plainName.opts.patternMsg!(v)),
});
/** `breakpoints`: name → min-width. */
export const BREAKPOINTS = def("Breakpoints", () =>
  choice(
    [
      [{ type: "boolean" }, lit(true, { msg: () => ({ problem: "breakpoints: false is not a form", fix: "write true (Tailwind's set), the widths (breakpoints: { md: 768 }), or remove it" }) })],
      [{ type: "object" }, rec(bpName, width, { what: "breakpoints (name → min-width)", kebabUnique: true, absenceMeans: true, minProps: EMPTY("breakpoints", "write the widths (breakpoints: { md: 768 }), or remove it"), refine: sameWidth })],
    ],
    { expect: "true (Tailwind's set) or the widths (name → min-width)" },
  ),
);

const size = choice(
  [
    [{ type: "number" }, num({ min: 0, rangeMsg: (v) => ({ problem: `a container size of ${v} is below 0`, fix: "write a width of 0 or more (px)" }) })],
    [
      { type: "string" },
      str({
        pattern: PX_REM,
        what: "a px or rem length",
        patternMsg: (v) =>
          /^\d+(?:\.\d+)?em$/.test(v)
            ? { problem: `${JSON.stringify(v)} is in em`, fix: `write px or rem: in @container, em reads the container's own font size, so the threshold would not be a fixed width (${JSON.stringify(v.replace("em", "rem"))} reads the root's)` }
            : { problem: `${JSON.stringify(v)} is not a length`, fix: 'write a number (px) or a px or rem string ("30rem")' },
      }),
    ],
  ],
  { expect: 'a size: a number (px) or a px or rem string ("30rem")' },
);
const sizes = rec(name(), size, { what: "sizes (name → width)", kebabUnique: true, minProps: EMPTY("sizes", "write the sizes (sizes: { md: 448 }), or remove it") });
const containerEntry = def("ContainerEntry", () =>
  obj(
    {
      type: opt(oneOf(["inline-size", "size"], { msg: (v) => ({ problem: `type ${typeof v === "string" ? JSON.stringify(v) : "value"} is not a containment type`, fix: 'write "inline-size" (the default) or "size"' }) })),
      sizes: opt(sizes),
      ...META,
    },
    { what: "a container", where: "a container (keys: type, sizes)" },
  ),
);
/** `containers`: `$sizes` (the shared scale) and the containers by name. */
export const CONTAINERS = def("Containers", () =>
  obj({ $sizes: opt(sizes) }, { rest: { key: name(), value: containerEntry }, kebabUnique: true, absenceMeans: true, what: "containers", where: "containers", minProps: EMPTY("containers", "write the containers (containers: { card: { sizes: { md: 448 } } }), or remove it") }),
);

const packageName = str({ pattern: /\S/, what: "a package name", patternMsg: () => ({ problem: "an empty package name", fix: 'write the preset\'s package ("@refractkit/preset-radix")' }) });
const Preset = def("Preset", () =>
  obj(
    {
      name: req(str()),
      version: req(str()),
      library: req(rec(str(), str(), { what: "peer ranges (package → range)" })),
      states: req(STATES, "write the states the library sets (states: { open: [{ data: { state: \"open\" } }] })"),
      attributes: opt(rec(str(), arr(str()), { what: "attributes (attribute → values)" })),
    },
    { what: "a preset", where: "a preset (keys: name, version, library, states, attributes)" },
  ),
);
/** `presets`: a TS theme holds the imported objects; a JSON theme a package name, resolved at build (A0012). */
const tsPreset = def("PresetObject", () =>
  choice([[{ type: "object" }, Preset]], {
    expect: "a preset object",
    typeHint: (v) =>
      typeof v === "string"
        ? `in TS import the preset (import radix from ${JSON.stringify(v)}) and write presets: { radix }; a package name is JSON's form`
        : undefined,
  }),
);
export const presets = (source: Source) =>
  def(`Presets${source === "json" ? "Json" : ""}`, () =>
    rec(name(), source === "json" ? packageName : tsPreset, {
      what: source === "json" ? "presets (name → package name)" : "presets (name → preset)",
      minProps: EMPTY("presets", "list the presets (presets: { radix }), or remove it"),
    }),
  );

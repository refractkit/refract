// The relatives of a theme in the profile (ADR 0009 decision 1, step 206b): whether a child theme's layer reached a token (`from`), and the theme's scoped `themes` children.
// The child's own layer rides verbatim in the root profile (`own`, from `ctx.layers`); this file only reads it to say, per token, whether the child wrote it.
import type { ThemeModel } from "@refractkit/core/adapter";

type Dict = Record<string, unknown>;
export type From = "parent" | "child";
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);
const has = (o: Dict, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/**
 * Whether the child's layer reached the entry at `path`: the entry itself, or a key of it that is not one of the tokens it holds (`kids`, tokens of their own). A `$` key counts for a token (a changed `$description` is the token's change)
 * and not for a generator's steps (`generator`: the entry is the group that makes them), which also follow a value written above them (a bare colour on a ladder's group writes the seed the steps follow).
 * It says "reached", not what: the layer itself is `own`.
 */
export const wrote = (own: Dict, path: string, kids: ReadonlySet<string> = new Set(), generator = false): boolean => {
  let at: unknown = own;
  for (const s of path.split(".")) {
    if (!isDict(at)) return generator;
    if (!has(at, s)) return false;
    at = at[s];
  }
  return !isDict(at) || Object.keys(at).some((k) => !kids.has(k) && !(generator && k.startsWith("$")));
};

/** A scoped `themes` child as the root profile records it: its route and `selector`, its parent as it wrote it (`extendsImported` when the parent is an object), and its own layer verbatim. */
export interface Child {
  route: "mode" | "island";
  selector?: string;
  extends?: string;
  extendsImported?: true;
  /** For an imported parent: the islands this one sits inside, outermost first, so an import writes `extends` to the innermost. Absent when its parent is the theme. */
  inside?: readonly string[];
  own: unknown;
}

type Given = Readonly<Record<string, { own: unknown; extends?: string | true; route: "mode" | "island"; selector?: string }>>;

/** The scoped `themes` children (`given`: `ctx.layers.children`, in config order) the model builds: the brand-mode ones are values of the generated `brand` mode, the islands are its scopes. A raw `brands` entry is in `owners.brands` alone. */
export const childrenOf = (model: ThemeModel, given: Given | undefined): Record<string, Child> => {
  const out: Record<string, Child> = {};
  const mode = model.context.modes["brand"];
  const made = mode !== undefined && mode.generated === true && mode.kind === "values" ? mode : undefined;
  const modeNames = new Set(made?.values ?? []);
  const islands = new Set((model.scopes ?? []).map((s) => s.name));
  for (const [name, c] of Object.entries(given ?? {})) {
    if (c.route === "mode" ? !modeNames.has(name) : !islands.has(name)) continue;
    const selector = c.selector ?? (c.route === "mode" ? made?.selectors?.[name] : undefined);
    const inside = c.extends === true ? model.scopes?.find((s) => s.name === name)?.inside : undefined;
    out[name] = { route: c.route, ...(selector !== undefined && { selector }), ...(typeof c.extends === "string" && { extends: c.extends }), ...(c.extends === true && { extendsImported: true as const }), ...(inside !== undefined && { inside }), own: c.own };
  }
  return out;
};

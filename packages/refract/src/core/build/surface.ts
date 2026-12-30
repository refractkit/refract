// The subjects `globals.themeSurface` and the scoped reduced-motion floor apply to (ADR 0002 decision 13, Q307, Q408, Q410), found once in core so every printer spells the same set: the theme mode, the parts whose
// `sets` fixes it (with their conditions), the brand mode's values (the default one too) and the islands' scope names. A printer only spells them.
import { BRAND_MODE } from "../model/brand-name.js";
import type { Rule, ThemeModel } from "../model/types.js";
import { isThemeMode } from "./padding.js";

/** @experimental Experimental after the 0.2 freeze: a 0.2.x patch may change it, with a changelog note. */
export interface SurfaceSubjects {
  /** The theme mode (the one that declares `scheme`): the attribute `data-<prefix>-<name>` marks every element that carries it. Absent: the theme has none. */
  readonly themeMode?: { readonly name: string; readonly values: readonly string[]; readonly default: string };
  /** The part rules whose `sets` fixes the theme mode, the unconditioned ones first, then the conditioned (an axis or `within`: the part is a subject only under that condition). */
  readonly parts: readonly Rule[];
  /** The generated brand mode, its values including `default`, and the extra selector each value was written with. Absent: no brand-mode brands. */
  readonly brand?: { readonly values: readonly string[]; readonly default: string; readonly selectors: Readonly<Record<string, string>> };
  /** The islands' names (their scope element carries `data-<prefix>-brand="<name>"`). */
  readonly islands: readonly string[];
}

export function surfaceSubjects(model: ThemeModel): SurfaceSubjects {
  const modes = Object.entries(model.context.modes);
  const theme = modes.find(([, m]) => isThemeMode(m));
  const info = theme?.[1];
  const parts: Rule[] = [];
  if (theme !== undefined)
    for (const conditioned of [false, true])
      for (const r of model.rules) if (r.owner.kind === "part" && r.sets?.[theme[0]] !== undefined && (Object.keys(r.condition).length > 0) === conditioned) parts.push(r);
  const brand = model.context.modes[BRAND_MODE];
  return {
    ...(theme !== undefined && info?.kind === "values" && { themeMode: { name: theme[0], values: info.values, default: info.default } }),
    parts,
    ...(brand !== undefined && brand.kind === "values" && brand.generated === true && { brand: { values: brand.values, default: brand.default, selectors: brand.selectors ?? {} } }),
    islands: (model.scopes ?? []).map((s) => s.name),
  };
}

// A child's axes come from its parent (step 222 rework, Q1269): the parent is a loaded 0.2 theme, so a variant a child changes or removes (`variants.sm`) is the value of the parent's axis that names it, and
// the child needs no axis map. A component the parent does not have, or a variant no axis of it lists, is left to the drafted map.
import { componentsOf } from "./axes.js";
import { isObj } from "./path.js";
import type { AxisMap, ComponentAxes, Dict } from "./types.js";

/** An axis as 0.2 writes it, in any of its three forms: the values, in order, and the default. */
export function axisValues(axis: unknown): { values: (string | true)[]; default?: string } {
  if (Array.isArray(axis)) return { values: axis.filter((v): v is string | true => typeof v === "string" || v === true) };
  if (!isObj(axis)) return { values: [] };
  if (Array.isArray(axis["values"])) return { values: axis["values"].filter((v): v is string | true => typeof v === "string" || v === true), ...(typeof axis["default"] === "string" && { default: axis["default"] }) };
  const d = typeof axis["$default"] === "string" ? axis["$default"] : undefined;
  const keys = Object.keys(axis).filter((k) => !k.startsWith("$"));
  // an on/off axis written as the map of its one value (`{ true: { css } }`)
  const first = d ?? (keys.length > 1 ? keys[0] : undefined);
  return { values: keys.map((k) => (k === "true" ? true : k)), ...(first !== undefined && { default: first }) };
}

/** A variant of a child that is a new value of a parent axis, and where it went. */
export interface AddedValue {
  component: string;
  axis: string;
  value: string;
  /** Why this axis: a sibling variant of the same 0.1 recipe is on it, or it is the one axis of the parent that has several values. */
  why: "sibling" | "only";
}

/**
 * The axis map of a child's components, read from the parent's axes (Q1269, Q1275). A variant is placed on the parent's axis that has that value; a value no axis has goes on the axis a sibling variant of the same recipe
 * is on, else on the parent's one axis with several values, and is listed. A component the parent does not have, or one whose variant has no such place, is left to the drafted map.
 */
export function deriveAxes(old: Dict, parent: Dict, parentMap?: AxisMap, parentOld?: Dict): { map: AxisMap; added: AddedValue[] } {
  if (parentMap !== undefined) return deriveFromMap(old, parentMap, parentOld);
  const out: AxisMap = {};
  const added: AddedValue[] = [];
  const pcomps = isObj(parent["components"]) ? parent["components"] : {};
  for (const [name, recipes] of componentsOf(old)) {
    const pc = pcomps[name];
    if (!isObj(pc) || !isObj(pc["axes"])) continue;
    const pAxes = pc["axes"] as Dict;
    const several = Object.entries(pAxes).filter(([, a]) => axisValues(a).values.filter((v) => v !== true).length > 1).map(([k]) => k);
    const found: Record<string, string[]> = {};
    const defaults: Record<string, string> = {};
    const mine: AddedValue[] = [];
    let ok = true;
    let any = false;
    for (const r of recipes) {
      const placed: string[] = [];
      const unplaced: string[] = [];
      for (const v of r.variants) {
        any = true;
        const hit = Object.entries(pAxes).find(([k, a]) => (k === v && axisValues(a).values.includes(true as never)) || axisValues(a).values.includes(v));
        if (hit === undefined) unplaced.push(v);
        else placed.push(hit[0]);
        if (hit !== undefined) put(found, defaults, pAxes, hit[0], r.name, v, recipes.length > 1);
      }
      for (const v of unplaced) {
        const sibling = placed[0];
        const axis = sibling ?? (several.length === 1 ? several[0]! : undefined);
        if (axis === undefined) {
          ok = false;
          continue;
        }
        put(found, defaults, pAxes, axis, r.name, v, recipes.length > 1);
        mine.push({ component: name, axis, value: v, why: sibling !== undefined ? "sibling" : "only" });
      }
    }
    if (!any || !ok) continue;
    added.push(...mine);
    const entry: ComponentAxes = { axes: found, defaults };
    if (recipes.some((r) => r.name === "root")) entry.root = "root";
    out[name] = entry;
  }
  return { map: out, added };
}
/**
 * The parent's own axis map (the 0.1 parent migrated in memory, Q1275) is the child's: a variant is placed by recipe, part and variant, where the parent's map names it. A variant the map does not name goes on the axis
 * a sibling variant of its recipe is on, else on the one axis the recipe has; it is listed, and no value is invented. A component the parent does not have is drafted.
 */
function deriveFromMap(old: Dict, parentMap: AxisMap, parentOld: Dict | undefined): { map: AxisMap; added: AddedValue[] } {
  const out: AxisMap = {};
  const added: AddedValue[] = [];
  const before = parentOld === undefined ? new Map<string, { name: string; variants: string[] }[]>() : componentsOf(parentOld);
  for (const [name, recipes] of componentsOf(old)) {
    const pm = parentMap[name];
    if (pm === undefined) continue;
    const entry = JSON.parse(JSON.stringify(pm)) as ComponentAxes;
    const axes: Record<string, string[]> = entry.axes ?? {};
    // a bare name in the parent's map stands for every recipe of the parent that has the variant: written out, so a recipe only the child has is not taken for it
    const theirs = before.get(name) ?? [];
    for (const [a, vals] of Object.entries(axes))
      axes[a] = vals.flatMap((v) => (v.includes(".") || theirs.length === 0 ? [v] : theirs.filter((r) => r.variants.includes(v)).map((r) => `${r.name}.${v}`)));
    const onAxis = (recipe: string, v: string): string | undefined => Object.entries(axes).find(([, vals]) => vals.includes(`${recipe}.${v}`) || (theirs.length === 0 && vals.includes(v)))?.[0];
    for (const r of recipes) {
      const placed = r.variants.map((v) => onAxis(r.name, v)).filter((a): a is string => a !== undefined);
      for (const v of r.variants) {
        if (onAxis(r.name, v) !== undefined) continue;
        const own = [...new Set(Object.entries(axes).filter(([, vals]) => vals.some((x) => x.startsWith(`${r.name}.`))).map(([a]) => a))];
        const axis = placed[0] ?? (own.length === 1 ? own[0] : undefined);
        if (axis === undefined) continue;
        (axes[axis] ??= []).push(`${r.name}.${v}`);
        added.push({ component: name, axis, value: v, why: placed[0] !== undefined ? "sibling" : "only" });
      }
    }
    entry.axes = axes;
    out[name] = entry;
  }
  return { map: out, added };
}
function put(found: Record<string, string[]>, defaults: Record<string, string>, pAxes: Dict, axis: string, recipe: string, v: string, many: boolean): void {
  const d = axisValues(pAxes[axis]).default;
  if (d !== undefined) defaults[axis] = d;
  const list = (found[axis] ??= []);
  const key = many && recipe !== "root" ? `${recipe}.${v}` : v;
  if (!list.includes(key)) list.push(key);
}

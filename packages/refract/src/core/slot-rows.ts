// The token slots of the subsystems as plain rows for a tool: path, kind, unit and path hints (ADR 0008, Q1141, Q1146). Core reads the schema generically and names no domain.
// The built-in rows are published as `schema/slots.v1.json` (`@theme-registry/refract/slots.json`, typed by `SlotRow` of `./query`), written by
// `UPDATE_SLOTS=1 pnpm --filter @theme-registry/refract test query-slots` (never in CI) and held by a drift test.
import type { Subsystem } from "./subsystem.js";

/** One token slot: its path (`borders.radius`; a domain's `"*"` slot is the domain, `colors`), its kind, its unit where it names one, and its path hints. */
export interface SlotRow {
  readonly path: string;
  readonly kind: string;
  readonly unit?: string;
  /** Strong path hints: kebab-case whole segments (an importer kebab-cases a path's segments before matching). */
  readonly hints: readonly string[];
  /** Weak hints: tried only when no strong hint of any candidate slot matches. Always present, maybe empty. */
  readonly weak: readonly string[];
}

/** The token slots of these subsystems, in subsystem and schema order. */
export function slotRows(subsystems: readonly Subsystem[]): SlotRow[] {
  const out: SlotRow[] = [];
  for (const sub of subsystems)
    for (const [k, sp] of Object.entries(sub.schema)) {
      if (sp.tag !== "token") continue;
      out.push({ path: k === "*" ? sub.key : `${sub.key}.${k}`, kind: sp.kind, ...(sp.unit !== undefined && { unit: sp.unit }), hints: sp.hints ?? [], weak: sp.weakHints ?? [] });
    }
  return out;
}

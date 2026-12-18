// The registry check (ADR 0008 decision 5): one ordered list of subsystems, checked once in `createBuild`. If two subsystems, or a subsystem and core, register the same kind,
// function, generator or CSS property, that is an error naming both. Core is a pseudo-subsystem (`key: "core"`) in the same owners map, built from its own hook-shaped
// record (`core-registry.ts`). Short names are NOT checked here: they are shared on purpose (spec 72, Q421; `text-` serves colour, size and alignment), so a clash is the
// utilities' per-name rule (M1.T3.S9), not a registration error.
import { CORE_CATALOGUE, CORE_FUNCTIONS, CORE_GENERATORS } from "./core-registry.js";
import { BASE_KINDS } from "./kinds.js";
import type { Subsystem } from "./subsystem.js";

export const CORE_OWNER = "core";

/** Core as a subsystem: its base kinds, functions, generators and base catalogue, in the shape of any other. */
export const CORE_SUBSYSTEM: Subsystem = {
  key: CORE_OWNER,
  schema: {},
  kinds: BASE_KINDS,
  functions: CORE_FUNCTIONS,
  generators: CORE_GENERATORS,
  catalogue: CORE_CATALOGUE as Subsystem["catalogue"],
};

/** `borderRadius` and `border-radius` are one CSS property. */
const kebab = (p: string): string => p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

type Namespace = "kind" | "function" | "generator" | "property";

function registrations(sub: Subsystem): [Namespace, string][] {
  const out: [Namespace, string][] = [];
  for (const k of Object.keys(sub.kinds ?? {})) out.push(["kind", k]);
  for (const k of Object.keys(sub.functions ?? {})) out.push(["function", k]);
  for (const k of Object.keys(sub.generators ?? {})) out.push(["generator", k]);
  for (const prop of Object.keys(sub.catalogue ?? {})) out.push(["property", kebab(prop)]);
  return out;
}

/** Throws when two owners register the same name in one namespace; the message names both. A repeat inside one owner is its own table's, not a clash between two. */
export function checkRegistry(subsystems: readonly Subsystem[]): void {
  const owners = new Map<string, string>();
  const keys = new Set<string>();
  for (const sub of [CORE_SUBSYSTEM, ...subsystems]) {
    if (keys.has(sub.key)) throw new Error(`registry: two subsystems share the key "${sub.key}"`);
    keys.add(sub.key);
    const own = new Set<string>();
    for (const [ns, name] of registrations(sub)) {
      const id = `${ns}\0${name}`;
      const other = owners.get(id);
      if (other !== undefined && other !== sub.key) throw new Error(`registry: ${ns} "${name}" is registered by both ${other} and ${sub.key}; each ${ns} has one owner`);
      if (own.has(id) && other === sub.key) continue; // two spellings of one property in one catalogue: one owner
      own.add(id);
      owners.set(id, sub.key);
    }
  }
}

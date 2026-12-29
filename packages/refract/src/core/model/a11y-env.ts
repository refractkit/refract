// Which environment conditions are the env layer's (ADR 0004 decision 7): the visitor's accessibility settings. `print` and `dir` are ordinary conditions, sorted in their band.
import type { Condition } from "./types.js";

/**
 * Whether a rule of this condition sits in the env layer (`refract.env.*`), after every band: its `env` holds an accessibility setting (`reduced-motion`, `motion-safe`, `forced-colors`,
 * `more-contrast`). A utility's or a part's `band` does not say it, so a printer asks here. @experimental
 */
export const isA11yEnv = (condition: Pick<Condition, "env">): boolean => (condition.env ?? []).some((e) => /^(reduced-motion|motion-safe|forced-colors|more-contrast)$/.test(e as string));

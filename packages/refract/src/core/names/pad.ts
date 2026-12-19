// The padding property's name (ADR 0003 decision 4): core's helper on the `core` an adapter is handed (`core.padName`). It is public through `Core`, but not among the naming functions `./adapter` exports.
import { kebab } from "./kebab.js";
import type { NameOptions } from "./index.js";

/** `--<prefix>-_pad-<mode>-<k>`, the mode kebab, an empty prefix leaving it out (`--df-_pad-size-1`). */
export const padName = (mode: string, k: number, o: NameOptions = {}): string => `--${[o.prefix, "_pad", kebab(mode), String(k)].filter((x) => x !== undefined && x !== "").join("-")}`;

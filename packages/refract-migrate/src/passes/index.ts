import { carry } from "./carry.js";
import { domains } from "./domains.js";
import { values } from "./values.js";
import type { Pass } from "../types.js";

export { carry, domains, values };
export { paletteRenames, renamesOf } from "./values-colour.js";
export { TOKEN_DOMAINS } from "./domains.js";
/** The passes in order; `carry` is last, always (it takes what none of the others claimed). 216b and 217 add theirs before it. */
export const PASSES: readonly Pass[] = [values, domains, carry];

import { carry } from "./carry.js";
import { domains } from "./domains.js";
import type { Pass } from "../types.js";

export { carry, domains };
export { TOKEN_DOMAINS } from "./domains.js";
/** The passes in order; `carry` is last, always (it takes what none of the others claimed). 215b, 216 and 217 add theirs before it. */
export const PASSES: readonly Pass[] = [domains, carry];

import { carry } from "./carry.js";
import { components } from "./components.js";
import { domains } from "./domains.js";
import { externals } from "./externals.js";
import { media } from "./media.js";
import { references } from "./references.js";
import { structures } from "./structures.js";
import { values } from "./values.js";
import type { Pass } from "../types.js";

export { carry, components, domains, externals, media, references, structures, values };
export { paletteRenames, renamesOf } from "./values-colour.js";
export { TOKEN_DOMAINS } from "./domains.js";
/** The passes in order; `carry` is last, always (it takes what none of the others claimed). `references` finishes after it. `components` reads the tokens `values` and `domains` wrote; `media` reads what `components` wrote. */
export const PASSES: readonly Pass[] = [values, structures, domains, externals, components, media, carry, references];

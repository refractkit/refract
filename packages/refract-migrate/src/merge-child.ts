// A child theme over its parent, as far as the class names need it: objects merge, a `null` removes, a list replaces; `utilities.keep` and `utilities.mixins` add to the parent's.
import { isObj } from "./path.js";
import type { Dict } from "./types.js";

export function mergeChild(parent: Dict, child: Dict, path = ""): Dict {
  const out: Dict = { ...parent };
  for (const [k, v] of Object.entries(child)) {
    const at = path === "" ? k : `${path}.${k}`;
    const was = out[k];
    if (v === null) delete out[k];
    else if (isObj(v) && isObj(was)) out[k] = mergeChild(was, v, at);
    else if ((at === "utilities.keep" || at === "utilities.mixins") && Array.isArray(v) && Array.isArray(was)) out[k] = [...new Set([...(was as unknown[]), ...(v as unknown[])])];
    else out[k] = v;
  }
  return out;
}

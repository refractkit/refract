import type { AnyNode } from "./builder.js";

/**
 * The grammar keys valid at a position (A0002.4: a name may not equal one). An object's `props` keys; a choice's
 * union over its branches; a def resolves. A map (`rec`) has no grammar keys of its own; its free keys are names.
 * Value-form keys (`ref`, …) are included while they are grammar keys of a branch.
 */
export function keysAt(node: AnyNode): ReadonlySet<string> {
  const out = new Set<string>();
  const seen = new Set<AnyNode>();
  const walk = (n: AnyNode): void => {
    switch (n.tag) {
      case "def": {
        const inner = n.get();
        if (!seen.has(inner)) {
          seen.add(inner);
          walk(inner);
        }
        break;
      }
      case "choice":
        for (const [, b] of n.cases) walk(b);
        break;
      case "obj":
        for (const k of Object.keys(n.props)) out.add(k);
        break;
      default:
        break;
    }
  };
  walk(node);
  return out;
}

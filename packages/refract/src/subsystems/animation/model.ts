// What the model does with an animation (ADR 0008 d3, the animation kind, Q391; step 108b): an animation that leaves out its `duration` or `timingFunction` reads the `duration` and `easing`
// groups' own value (their `base`), so the model holds the reference and every output reads one value (Q686). No duration base is an error; no easing base writes no timing function.
import { message } from "../../core/messages/make.js";
import type { Expr, Token } from "../../core/model/types.js";
import type { HookContext, Slice } from "../../core/subsystem.js";

/**
 * The animation with its defaults filled in (Q686): a missing `duration` reads `animation.duration` (the group's own value), an error `value.animation-default-missing` when the group has
 * no base; a missing `timingFunction` reads `animation.easing` when it has a base, else none is written and none prints (CSS's `ease`).
 */
function withDefaults(e: Expr, has: ReadonlySet<string>, missingDuration: () => void): Expr {
  if (e.kind !== "struct" || e.valueKind !== "animation") return e;
  let changed = false;
  const layers = e.layers.map((layer) => {
    const out: Record<string, Expr> = { ...layer };
    if (layer["duration"] === undefined) {
      if (has.has("animation.duration")) out["duration"] = { kind: "ref", path: "animation.duration" };
      else missingDuration();
    }
    if (layer["timingFunction"] === undefined && has.has("animation.easing")) out["timingFunction"] = { kind: "ref", path: "animation.easing" };
    if (out["duration"] !== layer["duration"] || out["timingFunction"] !== layer["timingFunction"]) changed = true;
    return out;
  });
  return changed ? { ...e, layers } : e;
}

/** The default walk, then each animation's defaults (its value and its cells). */
export function animationTokens(slice: Slice, context: HookContext): readonly Token[] {
  const walked = context.walk(slice);
  const has = new Set(walked.map((t) => t.path));
  return walked.map((t) => {
    if (t.kind !== "animation") return t;
    let reported = false;
    const missingDuration = (): void => {
      if (reported) return;
      reported = true;
      context.report(
        message(
          "value.animation-default-missing",
          t.source ?? t.path,
          `${t.path} has no duration, and animation.duration has no base to default to`,
          "write a duration on the animation (duration: 200), or give animation.duration a base (animation: { duration: { base: 200 } })",
        ),
      );
    };
    const value = withDefaults(t.value, has, missingDuration);
    const overrides = t.overrides.map((o) => {
      const v = withDefaults(o.value, has, missingDuration);
      return v === o.value ? o : { ...o, value: v };
    });
    return value === t.value && overrides.every((o, i) => o === t.overrides[i]) ? t : { ...t, value, overrides };
  });
}

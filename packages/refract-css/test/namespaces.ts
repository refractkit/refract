// ADR 0010 decision 6 (Q1013): the variable namespaces of the six subsystems, spelled out for tests that stand in for the build's `core.variableName`.

export const NAMESPACES: Record<string, string> = {
  colors: "color", "typography.fontFamily": "font", "typography.fontSize": "text", "typography.fontWeight": "font-weight", "typography.lineHeight": "leading", "typography.letterSpacing": "tracking",
  "typography.textTransform": "text-transform", "layout.spacing": "spacing", "layout.gutters": "gutter", "layout.sizes": "sizes", "layout.aspectRatio": "aspect", "borders.width": "border-width",
  "borders.radius": "radius", "borders.offset": "outline-offset", "borders.style": "border-style", "effects.shadow": "shadow", "effects.opacity": "opacity", "effects.blur": "blur", "effects.zIndex": "z",
  "effects.gradient": "gradient", "animation.duration": "duration", "animation.delay": "delay", "animation.easing": "ease", "animation.animations": "animate", "animation.keyframes": "animate", "animation.transitions": "transition",
};
/** What the build's `core.variableName` is: the table bound, a call's own `namespaces` winning (an `external` name passes `{}`). */
const kebab = (x: string): string => x.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
/** `--<prefix>-<namespace>-<rest>`: the longest slot key that is the path or a dot-prefix of it, as core's `variableName` spells it. */
const variableName = (path: string, o: { prefix?: string; namespaces?: Record<string, string> }): string => {
  const table = o.namespaces ?? {};
  const slot = Object.keys(table).filter((k) => path === k || path.startsWith(`${k}.`)).sort((a, b) => b.length - a.length)[0];
  const parts = slot === undefined ? path.split(".").map(kebab) : [table[slot]!, ...path.slice(slot.length + 1).split(".").filter(Boolean).map(kebab)];
  return `--${[o.prefix, ...parts].filter((x) => x !== undefined && x !== "").join("-")}`;
};
export const boundVariableName = (p: string, o: { prefix?: string; namespaces?: Record<string, string> } = {}): string => variableName(p, { namespaces: NAMESPACES, ...o });

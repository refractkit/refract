// M1.T5.S8: a part rule's declaration lines, with its mode-dependent declarations as generated variables (ADR 0003 decision 5): `--_<prefix>-<component>-<part>-<property>[-<condition>]: <toggle
// expression>` declared where the declaration sits, then `<property>: var(--_…)`. The rule's selector is `printPartRule`'s; writing rules into layer files is T6's.
import { cssPropertyName } from "./css-names.js";
import { componentVarName, mixinVarName, partVarName } from "@theme-registry/refract/adapter";
import type { Core, Declaration, Rule, ThemeModel, Varying } from "@theme-registry/refract/adapter";
import { exprText } from "./expression.js";
import type { Names } from "./expression.js";
import { toggleExpression } from "./tokens.js";
import type { ModeRef } from "./tokens.js";

/** The properties a floor needs prefixed (Chrome and Edge 125, Safari 18, Firefox 128; Q1001), by the prefix. The list is what Lightning CSS 1.32 adds at those targets for the properties a theme can set (`user-select` for Safari, `print-color-adjust` and `box-decoration-break` for Chrome/Safari, `text-size-adjust` for Firefox); the allow-list test flags a property from this table printed without its prefixed twin. */
export const PREFIXED: Readonly<Record<string, string>> = { "user-select": "-webkit-", "print-color-adjust": "-webkit-", "box-decoration-break": "-webkit-", "text-size-adjust": "-moz-" };
/** A property's lines: the prefixed twin first (the unprefixed one wins where both are known), then the property. */
const withPrefix = (property: string, value: string): string[] => {
  const prefix = PREFIXED[property];
  return prefix === undefined ? [`${property}: ${value};`] : [`${prefix}${property}: ${value};`, `${property}: ${value};`];
};

/** A declaration's printed property: a component variable (`--components.card.pad`) by `componentVarName`, a mixin's (`--components.mixins.box.line`) by `mixinVarName`, a CSS property in kebab case, a vendor prefix with its leading dash (`WebkitLineClamp` is `-webkit-line-clamp`). */
function propertyText(property: string, component: string, prefix: string): string {
  if (!property.startsWith("--")) return cssPropertyName(property);
  const p = property.slice(2).split(".");
  return p[1] === "mixins" ? mixinVarName(p[2]!, p.slice(3).join("."), { prefix }) : componentVarName(component, p.slice(2).join("."), { prefix });
}
/** The name segment of a varying property (core's `varyingName`): a CSS property as written, a component variable's name, a mixin variable as `<mixin>-<name>`. */
const nameOf = (property: string): string => {
  if (!property.startsWith("--")) return property;
  const p = property.slice(2).split(".");
  return p[1] === "mixins" ? `${p[2]}-${p.slice(3).join("-")}` : p.slice(2).join("-");
};

/** The lines of a part rule or a global element's (no indentation), the varying pairs at their places. */
export function partDeclarations(rule: Rule, model: ThemeModel, core: Core, n: Names): string[] {
  const component = rule.owner.kind === "global" ? "" : rule.owner.path.replace(/^components\./, "");
  const part = rule.part ?? "root";
  const prefix = n.prefix;
  const line = (d: Declaration): string[] => withPrefix(propertyText(d.property, component, prefix), exprText(d.value, n));
  // a global element's variable is named by the hash of its selector (`--_<prefix>-g-<hash>-<property>`, C27); `g` is a reserved component name, so it cannot meet a part's
  const name = (v: Varying, suffix: string): string => v.hash !== undefined ? partVarName("g", v.hash, nameOf(v.property), { prefix, ...(suffix !== "" && { condition: suffix }) }) : partVarName(component, part, nameOf(v.property), { prefix, ...(suffix !== "" && { condition: suffix }) });
  const pair = (v: Varying): string[] => {
    const modes: ModeRef[] = v.modes.map((m) => ({ name: m, info: model.context.modes[m]! }));
    const expression = toggleExpression(core, prefix, modes, {}, (combo) => {
      const leaf = core.varyingAt(v, combo);
      // an unlisted leaf is `initial`: the variable is then guaranteed-invalid there, and the declaration's own fallback `revert-layer` applies (Q890; a bare `revert-layer` in the variable never reaches the property)
      return leaf.kind === "value" ? exprText(leaf.value, n) : leaf.kind === "fallback" ? `var(${name(v, leaf.suffix)})` : "initial";
    });
    const variable = name(v, v.suffix);
    return [`${variable}: ${expression};`, ...withPrefix(propertyText(v.property, component, prefix), `var(${variable}${v.unlisted ? ", revert-layer" : ""})`)];
  };
  const out: string[] = [];
  const varying = rule.varying ?? [];
  rule.declarations.forEach((d, i) => {
    for (const v of varying) if (v.at === i) out.push(...pair(v));
    out.push(...line(d));
  });
  for (const v of varying) if (v.at >= rule.declarations.length) out.push(...pair(v));
  return out;
}

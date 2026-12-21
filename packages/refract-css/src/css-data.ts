// `css-data.json` (ADR 0006 decision 3, "Editor data"; Q1048): VS Code's CSS custom data, format 1.1. One `properties` entry per custom property the instance printed (so a trimmed token is not listed), in the order the
// sheet prints them. The description comes from the model's resolved values, not from the declaration text (a mode's declaration is a toggle expression): the token's `$description`, its path (and the alias it points to,
// chased to the end), its value at the defaults, then one line per mode value or island that changes the value, each at the other modes' defaults.
import type { Core, ModeInfo, ThemeModel, ValueEntry } from "@theme-registry/refract/adapter";
import { exprText } from "./expression.js";
import type { Names } from "./expression.js";
import { oneLine } from "./emit.js";
import { declarationValue, nameFormOf, seedUnitOf } from "./tokens.js";
import type { Block } from "./tokens.js";

/** A value as inline markdown code: a backtick inside it takes a longer fence. */
const code = (v: string): string => (v.includes("`") ? `\`\` ${v} \`\`` : `\`${v}\``);

type Mode = string | boolean;
const valuesOf = (info: ModeInfo): Mode[] => (info.kind === "values" ? [info.default, ...info.values.filter((v) => v !== info.default)] : [false, true]);
/** The label of a mode value: `theme dark`, `density sm`; an on/off mode is `dense on` or `dense off`. */
const labelOf = (mode: string, value: Mode): string => `${mode} ${typeof value === "string" ? value : value ? "on" : "off"}`;

export function cssDataFile(model: ThemeModel, core: Core, prefix: string, rootSize: number, block: Block, min: boolean): string {
  /** What the sheet prints a token's value as, from the model's resolved value, whatever the form (a reference prints as the value it resolves to). Undefined when core cannot know the value. */
  const namesOf = (m: ThemeModel): Names => ({ core, prefix, rootSize, seedUnit: (p) => seedUnitOf(m, core, p), nameForm: nameFormOf(core.values(m)), ...(m.context.external !== undefined && { externalPrefix: m.context.external.prefix }) });
  const resolved = (e: ValueEntry | undefined, n: Names): string | undefined => {
    if (e?.value === undefined) return undefined;
    try {
      return oneLine(declarationValue({ ...e, print: "resolved", derivation: undefined, fields: undefined } as ValueEntry, n));
    } catch {
      return undefined;
    }
  };
  const n = namesOf(model);
  const byPath = new Map(core.values(model).map((e) => [e.path, e] as const));
  const tokenOf = new Map(model.tokens.map((t) => [t.path, t] as const));
  const modes = Object.entries(model.context.modes).sort((a, b) => a[1].order - b[1].order);
  const islands = (model.scopes ?? []).filter((s) => s.model !== undefined && s.changed.length > 0).map((s) => ({ name: s.name, changed: new Set(s.changed), model: s.model!, names: namesOf(s.model!), values: new Map(core.values(s.model!).map((e) => [e.path, e] as const)) }));

  const properties: { name: string; description: { kind: "markdown"; value: string } }[] = [];
  for (const path of block.decls.keys()) {
    const name = core.variableName(path, { prefix });
    const e = byPath.get(path);
    if (e === undefined || name.startsWith(`--${prefix}-_`)) continue;
    const lines: string[] = [];
    if (e.description !== undefined && e.description !== "") lines.push(e.description);
    // the path, and the token an alias points to, chased to the end
    const chain: string[] = [];
    for (let at = e.alias; at !== undefined && !chain.includes(at) && chain.length < 32; at = byPath.get(at)?.alias) chain.push(at);
    lines.push([code(path), ...(chain.length > 0 ? [code(chain[chain.length - 1]!)] : [])].join(" → "));
    const base = resolved(e, n);
    // a live derivation: its formula as printed, then the value at the defaults
    const formula = e.alias === undefined && e.print === "expression" && e.derivation !== undefined && e.derivation.kind !== "struct" ? oneLine(exprText(e.derivation, n)) : undefined;
    if (formula !== undefined) lines.push(`default: ${code(formula)}${base === undefined ? "" : ` = ${code(base)}`}`);
    else if (base !== undefined) lines.push(`default: ${code(base)}`);
    // one line per mode value that changes the value at the other modes' defaults
    const t = tokenOf.get(path);
    const reads = new Set([...(t?.vary ?? []), ...(t?.dep ?? [])]);
    for (const [mode, info] of modes)
      if (reads.has(mode))
        for (const value of valuesOf(info)) {
          if (value === (info.kind === "values" ? info.default : false)) continue;
          const v = resolved(core.entryAt(model, path, { [mode]: value }), n);
          if (v !== undefined && v !== base) lines.push(`${labelOf(mode, value)}: ${code(v)}`);
        }
    for (const island of islands) {
      if (!island.changed.has(path)) continue;
      const v = resolved(island.values.get(path), island.names);
      if (v !== undefined && v !== base) lines.push(`island ${island.name}: ${code(v)}`);
    }
    properties.push({ name, description: { kind: "markdown", value: lines.join("\n\n") } });
  }
  return `${JSON.stringify({ version: 1.1, properties }, null, min ? undefined : 2)}\n`;
}

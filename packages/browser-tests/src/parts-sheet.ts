// TEST-ONLY, replaced by M1.T6.S5's printer. Limits: no mixins (a rule holding `use` throws), no instances, no scopes, the anchor form only (the `.<prefix>-<component>-<part>` selectors `printPartRule` writes). refract-css does not print
// component rules into the sheet yet, so the component fixtures (M1.T5.S11) print the model's part rules here, from the two functions the printer will use (`printPartRule` for the selectors, `partDeclarations` for the lines).
// The oracle stays the model (`resolve`), never this text.
// Layers (ADR 0007 decision 6, C38): a rule sits in `refract.<band>.parts`; a rule holding an `env` condition sits in `refract.env.parts`. The layers are already named by the sheet's layer statement, so appending
// `@layer <name> { ... }` blocks after the sheet does not reorder them; inside a layer the rules print in `Rule.order`.
import type { Rule } from "@theme-registry/refract/adapter";
import { resolve } from "@theme-registry/refract/query";
import type { PartContext } from "@theme-registry/refract/query";
import type { Page } from "playwright-core";
import { partDeclarations } from "../../refract-css/src/parts.ts";
import { containerRules, printPartRule } from "../../refract-css/src/selectors.ts";
import type { Sheet } from "./fixture.ts";

const layerOf = (r: Rule): string => (r.condition.env !== undefined && r.condition.env.length > 0 ? "refract.env.parts" : `refract.${r.band}.parts`);

/** The part rules of the model as CSS: one `@layer` block per layer, rules in `Rule.order`; a rule whose selector the printer cannot print (it holds `mode`, which prints through variables) is left out. */
export function partsSheet(sheet: Sheet): string {
  const { model, core, prefix } = sheet;
  const byLayer = new Map<string, string[]>();
  const rules = model.rules.filter((r) => r.owner.kind === "part").sort((a, b) => a.order - b.order);
  for (const r of rules) {
    if (r.use !== undefined && r.use.length > 0) throw new Error(`parts-sheet.ts prints no mixins: ${r.source} uses ${r.use.join(", ")}`);
    const lines = partDeclarations(r, model, core, { core, prefix, rootSize: model.context.rootSize });
    if (lines.length === 0) continue;
    const printed = printPartRule(r, model.context, prefix);
    if (printed === undefined) throw new Error(`printPartRule printed nothing for ${r.source} (a rule this helper cannot place; it is not a mode carrier)`);
    for (const p of printed) {
      const body = `${p.selector} {\n${lines.map((l) => `  ${l}`).join("\n")}\n}`;
      const wrapped = [...p.wrappers].reverse().reduce((inner, w) => `${w} {\n${inner}\n}`, body);
      const name = layerOf(r);
      byLayer.set(name, [...(byLayer.get(name) ?? []), wrapped]);
    }
  }
  // the containers: the declaration on each establishing part and the `-cq-` anchor class (M1.T5.S14; T6.S5's printer must emit these too)
  for (const c of model.context.containers) for (const r of containerRules(c, prefix)) byLayer.set("refract.base.parts", [...(byLayer.get("refract.base.parts") ?? []), `${r.selector} {\n  ${r.declaration};\n}`]);
  return [...byLayer].map(([name, list]) => `@layer ${name} {\n${list.join("\n")}\n}`).join("\n");
}

// ---- the oracle: the model's answer for a part in a context, as the strings an engine computes

/** The model's computed value of `props` (camelCase longhands) on `part` in `context`, as computed-style text (px). A property the part does not set takes `baseline` (what an unstyled element computes). */
export function wanted(sheet: Sheet, part: string, context: PartContext, props: readonly string[], baseline: Record<string, string>): Record<string, string> {
  const parts = new Set(sheet.model.rules.filter((r) => r.owner.kind === "part").map((r) => `${r.owner.path.replace(/^components\./, "")}.${r.part ?? "root"}`));
  if (!parts.has(part)) throw new Error(`wanted(): no part ${part} in the model (parts: ${[...parts].join(", ")})`);
  const got = new Map(resolve(sheet.model, part, context).map((r) => [r.property, r.value as { kind: string; value: number; unit?: string }]));
  return Object.fromEntries(
    props.map((p) => {
      const v = got.get(p);
      if (v === undefined) return [p, baseline[p]!];
      if (v.kind !== "length" || (v.unit !== "px" && v.unit !== "rem")) throw new Error(`${part} ${p}: the oracle compares px lengths, the model has ${JSON.stringify(v)}`);
      return [p, `${v.unit === "rem" ? v.value * sheet.model.context.rootSize : v.value}px`];
    }),
  );
}

/** What the page computes: for each element `[data-id="..."]`, the computed value of each property (camelCase). */
export function readAll(page: Page, ids: readonly string[], props: readonly string[]): Promise<Record<string, Record<string, string>>> {
  return page.evaluate(
    ([is, ps]) =>
      Object.fromEntries(
        (is as string[]).map((id) => {
          const s = getComputedStyle(document.querySelector(`[data-id="${id}"]`)!) as unknown as Record<string, string>;
          return [id, Object.fromEntries((ps as string[]).map((p) => [p, s[p]!]))];
        }),
      ),
    [ids, props] as const,
  );
}

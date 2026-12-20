// The part oracle: the model's answer for a part in a context (`resolve`), as the strings an engine computes, and the page reader. The part rules themselves come from refract-css's real printer (the sheet's own `theme.css`, M1.T6.S5);
// the test-only part printer that stood here (M1.T5.S11) is gone. The oracle stays the model, never the printed text.
import { resolve } from "@theme-registry/refract/query";
import type { PartContext } from "@theme-registry/refract/query";
import type { Page } from "playwright-core";
import type { Sheet } from "./fixture.ts";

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

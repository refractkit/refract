// Sections: the page of nested elements the correctness fixtures read (M1.T4.S11). A section is a chain of elements, outer to inner, each carrying mode attributes; a page is the OS (colour scheme, contrast) and the attributes of the root.
// The oracle is the model: the modes in force on the innermost element (the nearest attribute of each mode, else the binding that holds at the root, else the default) give a combination, and `core.entryAt(model, path, combination)` the value.
// Nothing here reads the printed sheet back.
import type { Core, EntryValue, ThemeModel } from "@refractkit/core/adapter";
import type { Page } from "playwright-core";
import type { Sheet } from "./fixture.ts";

/** Mode name to an attribute value: a value name, or for an on/off mode `""` (on) and `"false"` (off); `null` removes the attribute. */
export type Attrs = Record<string, string | null>;
export interface Section {
  name: string;
  /** The elements, outer to inner, with the attributes each carries. An empty chain is one bare element. */
  chain: Attrs[];
}
export interface Os {
  scheme: "light" | "dark";
  contrast: "no-preference" | "more";
}
export type Combo = Record<string, string | boolean>;

/** The modes in force on the innermost element of `section` on a page whose root carries `html` under `os`. */
export function inForce(sheet: Sheet, os: Os, html: Attrs, chain: readonly Attrs[]): Combo {
  const out: Combo = {};
  for (const [mode, info] of Object.entries(sheet.model.context.modes)) {
    const levels = [...chain].reverse().concat([html]);
    const nearest = levels.map((l) => l[mode]).find((v) => v !== undefined && v !== null);
    const holds = (b: { feature: string; value: string }): boolean => {
      if (b.feature === "prefers-color-scheme") return b.value === os.scheme;
      if (b.feature === "prefers-contrast") return b.value === os.contrast;
      throw new Error(`the oracle does not know the bind feature ${b.feature}: add it to inForce and to the OS the pages emulate`);
    };
    if (info.kind === "onOff") {
      // on by an attribute (not "false"), else on while a bound query holds and no attribute is set, else off (Q858)
      out[mode] = nearest !== undefined ? nearest !== "false" : info.bind !== undefined && holds(info.bind);
      continue;
    }
    if (nearest !== undefined) {
      out[mode] = nearest as string;
      continue;
    }
    // no attribute anywhere above: the binding that holds at the root (the later of two matching values wins), else the default
    let value = info.default;
    for (const v of info.values) {
      const b = info.bind?.[v];
      if (b === undefined) continue;
      if (holds(b)) value = v;
    }
    out[mode] = value;
  }
  return out;
}

const attrName = (sheet: Sheet, mode: string): string => sheet.core.modeAttributeName(mode, { prefix: sheet.prefix });

/** The markup of the sections: one subtree per section, the innermost element `<i data-sec="name">` (the probe); the elements of the chain are `data-lvl="name:index"`. */
export function markup(sheet: Sheet, sections: readonly Section[]): string {
  const open = (a: Attrs, name: string, i: number): string => `<div data-lvl="${name}:${i}" ${Object.entries(a).filter(([, v]) => v !== null).map(([m, v]) => `${attrName(sheet, m)}="${v}"`).join(" ")}>`;
  return sections.map((s) => `${s.chain.map((a, i) => open(a, s.name, i)).join("")}<i data-sec="${s.name}"></i>${"</div>".repeat(s.chain.length)}`).join("");
}

/** Sets the root's attributes (and removes the other modes' ones). */
export function setRoot(page: Page, sheet: Sheet, html: Attrs): Promise<void> {
  const names = Object.keys(sheet.model.context.modes).map((m) => [m, attrName(sheet, m)] as const);
  return page.evaluate(([n, a]) => {
    for (const [m, attr] of n as readonly (readonly [string, string])[]) {
      const v = (a as Record<string, string | null>)[m];
      if (v === undefined || v === null) document.documentElement.removeAttribute(attr);
      else document.documentElement.setAttribute(attr, v);
    }
  }, [names, html] as const);
}

export interface Probe {
  path: string;
  variable: string;
}
/** Every colour token of the model. */
export function colourProbes(sheet: Sheet): Probe[] {
  // a colour the model holds no value for (a `color-mix()` join, which is a source like `{ var }`, ADR 0003 decision 4) has no oracle here
  return sheet.core.values(sheet.model).filter((e) => e.kind === "color" && (e as { value?: unknown }).value !== undefined).map((e) => ({ path: e.path, variable: sheet.core.variableName(e.path, { prefix: sheet.prefix }) }));
}
const colourLiteral = (v: EntryValue, core: Core): string => core.spell(v, "oklch");

/** The tokens whose computed value in the engine differs from the model's, on every section of the page, as readable lines. `scheme` also reads the used `color-scheme` (`Canvas`) against the scheme the theme mode maps the value in force to. */
export async function mismatches(page: Page, sheet: Sheet, sections: readonly Section[], probes: readonly Probe[], os: Os, html: Attrs, label: string): Promise<{ bad: string[]; checks: number }> {
  const themeMode = Object.entries(sheet.model.context.modes).find(([, i]) => i.kind === "values" && i.scheme !== undefined);
  const rows = sections.map((s) => {
    const combo = inForce(sheet, os, html, s.chain);
    const want = probes.map((p) => [p.variable, colourLiteral(sheet.core.entryAt(sheet.model, p.path, combo)!.value!, sheet.core)] as const);
    const scheme = themeMode === undefined ? null : (themeMode[1] as { scheme: Record<string, string> }).scheme[combo[themeMode[0]] as string]!;
    return { sec: s.name, want, scheme, combo };
  });
  const out = await page.evaluate((rs) => {
    const bad: string[] = [];
    let checks = 0;
    const ref = document.createElement("div");
    document.body.appendChild(ref);
    const canvas = (scheme: string): string => {
      const e = document.createElement("div");
      e.style.setProperty("color-scheme", scheme);
      e.style.setProperty("background-color", "Canvas");
      document.body.appendChild(e);
      const c = getComputedStyle(e).getPropertyValue("background-color");
      e.remove();
      return c;
    };
    const canvases = { light: canvas("light"), dark: canvas("dark") } as Record<string, string>;
    for (const r of rs as { sec: string; want: [string, string][]; scheme: string | null; combo: unknown }[]) {
      const el = document.querySelector(`[data-sec="${r.sec}"]`) as HTMLElement;
      for (const [variable, lit] of r.want) {
        el.style.setProperty("background-color", `var(${variable})`);
        ref.style.setProperty("background-color", lit);
        // the engine must take the build's literal: one it drops would read as the initial value on both sides
        const taken = ref.style.getPropertyValue("background-color") !== "";
        const a = getComputedStyle(el).getPropertyValue("background-color");
        const b = getComputedStyle(ref).getPropertyValue("background-color");
        el.style.removeProperty("background-color");
        ref.style.removeProperty("background-color");
        checks++;
        if (!taken) bad.push(`${r.sec} ${variable}: the engine did not accept the build's literal ${lit}`);
        else if (a !== b) bad.push(`${r.sec} ${variable}: engine ${a} vs build ${b} (modes ${JSON.stringify(r.combo)})`);
      }
      if (r.scheme !== null) {
        el.style.setProperty("background-color", "Canvas");
        const used = getComputedStyle(el).getPropertyValue("background-color");
        el.style.removeProperty("background-color");
        checks++;
        if (used !== canvases[r.scheme]) bad.push(`${r.sec} color-scheme: the section reads ${used}, the ${r.scheme} canvas is ${canvases[r.scheme]} (modes ${JSON.stringify(r.combo)})`);
      }
    }
    ref.remove();
    return { bad, checks };
  }, rows);
  return { bad: out.bad.map((b) => `${label}: ${b}`), checks: out.checks };
}

/** The part of a combination a model has the modes of: a theme with no brands has no `brand` mode, and `core.entryAt` throws on a mode the theme does not have. */
export const modesIn = (model: ThemeModel, combo: Readonly<Record<string, string | boolean>>): Record<string, string | boolean> =>
  Object.fromEntries(Object.entries(combo).filter(([mode]) => model.context.modes[mode] !== undefined));

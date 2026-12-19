// 130b item 3: the three-engine check on the decided sheet. For the worked example, every mode value set on the root, on one nested element and in the pairs of modes reads the build's resolved values: every colour token, and every token
// of each other kind the theme has. The expected value is `core.entryAt(model, path, combo)`, never read back from the sheet; the engine computes the probe property through `var(--token)`, the expectation through the literal.
import { describe, expect, it } from "vitest";
import type { Core, EntryValue } from "@theme-registry/refract/adapter";
import { ENGINES, withPage } from "../src/index.ts";
import type { Page } from "../src/index.ts";
import { pageOf, valueModes, worked } from "../src/worked.ts";
import type { Worked } from "../src/worked.ts";

type Combo = Record<string, string>;
interface Probe {
  path: string;
  variable: string;
  prop: string;
  kind: string;
}

/** The CSS property each kind is read through: the engine's computed value of `var(--token)` there, against the build's literal in the same property. */
const PROP: Record<string, string> = { color: "background-color", length: "padding-left", fontFamily: "font-family", fontWeight: "font-weight", lineHeight: "line-height", opacity: "opacity", shadow: "box-shadow", time: "animation-duration", easing: "animation-timing-function" };

const num = (v: unknown): string => String((v as { value: number }).value);
/** A resolved value as CSS text (the kinds of the worked example). */
function literal(v: EntryValue, core: Core): string {
  const x = v as { kind: string; value: unknown; unit?: string };
  switch (x.kind) {
    case "color": return core.spell(v, "oklch");
    case "length": case "time": return `${x.value as number}${x.unit}`;
    case "number": case "string": case "easing": return String(x.value);
    case "shadow": return (x.value as Record<string, EntryValue>[]).map((l) => `${l["inset"] && (l["inset"] as { value: unknown }).value === true ? "inset " : ""}${num(l["offsetX"])}px ${num(l["offsetY"])}px ${num(l["blur"])}px${l["spread"] ? ` ${num(l["spread"])}px` : ""} ${core.spell(l["color"]!, "oklch")}`).join(", ");
    default: throw new Error(`no literal for ${x.kind}`);
  }
}

/** The sample: every colour token, and the first token of each other kind plus every one the theme varies by a mode (those are where a wrong block would show). */
function sample(w: Worked): Probe[] {
  const entries = w.core.values(w.model);
  const varying = new Set(w.model.tokens.filter((t) => (t.vary ?? []).length > 0).map((t) => t.path));
  const seen = new Set<string>();
  const out: Probe[] = [];
  for (const e of entries) {
    const kind = e.kind as string;
    if (PROP[kind] === undefined) continue;
    const take = kind === "color" || !seen.has(kind) || varying.has(e.path);
    seen.add(kind);
    if (take) out.push({ path: e.path, variable: w.core.variableName(e.path, { prefix: w.prefix }), prop: PROP[kind]!, kind });
  }
  return out;
}

/** The expected literal per probe under a combination of modes, and the page's mismatches: the engine's computed `prop` of `var(--token)` on `target`, against the same property set to the literal on a reference element. */
async function mismatches(page: Page, w: Worked, probes: Probe[], target: string, combo: Combo): Promise<string[]> {
  const want = probes.map((p) => [p.variable, p.prop, literal(w.core.entryAt(w.model, p.path, combo)!.value!, w.core)] as const);
  return page.evaluate(([sel, rows]) => {
    const el = document.querySelector(sel as string) as HTMLElement;
    const ref = document.createElement("div");
    document.body.appendChild(ref);
    const bad: string[] = [];
    for (const [variable, prop, lit] of rows as readonly (readonly [string, string, string])[]) {
      el.style.setProperty(prop, `var(${variable})`);
      ref.style.setProperty(prop, lit);
      if (ref.style.getPropertyValue(prop) === "") bad.push(`${variable} ${prop}: the engine did not accept the build's literal ${lit}`);
      const a = getComputedStyle(el).getPropertyValue(prop), b = getComputedStyle(ref).getPropertyValue(prop);
      el.style.removeProperty(prop);
      ref.style.removeProperty(prop);
      if (a === "") bad.push(`${variable} ${prop}: the variable computes to nothing`);
      if (a !== b) bad.push(`${variable} ${prop}: engine ${a} vs build ${b}`);
    }
    ref.remove();
    return bad;
  }, [target, want] as const);
}

const attrOf = (w: Worked, mode: string): string => w.core.modeAttributeName(mode, { prefix: w.prefix });
const modesOf = valueModes;
const setOn = (page: Page, sel: string, attrs: Combo, w: Worked): Promise<void> => page.evaluate(([s, a, names]) => { const el = document.querySelector(s as string)!; for (const k of Object.keys(a as object)) el.setAttribute((names as Combo)[k]!, (a as Combo)[k]!); }, [sel, attrs, Object.fromEntries(Object.keys(attrs).map((k) => [k, attrOf(w, k)]))] as const);
const clear = (page: Page, w: Worked): Promise<void> => page.evaluate((names) => { for (const sel of ["html", "#wrap"]) for (const n of names as string[]) document.querySelector(sel)!.removeAttribute(n); }, modesOf(w.model).map(([m]) => attrOf(w, m)));

const BODY = `<div id="wrap"><div id="in">x</div></div><div id="out">y</div>`;
/** No transition on the probes: a reading must be the settled value (an inherited-property flip can start one in an engine). */
const NO_MOTION = "<style>*{transition:none!important}</style>";

describe("the sample", () => {
  it("holds every colour token and a token of every other kind the theme has", async () => {
    const w = await worked();
    const probes = sample(w);
    const kinds = new Set(probes.map((p) => p.kind));
    const colours = w.core.values(w.model).filter((e) => e.kind === "color").length;
    expect(probes.filter((p) => p.kind === "color")).toHaveLength(colours);
    expect(colours).toBeGreaterThan(80);
    for (const k of new Set(w.core.values(w.model).map((e) => e.kind as string))) expect(kinds.has(k), k).toBe(true);
  });
});

describe.each(ENGINES)("every mode value reads the build's resolved values, %s", (engine) => {
  it("each value of each mode on the root, then on one nested element (the element outside it stays at the defaults)", async () => {
    const w = await worked();
    const probes = sample(w);
    const bad: string[] = [];
    let checks = 0;
    await withPage(engine, pageOf(w.css, BODY, NO_MOTION), async (page) => {
      for (const [mode, info] of modesOf(w.model)) {
        for (const value of info.values) {
          await clear(page, w);
          await setOn(page, "html", { [mode]: value }, w);
          for (const target of ["#in", "#out"]) bad.push(...(await mismatches(page, w, probes, target, { [mode]: value })).map((m) => `root ${mode}=${value} ${target} ${m}`));
          await clear(page, w);
          await setOn(page, "#wrap", { [mode]: value }, w);
          bad.push(...(await mismatches(page, w, probes, "#in", { [mode]: value })).map((m) => `nested ${mode}=${value} #in ${m}`));
          bad.push(...(await mismatches(page, w, probes, "#out", {})).map((m) => `nested ${mode}=${value} #out ${m}`));
          checks += 4;
        }
      }
    }, { colorScheme: "light" });
    expect(checks).toBeGreaterThanOrEqual(16);
    expect(bad).toEqual([]);
  });
  it("two modes together: every pair of modes, every pair of values, on one element and nested in either order (any nesting gives the right result)", async () => {
    const w = await worked();
    const probes = sample(w);
    const bad: string[] = [];
    const modes = modesOf(w.model);
    let checks = 0, expected = 0;
    await withPage(engine, pageOf(w.css, BODY, NO_MOTION), async (page) => {
      for (let i = 0; i < modes.length; i++) {
        for (let j = i + 1; j < modes.length; j++) {
          const [a, b] = [modes[i]!, modes[j]!];
          expected += a[1].values.length * b[1].values.length * 3;
          for (const va of a[1].values) {
            for (const vb of b[1].values) {
              const want = { [a[0]]: va, [b[0]]: vb };
              await clear(page, w);
              await setOn(page, "html", want, w);
              bad.push(...(await mismatches(page, w, probes, "#in", want)).map((m) => `same element ${a[0]}=${va}+${b[0]}=${vb} ${m}`));
              await clear(page, w);
              await setOn(page, "html", { [a[0]]: va }, w);
              await setOn(page, "#wrap", { [b[0]]: vb }, w);
              bad.push(...(await mismatches(page, w, probes, "#in", want)).map((m) => `${a[0]}=${va} outside ${b[0]}=${vb} ${m}`));
              await clear(page, w);
              await setOn(page, "html", { [b[0]]: vb }, w);
              await setOn(page, "#wrap", { [a[0]]: va }, w);
              bad.push(...(await mismatches(page, w, probes, "#in", want)).map((m) => `${b[0]}=${vb} outside ${a[0]}=${va} ${m}`));
              checks += 3;
            }
          }
        }
      }
    }, { colorScheme: "light" });
    expect(modes.length).toBeGreaterThanOrEqual(3);
    expect(checks).toBe(expected);
    expect(bad).toEqual([]);
  });
  it("under a dark OS with no theme attribute (the @media bound block): the whole sample reads the dark values; a nested light element reads light; a tone set under it reads the dark value of that tone", async () => {
    const w = await worked();
    const probes = sample(w);
    const bad: string[] = [];
    const theme = modesOf(w.model).find(([m]) => m === "theme")!;
    const dark = theme[1].values.find((v) => v === "dark")!;
    const light = theme[1].default;
    const others = modesOf(w.model).filter(([m]) => m !== "theme");
    let checks = 0;
    await withPage(engine, pageOf(w.css, BODY, NO_MOTION), async (page) => {
      await clear(page, w);
      for (const t of ["#in", "#out"]) bad.push(...(await mismatches(page, w, probes, t, { theme: dark })).map((m) => `dark OS ${t} ${m}`));
      checks++;
      await setOn(page, "#wrap", { theme: light }, w);
      bad.push(...(await mismatches(page, w, probes, "#in", { theme: light })).map((m) => `dark OS, nested ${light} #in ${m}`));
      bad.push(...(await mismatches(page, w, probes, "#out", { theme: dark })).map((m) => `dark OS, nested ${light} #out ${m}`));
      checks++;
      for (const [mode, info] of others) {
        for (const value of info.values) {
          await clear(page, w);
          await setOn(page, "html", { [mode]: value }, w);
          bad.push(...(await mismatches(page, w, probes, "#in", { theme: dark, [mode]: value })).map((m) => `dark OS + ${mode}=${value} ${m}`));
          checks++;
        }
      }
    }, { colorScheme: "dark" });
    expect(checks).toBeGreaterThanOrEqual(8);
    expect(bad).toEqual([]);
  });
});

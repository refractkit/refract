// Every class 0.1 printed, against what the migrated theme builds: the 0.2 class has the same declarations under the same condition, or the class is listed with why it has none. The 0.1 side is 0.1's own output
// (`fixtures/0.1/utilities-golden-rules-0.1.json` and `utilities-rules-0.1.json`, written by the generators in `test/golden`).
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { migrate } from "../src/index.ts";
import type { MigrateResult } from "../src/index.ts";
import { keepName } from "../src/passes/utilities.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const FIX = `${__dirname}/fixtures/0.1/`;
const read = (f: string): R => JSON.parse(readFileSync(FIX + f, "utf8")) as R;
interface Rule {
  sel: string;
  at: string;
  body: string;
}

/** The golden theme's classes, unfolded from the compact fixture: a prefix gives the shape, the bare class the declarations. */
function golden(): { theme: R; classes: Map<string, Rule[]> } {
  const names = read("utilities-0.1.json") as { theme: R; classes: string[] };
  const { prefixes, bodies } = read("utilities-golden-rules-0.1.json") as { prefixes: Record<string, [string, string][]>; bodies: Record<string, string> };
  const order = Object.keys(prefixes).sort((a, b) => b.length - a.length);
  return { theme: names.theme, classes: new Map(names.classes.map((n) => [n, ((p) => prefixes[p]!.map(([sel, at]) => ({ sel, at, body: bodies[n.slice(p.length)]! })))(order.find((p) => n.startsWith(p) && bodies[n.slice(p.length)] !== undefined)!)])) };
}
function small(): { theme: R; classes: Map<string, Rule[]> } {
  const f = read("utilities-rules-0.1.json") as { theme: R; classes: Record<string, Rule[]> };
  return { theme: f.theme, classes: new Map(Object.entries(f.classes).map(([n, rs]) => [n, rs.map((r) => ({ ...r, sel: r.sel.split(`.df-utilities-${n}`).join(".&") }))])) };
}

/** The conditions of one rule, as words both versions can be read into. */
function atoms(sel: string, at: string): string {
  const out: string[] = [];
  for (const part of at.split(/ \| | and /).map((x) => x.trim()).filter(Boolean)) {
    const cq = /^@container (?:df-)?([\w-]+) \((?:min-width:|width >=) (\d+)px\)$/.exec(part);
    const w = /\((?:min-width:|width >=) (\d+)px\)$/.exec(part);
    if (cq) out.push(`container:${cq[1]}:${cq[2]}`);
    else if (w) out.push(`width:${w[1]}`);
    else if (part.includes("prefers-color-scheme: dark")) out.push("os-dark");
    else if (part.includes("prefers-reduced-motion: reduce")) out.push("reduced-motion");
    else if (part.endsWith("print")) out.push("print");
    // 0.2 keeps hover to devices that hover
    else if (!/^(@media )?\(hover: hover\)$/.test(part)) out.push(`at:${part}`);
  }
  if (/\[data-(df-)?group\]:hover|\.df-group:hover/.test(sel)) out.push("group-hover");
  else if (/:hover/.test(sel)) out.push("hover");
  if (sel.includes(":focus-visible")) out.push("focus-visible");
  if (sel.includes(":disabled")) out.push("disabled");
  if (sel.includes(":dir(rtl)") || sel.includes('[dir="rtl"]')) out.push("rtl");
  for (const m of sel.matchAll(/(?<!:not\(:where\()(?<!:not\()\[data-(?:df-)?(theme|tone)="(\w+)"\]/g)) out.push(`${m[1]}=${m[2]}`);
  return [...new Set(out)].sort().join("+");
}

/** Every rule of a 0.2 stylesheet, under its class (the theme prefix taken off), with the at-rules around it. */
function classesOf(sheet: string): Map<string, Rule[]> {
  const out = new Map<string, Rule[]>();
  const stack: string[] = [];
  const re = /\s*(?:(@[^{};]+)\{|(@[^{};]+;)|([^{}@;\s][^{}]*)\{([^{}]*)\}|\})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sheet)) !== null) {
    if (m[1] !== undefined) stack.push(m[1].trim());
    else if (m[3] !== undefined) {
      const sel = m[3].trim();
      const cls = /\.df-((?:\\.|[\w-])+)/.exec(sel);
      if (cls === null) continue;
      const name = cls[1]!.replace(/\\(.)/g, "$1");
      const list = out.get(name) ?? [];
      list.push({ sel: sel.split(cls[0]).join(".&"), at: stack.filter((a) => !a.startsWith("@layer")).join(" | "), body: m[4]!.trim().replace(/\s+/g, " ") });
      out.set(name, list);
    } else if (m[2] === undefined) stack.pop();
  }
  return out;
}

const kebabPath = (p: string): string => p.split(".").map((x) => x.toLowerCase()).join("-");
/** A class's rules as a set of `conditions { declarations }`, with each variable read as the token it names. */
function shown(rules: Rule[], token: (v: string) => string): string[] {
  // the prefixed spelling Safari needs stands beside the property and says the same
  const plain = (body: string): string[] => body.split(";").map((d) => d.trim()).filter((d) => d !== "" && !/^-webkit-(user-select|backdrop-filter):/.test(d));
  return [...new Set(rules.map((r) => `${atoms(r.sel, r.at)} { ${plain(r.body).map((d) => d.replace(/var\((--[\w-]+)\)/g, (_, v: string) => `var(${token(v)})`)).join("; ")} }`))].sort();
}

/** What 0.2 prints otherwise for a class, each told in the report. */
const CHANGED: [RegExp, (d: string) => string][] = [
  // the screen of a height keyword is the large viewport
  [/(^|-)(h|min-h|max-h)-screen$/, (d) => d.replace("100dvh", "100vh")],
  // a width class also sets the style, so the border shows
  [/(^|-)border-width-/, (d) => d.replace(/(border-width: var\([^)]*\))/, "$1; border-style: solid")],
];

for (const [label, make] of [["the golden theme", golden], ["the utilities fixture", small]] as const) {
  describe(`${label}: every 0.1 class against the migrated theme's build`, () => {
    const { theme, classes } = make();
    let r: MigrateResult;
    let made: Map<string, Rule[]>;
    let messages: { level: string; code: string; path?: string; problem: string }[];
    let tokens: Map<string, string>;
    const mapped = new Map<string, string>();
    const unmapped = new Map<string, string>();

    beforeAll(async () => {
      r = migrate(theme);
      for (const n of classes.keys()) {
        const k = keepName(`utilities-${n}`, "", r.utilityNames, r.raw);
        if ("to" in k) mapped.set(n, k.to);
        else unmapped.set(n, k.why);
      }
      // a class with two prefixes prints when a file or `keep` has it
      const raw = structuredClone(r.raw) as R;
      raw["utilities"].keep = [...new Set(mapped.values())];
      const b = (await build(raw as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never)) as unknown as { messages: typeof messages; outputs: R; files: R };
      messages = b.messages;
      made = classesOf(String(b.outputs["css"]?.["theme.css"] ?? ""));
      const manifest = JSON.parse(String(b.files?.["manifest.json"] ?? "{}")) as R;
      tokens = new Map(Object.entries((manifest["tokens"] ?? {}) as R).map(([path, t]) => [String((t as R)["variable"]), kebabPath(path)]));
    }, 60000);

    it("the enumeration of 0.1's classes is 0.1's own list", () => {
      expect([...r.utilityNames.old].sort()).toEqual([...classes.keys()].sort());
    });

    it("builds with no error, no two classes with one name, and every kept name is a class", () => {
      expect(messages.filter((m) => m.level === "error" || m.code.startsWith("name.") || m.code === "value.utility-keep-unknown").map((m) => `${m.code} ${m.problem}`)).toEqual([]);
    });

    it("each mapped class has 0.1's declarations under 0.1's condition", () => {
      const off: string[] = [];
      for (const [n, to] of mapped) {
        const was = shown(classes.get(n)!, (v) => v.replace(/^--df-/, "")).map((d) => CHANGED.reduce((x, [re, f]) => (re.test(n) ? f(x) : x), d));
        const rules = made.get(to);
        const now = rules === undefined ? ["no such class"] : shown(rules, (v) => tokens.get(v) ?? v);
        if (JSON.stringify(was) !== JSON.stringify(now)) off.push(`${n} -> ${to}: ${was.join(" | ")} / ${now.join(" | ")}`);
      }
      expect(off.length, off.slice(0, 40).join("\n")).toBe(0);
    });

    it("each class with no 0.2 class is listed with why, and the report counts it under that reason", () => {
      expect(Object.fromEntries(Object.entries(r.utilityNames.lost).flatMap(([why, ns]) => ns.map((n) => [n, why])))).toEqual(Object.fromEntries(unmapped));
      expect(r.utilityNames.mapped).toBe(mapped.size);
      for (const [why, ns] of Object.entries(r.utilityNames.lost)) {
        const item = r.items.find((i) => i.kind === "dropped" && i.path === "utilities" && i.what.includes(why));
        expect(item?.what, why).toContain(`${ns.length} 0.1 utility class`);
      }
    });
  });
}

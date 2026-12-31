// The shield (ADR 0010 decision 4; step 171): what goes into a Sass file comes out of the compiler as it was written, on the floor, the latest 1.x and the latest 2.x.
import { fileURLToPath, pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { fixtures } from "@refractkit/conformance";
import { css } from "@refractkit/css";
import { shield, shieldAtRule, shieldText } from "../src/shield.js";
import { compile, compileMany } from "./sass.js";
import type { Version } from "./sass.js";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ON: readonly Version[] = ["1.50.0", "1.x", "2.x"];

interface Rule {
  wrappers: string[];
  selector: string;
  declarations: { property: string; value: string }[];
}

/** The rules of a sheet: what each sits in (`@layer` aside), its selector list, its declarations. Comments, statements (`@layer a, b;`, `@charset`) and `@font-face` are skipped. */
function rulesOf(text: string): Rule[] {
  const out: Rule[] = [];
  const stack: { head: string; rule: Rule | undefined }[] = [];
  let chunk = "";
  let depth = 0;
  const end = (): void => {
    const rule = stack[stack.length - 1]?.rule;
    const at = chunk.indexOf(":");
    if (rule !== undefined && at > 0) rule.declarations.push({ property: chunk.slice(0, at).trim(), value: chunk.slice(at + 1).trim() });
    chunk = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === "\\") chunk += c + (text[++i] ?? "");
    else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c) j += text[j] === "\\" ? 2 : 1;
      chunk += text.slice(i, j + 1);
      i = j;
    } else if (c === "/" && text[i + 1] === "*") i = text.indexOf("*/", i + 2) + 1;
    else if (c === "(" || c === "[") { depth++; chunk += c; }
    else if (c === ")" || c === "]") { depth--; chunk += c; }
    else if (depth > 0) chunk += c;
    else if (c === "{") {
      // a custom property's value may hold a block (`--x: {…}`); the printer writes none
      const head = chunk.trim();
      const wrappers = stack.map((s) => s.head).filter((h) => h.startsWith("@") && !h.startsWith("@layer"));
      const rule = head.startsWith("@") ? undefined : { wrappers, selector: head, declarations: [] };
      if (rule !== undefined) out.push(rule);
      stack.push({ head, rule });
      chunk = "";
    } else if (c === "}") {
      end();
      stack.pop();
    } else if (c === ";") end();
    else chunk += c;
  }
  return out;
}

/** What Sass may write differently: white space, the quotes of attribute selectors, nested media queries as one `and` list, the quotes of a custom property's strings, the spaces round a slash. */
function normal(rules: readonly Rule[]): Rule[] {
  const space = (s: string): string => s.replace(/\s+/g, " ").trim();
  const slash = (s: string): string => s.replace(/ ?\/ ?/g, "/");
  return rules.map((r) => {
    const media = r.wrappers.filter((w) => w.startsWith("@media ")).flatMap((w) => slash(space(w.slice(7))).split(" and "));
    return {
      wrappers: [...media.sort(), ...r.wrappers.filter((w) => !w.startsWith("@media ")).map(space)],
      selector: space(r.selector).replace(/\[([\w-]+)=(["'])(-?[A-Za-z_][\w-]*)\2\]/g, "[$1=$3]").replace(/ ?, ?/g, ", "),
      declarations: r.declarations.map((d) => ({ property: d.property, value: d.property.startsWith("--") ? slash(space(d.value)).replace(/'/g, '"') : slash(space(d.value)) })),
    };
  });
}

const golden = async (...path: string[]): Promise<R> => ((await import(pathToFileURL(fileURLToPath(new URL(`../../theme-fixtures/golden/${path.join("/")}`, import.meta.url))).href)) as { default: R }).default;

/** Every sheet the CSS adapter prints for the worked example, the four other goldens and the conformance fixtures. */
async function sheets(): Promise<string[]> {
  const out: string[] = [];
  const run = async (name: string, theme: R, config: R, more: R = {}): Promise<void> => {
    const r = (await build(theme as never, { adapters: [{ use: "css" }], ...config } as never, { adapters: { css }, ...more } as never)) as R;
    expect(r.messages.filter((m: R) => m.level === "error"), name).toEqual([]);
    out.push(...Object.entries(r.outputs.css as Record<string, string>).flatMap(([file, text]) => (file.endsWith(".css") ? [text] : [])));
  };
  const worked = await golden("theme", "theme.ts");
  const themes = [{ name: "diffract", theme: worked }, { name: "blue", theme: await golden("theme", "brand-blue.ts"), route: "island" }];
  await run("worked", worked, { prefix: "df", themes }, { theme: "diffract" });
  await run("worked, forced colours, component files", worked, { prefix: "df", adapters: [{ use: "css", forcedColors: true, files: "components" }] });
  for (const [name, prefix] of [["extras", "ex"], ["structures", "st"], ["harmony", "hm"], ["utilities", "df"]] as const) await run(name, { format: 2, ...(await golden(name, "theme", `${name}.ts`)) }, { prefix });
  for (const f of await fixtures()) await run(f.name, f.theme, { prefix: "cf", ...(f.themes ? { themes: f.themes } : {}) }, f.themes ? { theme: (f.themes[0] as R)["name"] } : {});
  return out;
}

interface Item {
  wrappers: string[];
  selector: string;
  property: string;
  value: string;
}
const nest = (wrappers: readonly string[], body: string): string => wrappers.reduceRight((inner, w) => `${w} {\n${inner}\n}`, body);

describe("every value, wrapper and selector the CSS adapter prints", () => {
  const values = new Map<string, Item>();
  const selectors = new Map<string, Item>();
  const wrappers = new Map<string, Item>();
  beforeAll(async () => {
    for (const sheet of await sheets())
      for (const r of rulesOf(sheet)) {
        const keyframes = r.wrappers.some((w) => w.startsWith("@keyframes"));
        for (const d of r.declarations) {
          const key = `${d.property.startsWith("--")}|${d.value}`;
          if (!values.has(key)) values.set(key, { wrappers: r.wrappers, selector: keyframes ? r.selector : "", ...d });
        }
        if (!selectors.has(r.selector)) selectors.set(r.selector, { wrappers: r.wrappers, selector: r.selector, property: "--s", value: String(selectors.size) });
        const chain = r.wrappers.join("\n");
        if (!wrappers.has(chain)) wrappers.set(chain, { wrappers: r.wrappers, selector: keyframes ? r.selector : ".w", property: "--w", value: String(wrappers.size) });
      }
  });

  /** One sheet of them all: each value on a selector of its own, inside the at-rules it was found in. */
  const sheet = (shielded: boolean): string => {
    const at = (w: string): string => (shielded && !w.startsWith("@keyframes") ? shieldAtRule(w) : w);
    const selector = (s: string): string => (shielded ? shieldText(s) : s);
    const value = (i: Item): string => (!shielded ? i.value : i.property.startsWith("--") ? shieldText(i.value) : shield(i.value));
    return [...values.values(), ...selectors.values(), ...wrappers.values()]
      .map((i, n) => {
        // a keyframes rule keeps its stop and gets a name of its own
        const chain = i.wrappers.map((w) => (w.startsWith("@keyframes") ? `@keyframes k${n}` : w));
        return nest(chain.map(at), `${selector(i.selector === "" ? `.v${n}` : i.selector)} {\n${i.property}: ${value(i)};\n}`);
      })
      .join("\n");
  };

  it("finds them", () => {
    expect([values.size > 400, selectors.size > 200, wrappers.size > 10]).toEqual([true, true, true]);
  });
  for (const version of ON)
    it(`come back as written, with no warning (Dart Sass ${version})`, async () => {
      const r = await compile({ "a.scss": sheet(true) }, "a.scss", version);
      expect(r.stderr).toBe("");
      const [got, want] = [normal(rulesOf(r.css)), normal(rulesOf(sheet(false)))];
      expect(got.length).toBe(want.length);
      expect(got.filter((g, i) => JSON.stringify(g) !== JSON.stringify(want[i])).slice(0, 5)).toEqual([]);
      expect(got).toEqual(want);
    });
});

interface Case {
  form: string;
  /** The CSS. */
  css: string;
  /** The same as a Sass file holds it shielded. */
  scss: string;
}
const value = (form: string, v: string, property = "b"): Case => ({ form, css: `a { ${property}: ${v}; }`, scss: `a { ${property}: ${property.startsWith("--") ? shieldText(v) : shield(v)}; }` });
const selector = (form: string, s: string): Case => ({ form, css: `${s} { b: c; }`, scss: `${shieldText(s)} { b: c; }` });
const atRule = (form: string, a: string): Case => ({ form, css: `${a} { a { b: c; } }`, scss: `${shieldAtRule(a)} { a { b: c; } }` });

/** What Sass evaluates or chokes on: each changes or fails without the shield on one of the versions. */
const BROKEN: readonly Case[] = [
  value("#{ in a custom property's value", '"#{1 + 1}" #{a}', "--x"),
  value("an escaped # before {", '"\\#{a}"', "--x"),
  value("#{ in an ordinary value's string", '"#{1 + 1}"'),
  selector("#{ in a selector", 'a[data-x="#{1 + 1}"]'),
  value("// in an unquoted url()", "url(//x.test/$a.png)"),
  atRule("a media query in range syntax, its number rounded", "@media (width >= 48.00000000001px)"),
  atRule("a media query of two ranges", "@media ((width >= 1px) and (width < 5px))"),
  atRule("#{ in a container query", "@container df-x (480px <= width) and style(--a: #{b})"),
  atRule("a @supports condition", "@supports (color: rgb(from red r g b)) and selector(:has(a))"),
  value("& in a value", "a & b"),
  value("% in a value", "a % b"),
  value("@ in a value", "foo(@x)"),
  value("Sass maths", "7px % 2"),
  value("a word Sass drops", "null"),
  value("a number of more than 15 digits", "1234567.1234567891"),
];
/** The rest of the forms: Sass reads these as written today, and the shield keeps them. */
const KEPT: readonly Case[] = [
  value("a string holding @ % &", '"@ % & \\201C \\\\"'),
  value("a custom property holding @ % &", '"@ % &" @ % & {a:b}', "--x"),
  selector("a selector holding @ % &", 'a[data-x="@ % &"], .a\\@b .c\\% .d\\&'),
  atRule("a width range", "@media (768px <= width < 1024px)"),
  atRule("a container range", "@container df-x (480px <= width < 600px)"),
  atRule("an env query", "@media (prefers-reduced-motion: reduce)"),
  value("an !important value", "calc(1px * 2) !important"),
  value("a var with a fallback", "var(--a, 1 + 1)"),
  value("a long number", "0.123456789012345px"),
];

describe("what Sass would change or refuse", () => {
  const all = [...BROKEN, ...KEPT];
  /** Per version: whether each case comes back as its CSS, shielded and then not. */
  const kept: boolean[][][] = [];
  beforeAll(async () => {
    const texts = [...all.map((c) => c.scss), ...all.map((c) => c.css)];
    for (const { results } of await Promise.all(ON.map((v) => compileMany(Object.fromEntries(texts.map((t, i) => [`${i}.scss`, t])), texts.map((_, i) => `${i}.scss`), v)))) {
      const same = results.map((r, i) => r.ok && r.said === "" && JSON.stringify(normal(rulesOf(r.css))) === JSON.stringify(normal(rulesOf(all[i % all.length]!.css))));
      kept.push([same.slice(0, all.length), same.slice(all.length)]);
    }
  });
  it.each(all.map((c, i) => [c.form, i] as const))("keeps %s", (_form, i) => {
    expect(kept.map(([shielded]) => shielded![i]), all[i]!.scss).toEqual([true, true, true]);
    if (i < BROKEN.length) expect(kept.map(([, plain]) => plain![i]), "without the shield").toContain(false);
  });
});

describe("shield", () => {
  it("leaves a lone var(), a keyword and a plain number or length as they are", () => {
    for (const v of ["var(--df-a)", "inherit", "revert-layer", "currentColor", "-moz-none", "0", "-1.5rem", "12px", "0.0625", "100%", "150ms", "1fr"]) expect(shield(v)).toBe(v);
  });
  it("shields everything else, !important outside", () => {
    for (const v of ["null", "not", "var(--a, b)", "var(--a) var(--b)", "0.12345678901px", ".5", "1.0", "-0", "1e3", "1234567.1234567891", "#fff", "a b"]) expect(shield(v)).toBe(`#{"${v.replace("#{", "\\#{")}"}`);
    expect(shield('"a\\b"')).toBe('#{"\\"a\\\\b\\""}');
    expect(shield("0 !important")).toBe("0 !important");
    expect(shield("1px solid!important")).toBe('#{"1px solid"} !important');
    expect(shield('"a\\\nb"')).toBe('#{"\\"ab\\""}');
    expect(shield('"a\nb"\n"c"')).toBe('#{"\\"a b\\" \\"c\\""}');
  });
});

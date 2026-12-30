// The starter with every utility family: which classes a part helper's overrides reach.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { afterAll, describe, expect, it, vi } from "vitest";
import starter from "../src/index.ts";

const states = ["hover", "focusVisible"];
const EVERY = { spacing: true, sizing: true, layout: true, colors: { states }, typography: true, radii: true, borders: true, shadows: true, filters: true, opacity: true, motion: true, interaction: true, scroll: true, borderColors: true };
type Family = { values: { properties: string[]; values: string[]; conditions: string[] }[] };
type Helper = (props: object, overrides: object) => { className: string };

const dir = mkdtempSync(join(tmpdir(), "refract-starter-overrides-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("the starter's utility classes as overrides", () => {
  it.each([["utilities: true", true, 893], ["every family", EVERY, 3688]])("%s: each class is reached, or sets two properties at once", async (label, utilities, count) => {
    const r = await build({ ...starter, utilities, components: { button: { css: { padding: 8 } } } } as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
    const out = join(dir, String(count));
    for (const [path, text] of Object.entries(r.outputs["css"] as Record<string, string>)) {
      mkdirSync(dirname(join(out, path)), { recursive: true });
      writeFileSync(join(out, path), text);
    }
    // the helper's types take the side and corner properties of a listed family, and no property of a family the theme does not list
    const types = (r.outputs["css"] as Record<string, string>)["components/button.d.ts"]! + Object.entries(r.outputs["css"] as Record<string, string>).filter(([p]) => p.startsWith("utilities/") && p.endsWith(".d.ts")).map(([, t]) => t).join("");
    for (const p of ["borderStartStartRadius", "borderInlineStartWidth"]) expect(types.includes(p), `${label}: ${p}`).toBe(utilities !== true);
    for (const p of ["scrollMarginTop", "borderTopColor"]) expect(types.includes(p), `${label}: ${p}`).toBe(utilities !== true);
    const warn = vi.spyOn(console, "warn");
    const button = ((await import(pathToFileURL(join(out, "components", "button.js")).href)) as { default: Helper }).default;
    const reached = new Set<string>();
    for (const f of Object.values((JSON.parse(r.files["manifest.json"] as string) as { utilities: Record<string, Family> }).utilities))
      for (const s of f.values) for (const p of s.properties) for (const v of s.values) for (const c of ["base", ...s.conditions]) reached.add(button({}, { [p]: { [c]: v } }).className.replace("df-button ", ""));
    const rules = r.model!.rules.filter((x) => x.owner.kind === "utility");
    expect(rules, label).toHaveLength(count);
    expect(warn).not.toHaveBeenCalled();
    // each has a rule in the sheet's text
    const sheet = (r.outputs["css"] as Record<string, string>)["theme.css"]!;
    const classes = new Set([...sheet.matchAll(/\.((?:\\.|[\w-])+)/g)].map((m) => m[1]!.replace(/\\(.)/g, "$1")));
    expect([...reached].filter((c) => !classes.has(c))).toEqual([]);
    // not reached: `size-` (width and height) and the corner pairs, one property each in an override
    const left = rules.filter((x) => !reached.has(x.owner.name!));
    expect([...new Set(left.map((x) => /^df-(size|rounded-[tblrse])(?:-|$)/.exec(x.owner.name!)?.[1]))].sort()).toEqual(utilities === true ? [] : ["rounded-b", "rounded-e", "rounded-l", "rounded-r", "rounded-s", "rounded-t", "size"]);
    for (const x of left) expect(x.declarations).toHaveLength(2);
  });
});

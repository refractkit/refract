// Step 241, follow-up: a scoped child that extended an object between it and the theme is written as a child of the theme; what that loses is said.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { dtcg } from "@refractkit/dtcg";
import { fromDTCG } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Route = "island" | "mode";

const exported = async (theme: R, children: [string, Route, R][]): Promise<Record<string, string>> => {
  const themes = [{ name: "main", theme }, ...children.map(([name, route, t]) => ({ name, route, theme: t }))];
  const r = await build(theme as never, { prefix: "df", adapters: [{ use: "dtcg", profile: true }], themes } as never, { adapters: { dtcg } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return Object.fromEntries(Object.entries((r.outputs["dtcg"] ?? {}) as Record<string, string>).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
};
const imported = (files: Record<string, string>) => fromDTCG({ files }, { written: (p) => `./${p ?? "theme"}.json` });
const said = async (files: Record<string, string>): Promise<{ path: string; problem: string; fix?: string }[]> => (await imported(files)).messages.filter((m) => m.code === "import.extends-imported");
const change = (files: Record<string, string>, name: string, f: (d: R) => void): Record<string, string> => {
  const d = JSON.parse(files[name]!) as R;
  f(d);
  return { ...files, [name]: JSON.stringify(d) };
};

const theme = {
  format: 2,
  modes: { theme: { values: ["light", "dark"] } },
  colors: { brand: { ladder: "#1d4ed8" }, ink: ["#111111", "#eeeeee"], link: { ref: "colors.ink" } },
  layout: { spacing: { sm: "1rem", md: 8 } },
};
const fileOf = (route: Route): string => (route === "island" ? "island.w.tokens.json" : "brand.w.tokens.json");

describe.each(["island", "mode"] as const)("a %s child", (route) => {
  it("that lost a value with its parent says the token and its value", async () => {
    const between = { extends: theme, colors: { ink: "#ff0000" } };
    const files = await exported(theme, [["w", route, { extends: between, colors: { brand: "#00aa00" } }]]);
    const r = await imported(files);
    expect((r.themes as R)["w"].theme.extends).toBe("./theme.json");
    const [m, ...more] = r.messages.filter((x) => x.code === "import.extends-imported");
    expect(more).toEqual([]);
    expect(m!.path).toBe("themes.w.extends");
    expect(m!.problem).toContain("neither the theme nor an island it sits in");
    expect(m!.problem).toContain("colors.ink (#ff0000)");
    expect(m!.fix).toContain("`./w.json`");
  });

  it("of the theme itself says nothing: a ladder, an alias, modes, a length in another unit", async () => {
    const files = await exported(theme, [["w", route, { extends: theme, colors: { brand: "#00aa00" }, layout: { spacing: { md: "2rem" } } }]]);
    expect(await said(files)).toEqual([]);
    // a tool writes the child's rem as px
    const px = change(files, fileOf(route), (d) => (d["layout"]["spacing"]["md"].$value = { value: 32, unit: "px" }));
    expect(await said(px)).toEqual([]);
  });

  it("whose parent changed only a dark value, which no file of the child holds, has the parent taken said", async () => {
    const between = { extends: theme, colors: { ink: ["#111111", "#00ff00"] } };
    const { messages } = await imported(await exported(theme, [["w", route, { extends: between, colors: { brand: "#00aa00" } }]]));
    expect(messages.map((m) => `${m.level} ${m.code}`)).toEqual(["note import.parent-taken"]);
    expect(messages[0]!.problem).toContain("`w` (`./theme.json`)");
  });

  it("whose parent changed a ladder's seed says five tokens and a count", async () => {
    const between = { extends: theme, colors: { brand: "#b91c1c" } };
    const files = await exported(theme, [["w", route, { extends: between, layout: { spacing: { md: 12 } } }]]);
    const [m] = await said(files);
    expect(m!.problem).toMatch(/colors\.brand.*, and \d+ more$/);
    expect(m!.problem.match(/colors\.brand[.\w]* \(/g)).toHaveLength(5);
  });

  it("with an edit of its own in its file has it said once", async () => {
    const files = await exported(theme, [["w", route, { extends: theme, colors: { ink: "#222222" } }]]);
    const edit = change(files, fileOf(route), (d) => (d["colors"]["ink"].$value = { colorSpace: "srgb", components: [1, 0, 0] }));
    const r = await imported(edit);
    expect(r.messages.filter((m) => m.problem.includes("colors.ink")).map((m) => m.code)).toEqual(["import.extends-imported"]);
  });
});

describe("a nested island", () => {
  const blue = { extends: theme, colors: { brand: "#00aa00" } };
  it("of its outer island says nothing", async () => {
    const files = await exported(theme, [["blue", "island", blue], ["deep", "island", { extends: blue, colors: { ink: "#222222" } }]]);
    expect(await said(files)).toEqual([]);
  });
  it("with a theme between it and the outer island says what that one set", async () => {
    const between = { extends: blue, layout: { spacing: { md: 20 } } };
    const files = await exported(theme, [["blue", "island", blue], ["deep", "island", { extends: between, colors: { ink: "#222222" } }]]);
    const all = await said(files);
    expect(all.map((m) => m.path)).toEqual(["themes.deep.extends"]);
    expect(all[0]!.problem).toContain("layout.spacing.md (20px)");
  });
});

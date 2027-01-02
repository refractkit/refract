// Step 251 (M1.T9.S24): the default output is plain DTCG 2025.10: no `com.refractkit.profile` anywhere, a shared `$type` on the group, no `alpha: 1`; the theme's own `$extensions` and the Figma ids stay.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { dtcg } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
const run = async (theme: R, instance: string | R = "dtcg") => {
  const r = await build(theme, { prefix: "df", adapters: [instance] } as never, { adapters: { dtcg } });
  const files = (r.outputs["dtcg"] ?? {}) as Record<string, string>;
  return { r, files, docs: Object.fromEntries(Object.entries(files).map(([k, v]) => [k.replace(/^dtcg\//, ""), JSON.parse(v) as R])) };
};
/** Every `{ $value }` node of a document with the `$type` it has or inherits, and whether it wrote one itself. */
const leaves = (doc: R, inherited: unknown = doc["$type"], out: { path: string; type: unknown; own: boolean; node: R }[] = [], prefix = ""): typeof out => {
  for (const [k, v] of Object.entries(doc)) {
    if (typeof v !== "object" || v === null || Array.isArray(v) || (k.startsWith("$") && k !== "$root")) continue;
    if ("$value" in v) out.push({ path: `${prefix}${k}`, type: v["$type"] ?? inherited, own: v["$type"] !== undefined, node: v });
    else leaves(v, v["$type"] ?? inherited, out, `${prefix}${k}.`);
  }
  return out;
};
const has = (v: unknown, test: (k: string, x: unknown) => boolean): boolean => (Array.isArray(v) ? v.some((x) => has(x, test)) : typeof v === "object" && v !== null ? Object.entries(v).some(([k, x]) => test(k, x) || has(x, test)) : false);

describe("the default export is plain DTCG", () => {
  it("the worked example: no profile key in any file, at any depth", async () => {
    const { files, docs } = await run(await worked());
    expect(Object.keys(files).length).toBeGreaterThan(5);
    for (const [name, text] of Object.entries(files)) expect(text, name).not.toContain("com.refractkit.profile");
    for (const [name, doc] of Object.entries(docs)) expect(has(doc, (k) => k === "com.refractkit.profile"), name).toBe(false);
    expect(docs["theme.resolver.json"]!["$extensions"]).toBeUndefined();
    expect(docs["theme.resolver.json"]!["sets"]["base"]["$extensions"]).toBeUndefined();
  });

  it("the theme's own `$extensions` on a token and on a group stay, and so do the Figma ids", async () => {
    const theme: R = {
      format: 2,
      colors: {
        $extensions: { "com.acme.group": { note: "palette" } },
        flat: { base: "#336699", $extensions: { "com.acme.token": { keep: true }, "com.refractkit.profile": { name: "Flat", ids: { figma: "VariableID:1:2" } } } },
        other: "#112233",
      },
    };
    const { docs } = await run(theme);
    const tokens = docs["base.tokens.json"]!;
    expect(tokens["colors"]["$extensions"]).toEqual({ "com.acme.group": { note: "palette" } });
    expect(tokens["colors"]["flat"]["$extensions"]).toEqual({ "com.acme.token": { keep: true }, "com.refractkit.figma": { id: "VariableID:1:2" } });
    expect(tokens["colors"]["other"]["$extensions"]).toBeUndefined(); // a token with nothing to say has no `$extensions`
  });

  it("a group holds the `$type` its tokens share, and they leave theirs out; a group of mixed types holds none and its tokens keep theirs", async () => {
    const { docs } = await run(await worked());
    const tokens = docs["base.tokens.json"]!;
    const all = leaves(tokens);
    expect(all.length).toBeGreaterThan(50);
    expect(all.every((l) => typeof l.type === "string")).toBe(true); // every token has a type, its own or its group's
    expect(tokens["colors"]["$type"]).toBe("color");
    expect(all.filter((l) => l.path.startsWith("colors.") && l.own)).toEqual([]);
    expect(all.some((l) => l.own)).toBe(true); // a group of mixed types keeps its tokens' types
    const mixed = await run({ format: 2, colors: { a: "#336699" }, typography: { fontWeight: { base: 400, bold: 700 }, fontFamily: { base: "Inter" } } });
    const t = mixed.docs["base.tokens.json"]!;
    expect(t["typography"]["$type"]).toBeUndefined();
    expect(t["typography"]["fontWeight"]["$type"]).toBe("fontWeight");
    expect(t["typography"]["fontFamily"]["$type"]).toBe("fontFamily");
  });

  it("an opaque colour has no `alpha`; one that is not has it", async () => {
    const { docs } = await run({ format: 2, colors: { solid: "#336699", glass: "#33669980" } });
    const c = docs["base.tokens.json"]!["colors"];
    expect(c["solid"]["$value"]).not.toHaveProperty("alpha");
    expect(c["glass"]["$value"]["alpha"]).toBeCloseTo(0.502, 3);
    for (const [name, doc] of Object.entries((await run(await worked())).docs)) expect(has(doc, (k, x) => k === "alpha" && x === 1), name).toBe(false);
  });

  it("`profile: true` adds the profile and keeps the group types and the missing alpha", async () => {
    const { docs } = await run(await worked(), { use: "dtcg", profile: true });
    expect(docs["theme.resolver.json"]!["$extensions"]).toBeUndefined();
    expect(docs["theme.resolver.json"]!["sets"]["base"]["$extensions"]["com.refractkit.profile"].version).toBe(2);
    expect(docs["base.tokens.json"]["colors"]["$type"]).toBe("color");
    for (const [name, doc] of Object.entries(docs)) expect(has(doc, (k, x) => k === "alpha" && x === 1), name).toBe(false);
  });

  it("`profile` is a boolean: another value is a config error", async () => {
    const { r } = await run({ format: 2, colors: { a: "#336699" } }, { use: "dtcg", profile: "yes" });
    expect(r.messages.some((m) => m.level === "error")).toBe(true);
  });
});

describe("`profile: true` is trimmed", () => {
  const profileOf = (n: R): R => (n["$extensions"] ?? {})["com.refractkit.profile"] ?? {};
  it("no token has a `source` equal to its path, and no plain token has `written`; a made token keeps `written`", async () => {
    const { docs } = await run(await worked(), { use: "dtcg", profile: true });
    const all = leaves(docs["base.tokens.json"]!);
    const carried: string[] = []; // the groups that carry `raw`: their members are rebuilt from it, so they keep `written`
    const groups = (doc: R, prefix = ""): void => {
      for (const [k, v] of Object.entries(doc)) {
        if (k.startsWith("$") || typeof v !== "object" || v === null || "$value" in v) continue;
        if (profileOf(v)["raw"] !== undefined) carried.push(`${prefix}${k}`);
        groups(v, `${prefix}${k}.`);
      }
    };
    groups(docs["base.tokens.json"]!);
    expect(carried.length).toBeGreaterThan(0);
    for (const l of all) {
      const p = profileOf(l.node);
      expect(p["source"], l.path).not.toBe(l.path);
      const member = carried.some((g) => l.path === g || l.path.startsWith(`${g}.`));
      if (p["origin"] === undefined && p["raw"] === undefined && !member) expect(p["written"], l.path).toBeUndefined();
    }
    const step = all.find((l) => l.path === "colors.neutral.700")!;
    expect(profileOf(step.node)["origin"]).toBe("ladder");
    expect(profileOf(step.node)["written"]).toBeDefined();
  });
});

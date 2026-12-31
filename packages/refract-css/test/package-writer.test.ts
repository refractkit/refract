// M1.T6.S14 (step 174), run 1: the package writer (ADR 0006 decision 3). The worked example built with `link: true` and written by `packageFiles` is compared with the goldens' package.json,
// raw.js and raw.d.ts; the folder layout (modules at the root, an adapter's own files under its folder) is checked on a small theme.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build, packageFiles } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";


type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)) as R;
const json = (...p: string[]): R => JSON.parse(readFileSync(golden(...p), "utf8")) as R;

const worked = async (adapter: Record<string, unknown>, top: Record<string, unknown> = { link: true }) => {
  const theme = (await load("theme", "theme.ts"))["default"];
  const blue = (await load("theme", "brand-blue.ts"))["default"];
  const config = { prefix: "df", ...top, themes: [{ name: "diffract", theme }, { name: "blue", theme: blue, route: "island" }], adapters: [adapter] };
  const result = await build(theme as never, config as never, { adapters: { css }, theme: "diffract" } as never);
  expect(result.messages.filter((m) => m.level === "error")).toEqual([]);
  // what the config resolver makes of these keys (tested in core's config-resolve and the CLI's package tests): the instance's subpath, and the theme's package folder, link and name
  const resolved = { adapters: [{ name: "css", use: "css", subpath: ((adapter["out"] as string | undefined) ?? "") }], themes: [] } as unknown as Parameters<typeof packageFiles>[1];
  const link = top["link"] === undefined ? undefined : top["link"] === true ? "@refractkit/manifest" : (top["link"] as string);
  const t = { name: "diffract", ...((link !== undefined || top["package"] !== undefined) && { packageDir: "theme/out/manifest" }), linked: link !== undefined, ...(link !== undefined && { alias: link }), ...(top["package"] !== undefined && { package: top["package"] }) } as unknown as Parameters<typeof packageFiles>[2];
  return { result, packaged: packageFiles(result, resolved, t), resolved, theme: t };
};

describe("package.json equals the golden's", () => {
  it("css-only (link: true)", async () => {
    const { packaged } = await worked({ use: "css", forcedColors: true });
    expect(packaged.messages).toEqual([]);
    const pkg = JSON.parse(packaged.files["package.json"] as string) as R;
    expect(pkg).toEqual(json("expected", "css-only", "package.json"));
    expect(Object.keys(pkg.exports)).toEqual(Object.keys(json("expected", "css-only", "package.json")["exports"]));
  });
  it("css-components (files: components)", async () => {
    const { packaged } = await worked({ use: "css", forcedColors: true, files: "components" });
    const pkg = JSON.parse(packaged.files["package.json"] as string) as R;
    expect(pkg).toEqual(json("expected", "css-components", "package.json"));
    expect(Object.keys(pkg.exports)).toEqual(Object.keys(json("expected", "css-components", "package.json")["exports"]));
  });
  it("full: the css-built part of it (scss and styled-components are not built yet)", async () => {
    const { packaged } = await worked({ use: "css", forcedColors: true });
    const pkg = JSON.parse(packaged.files["package.json"] as string) as R;
    const full = json("expected", "full", "package.json");
    const css = Object.fromEntries(Object.entries(full["exports"] as R).filter(([k]) => !k.startsWith("./scss/") && !k.startsWith("./styled")));
    expect(pkg.exports).toEqual(css);
    expect(Object.keys(pkg.exports)).toEqual(Object.keys(css));
    expect({ ...pkg, exports: undefined }).toEqual({ ...full, exports: undefined });
  });
});

describe("raw.js and raw.d.ts", () => {
  it("raw.d.ts is the golden's; raw.js is the merged raw theme as data, with the golden's header", async () => {
    const { packaged } = await worked({ use: "css", forcedColors: true });
    expect(packaged.files["raw.d.ts"]).toBe(readFileSync(golden("expected", "css-only", "raw.d.ts"), "utf8"));
    const text = packaged.files["raw.js"] as string;
    expect(text.split("\n")[0]).toBe(readFileSync(golden("expected", "css-only", "raw.js"), "utf8").split("\n")[0]);
    // the golden's values are hand-written in the JSON form (`{path}` refs); the build writes the merged theme in the form it was written in, so the keys are compared
    const data = JSON.parse(text.slice(text.indexOf("export default ") + 15, text.lastIndexOf(";"))) as R;
    const gold = JSON.parse(readFileSync(golden("expected", "css-only", "raw.js"), "utf8").replace(/^[\s\S]*?export default /, "").replace(/;\s*$/, "")) as R;
    expect(Object.keys(data)).toEqual(Object.keys(gold));
    expect(data["format"]).toBe(2);
    expect(text.endsWith("};\n")).toBe(true);
  });
});

describe("the folder", () => {
  it("the default folder has only a package.json of type module and no raw.js; modules, runtime and manifest sit at the root", async () => {
    const { packaged } = await worked({ use: "css", forcedColors: true }, {});
    expect(JSON.parse(packaged.files["package.json"] as string)).toEqual({ type: "module", sideEffects: ["**/*.css", "**/*.scss"] });
    expect(Object.keys(packaged.files)).not.toContain("raw.js");
    for (const f of ["theme.css", "scopes/blue.css", "_runtime.js", "_runtime.d.ts", "index.js", "index.d.ts", "components/button.js", "components/button.d.ts", "manifest.json", "diagnostics.json", "derivations.js"]) expect(Object.keys(packaged.files), f).toContain(f);
  });
  it("an instance with out: web keeps its own files in web/; core's modules stay at the root", async () => {
    const { packaged } = await worked({ use: "css", forcedColors: true, out: "web" });
    const paths = Object.keys(packaged.files);
    expect(paths).toContain("web/theme.css");
    expect(paths).toContain("web/scopes/blue.css");
    expect(paths).not.toContain("web/derivations.js"); // the derivations module is core's, at the root
    for (const f of ["_runtime.js", "index.js", "components/button.js", "manifest.json", "derivations.js", "derivations.d.ts"]) expect(paths, f).toContain(f);
    expect(paths.filter((p) => p.startsWith("web/") && /_runtime|index\.|components\/button\.js/.test(p))).toEqual([]);
    const pkg = JSON.parse(packaged.files["package.json"] as string) as R;
    expect(pkg.exports["./web/theme.css"]).toBe("./web/theme.css");
    expect(pkg.exports["./derivations"]).toBe("./derivations.js");
    expect(pkg.exports["."]).toEqual({ types: "./index.d.ts", default: "./index.js" });
  });
  it("package: a version, files, the package name; no private", async () => {
    const { packaged } = await worked({ use: "css", forcedColors: true }, { package: "@acme/theme" });
    const pkg = JSON.parse(packaged.files["package.json"] as string) as R;
    expect(pkg.name).toBe("@acme/theme");
    expect(pkg.version).toBe("0.0.0");
    expect(pkg.private).toBeUndefined();
    expect(pkg.dependencies).toBeUndefined();
    expect(pkg.files).toEqual(["_runtime.d.ts", "_runtime.js", "components", "css-data.json", "derivations.d.ts", "derivations.js", "index.d.ts", "index.js", "manifest.json", "raw.d.ts", "raw.js", "scopes", "theme.css"]);
    const built = await worked({ use: "css", forcedColors: true }, { package: "@acme/theme" });
    const again = packageFiles(built.result, built.resolved, built.theme, { existing: { version: "1.4.2", license: "MIT" } });
    expect(JSON.parse(again.files["package.json"] as string)).toMatchObject({ version: "1.4.2", license: "MIT" });
    expect(again.messages).toEqual([]);
    expect(packaged.messages.map((m) => m.code)).toEqual(["cli.package-version"]);
  });
  it("a build that stopped has no layout: no files, no package.json", async () => {
    const { result, resolved, theme } = await worked({ use: "css" });
    const { layout: _l, ...stopped } = result;
    expect(packageFiles({ ...stopped, files: {}, outputs: {} } as never, resolved, theme)).toEqual({ files: {}, messages: [] });
  });
  it("an instance writing into core's components/ folder is a config.shared-output error and writes nothing", async () => {
    const { result, resolved, theme } = await worked({ use: "css" });
    const bad = { ...resolved, adapters: [{ ...resolved.adapters[0]!, subpath: "components/css" }] } as typeof resolved;
    const r = packageFiles(result, bad, theme);
    expect(r.messages.map((m) => m.code)).toContain("config.shared-output");
    expect(Object.keys(r.files)).not.toContain("components/css/theme.css");
  });
  it("link names the package; link: a name uses it", async () => {
    const { packaged } = await worked({ use: "css" }, { link: "@acme/linked" });
    expect(JSON.parse(packaged.files["package.json"] as string).name).toBe("@acme/linked");
  });
});

// `styled/tokens`: the trees against SCSS's maps read through Sass, the variables against theme.css, an app's types, loading without a client, what a bundle keeps, and the names the index exports.
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fixtures } from "@refractkit/conformance";
import { css } from "@refractkit/css";
import { build as esbuild } from "esbuild";
import { rollup } from "rollup";
import { compile } from "sass";
import { errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE } from "./render.js";
import { OWN } from "../src/names.js";
import type { App } from "./render.js";
import { typecheck } from "./tsc.js";

const ALL = await fixtures();
const worked = ALL.find((f) => f.name === "worked-example")!.theme as R;

/** An island that can't know a value the theme knows, adds a font family, and changes a token that is also a group. */
const BASE = { format: 2, colors: { accent: "#0a0b0c", ext: "currentColor", red: { base: "#ff0000", "500": "#ee0000" } }, typography: { fontFamily: { base: "serif" } } };
const ISLE = { format: 2, extends: BASE, colors: { accent: { var: "--host" }, red: "#aa0000" }, typography: { fontFamily: { brandy: "Brandy, serif" } } };
/** Keyframes that read a token leave their animation with no value in the model: its text is made from its fields. `slow` is an alias, and each scope changes a duration. */
const MOVING = {
  format: 2,
  layout: { spacing: { md: 16 } },
  animation: {
    duration: { base: 200 },
    keyframes: { k: { from: { opacity: 0 }, to: { transform: { join: ["translateY(", { ref: "layout.spacing.md" }, ")"] } } } },
    // times written as text print in ms, as theme.css has them
    animations: { a: { keyframes: "k", duration: { ref: "animation.duration" } }, slow: { ref: "animation.animations.a" }, late: { keyframes: "k", duration: "0.3s", delay: "-1s", iterationCount: 2 } },
  },
};
const scoped = (route: "island" | "mode", ms: number): object => ({ name: `${route}-one`, theme: { format: 2, extends: MOVING, animation: { duration: { base: ms } } }, route });
const THEMES: { name: string; theme: unknown; themes?: unknown }[] = [
  { name: "an island", theme: BASE, themes: [{ name: "base", theme: BASE }, { name: "isle", theme: ISLE, route: "island" }] },
  { name: "moving keyframes", theme: MOVING, themes: [{ name: "moving", theme: MOVING }, scoped("island", 300), scoped("mode", 400)] },
  ...ALL,
];

/** `|`-joined path to leaf; `undefined` is a leaf, an empty map none. */
type Flat = Map<string, string | undefined>;
const flat = (tree: R, out: Flat = new Map(), at: readonly string[] = []): Flat => {
  for (const [k, v] of Object.entries(tree)) {
    if (v !== null && typeof v === "object") flat(v as R, out, [...at, k]);
    else out.set([...at, k].join("|"), v as string | undefined);
  }
  return out;
};

const PROBE = `@use "sass:map";
@use "sass:meta";
@use "api" as df;
@mixin walk($value, $path) {
  @if meta.type-of($value) == "map" {
    @each $k, $v in $value { @include walk($v, "#{$path}|#{$k}"); }
  } @else if $value == null {
    x { k: "#{$path}"; v: __null__; }
  } @else if $value != () {
    x { k: "#{$path}"; v: $value; }
  }
}
@include walk(df.$tokens, "vars");
@include walk(df.$tokens-static, "theme");
@include walk(df.$scopes-static, "scopes");
@each $name, $value in df.$scopes-static { x { k: "name"; v: $name; } }
`;

/** SCSS's three maps, compiled by Sass. */
function sassMaps(files: Record<string, string>): { vars: Flat; theme: Flat; scopes: Flat; names: string[] } {
  const root = mkdtempSync(join(tmpdir(), "refract-trees-"));
  try {
    for (const [path, contents] of Object.entries({ ...files, "scss/probe.scss": PROBE })) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), contents);
    }
    const out = { vars: new Map(), theme: new Map(), scopes: new Map(), names: [] as string[] };
    for (const [, key, v] of compile(join(root, "scss/probe.scss")).css.matchAll(/k: "([^"]*)";\s+v: (.*);\n/g)) {
      if (key === "name") out.names.push(v!.replace(/^"|"$/g, ""));
      else {
        const [tree, ...path] = key!.split("|");
        (out[tree as "vars"] as Flat).set(path.join("|"), v === "__null__" ? undefined : v);
      }
    }
    return out;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

/** The printed module, imported: it imports nothing. */
async function load(module: string): Promise<R> {
  const root = mkdtempSync(join(tmpdir(), "refract-trees-"));
  try {
    writeFileSync(join(root, "tokens.mjs"), module);
    return (await import(pathToFileURL(join(root, "tokens.mjs")).href)) as R;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const NUMBER = /^(-?(?:\d+(?:\.\d+)?|\.\d+))([a-zA-Z]+|%)?$/;
/** Sass writes a bare `rgb()` with alpha its own way. */
const legacy = (text: string | undefined): string | undefined => text?.replace(/^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)$/, "rgba($1, $2, $3, $4)");
/** The same leaves with the same strings; Sass prints ten decimals of a number, and a colour with alpha as `rgba()`. */
const same = (got: Flat, want: Flat): void => {
  expect([...got.keys()].sort()).toEqual([...want.keys()].sort());
  for (const [path, value] of want) {
    const mine = got.get(path);
    const [a, b] = [mine, value].map((t) => (t === undefined ? null : NUMBER.exec(t)));
    if (a && b && a[2] === b[2]) expect(Number(a[1]), path).toBeCloseTo(Number(b[1]), 9);
    else expect(legacy(mine), path).toBe(legacy(value));
  }
};

describe("the trees are SCSS's maps", () => {
  for (const f of THEMES)
    it(f.name, async () => {
      const r = await run([{ use: css }, { use: "scss" }, { use: "styled-components" }], f.theme as R, f.themes === undefined ? {} : { themes: f.themes });
      expect(errors(r)).toEqual([]);
      const m = await load(r.outputs.styled["styled/tokens.js"]);
      const sass = sassMaps(r.outputs.scss);
      same(flat(m["vars"]), sass.vars);
      const { scopes, ...theme } = m["theme"] as R;
      same(flat(theme), sass.theme);
      same(flat(scopes as R), sass.scopes);
      expect(Object.keys(scopes as R)).toEqual(sass.names);
      expect(m["providerTheme"]).toEqual({ ...(m["theme"] as R), vars: m["vars"] });
      // every variable is declared by theme.css or an island's file
      const sheets = Object.values(r.outputs as Record<string, R>).flatMap((files) => Object.entries(files as Record<string, string>).filter(([p]) => p.endsWith(".css")).map(([, t]) => t));
      const declared = new Set(sheets.flatMap((t) => [...t.matchAll(/(?<![\w-])(--[\w-]+)\s*:/g)].map((x) => x[1]!)));
      for (const [path, value] of flat(m["vars"])) expect(declared.has(/^var\((--[\w-]+)\)$/.exec(value!)![1]!), `${path}: ${value}`).toBe(true);
    });
});

it("an unknown value is left out of theme, undefined in a scope, and said once", async () => {
  const r = await run([{ use: "styled-components" }], BASE, { themes: THEMES[0]!.themes });
  expect(errors(r)).toEqual([]);
  const m = await load(r.outputs.styled["styled/tokens.js"]);
  expect(m["theme"].colors).toEqual({ accent: "#0a0b0c", red: { base: "#ff0000", "500": "#ee0000" } });
  expect(m["vars"].colors.ext).toBe("var(--df-color-ext)");
  expect(Object.keys(m["theme"].scopes.isle.colors)).toContain("accent");
  expect(m["theme"].scopes.isle.colors.accent).toBeUndefined();
  expect(r.outputs.styled["styled/tokens.d.ts"]).toMatch(/accent: undefined;/);
  const notes = r.messages.filter((x: R) => x.code === "styled-components.unknown-value");
  expect(notes.map((x: R) => [x.level, x.path])).toEqual([["note", "colors.ext"]]);
  expect(notes[0].problem).toContain("the value of colors.ext, colors.accent (in isle), so theme");
});

it("an animation whose keyframes read a token has its text, at the defaults and in each scope", async () => {
  const r = await run([{ use: "styled-components" }], MOVING, { themes: THEMES[1]!.themes });
  expect(errors(r)).toEqual([]);
  expect(r.messages.filter((x: R) => x.code === "styled-components.unknown-value")).toEqual([]);
  const { theme } = await load(r.outputs.styled["styled/tokens.js"]);
  expect(theme.animation.animations).toEqual({ a: "200ms df-k", slow: "200ms df-k", late: "300ms -1000ms df-k 2" });
  expect(theme.scopes["island-one"].animation.animations).toEqual({ a: "300ms df-k", slow: "300ms df-k" });
  expect(theme.scopes["mode-one"].animation.animations).toEqual({ a: "400ms df-k", slow: "400ms df-k" });
});

it("the unknown-value note names three tokens and counts the rest, with every one in its sources", async () => {
  const colors = Object.fromEntries(["a", "b", "c", "d", "e"].map((n) => [n, "currentColor"]));
  const r = await run([{ use: "styled-components" }], { format: 2, colors });
  const [note] = r.messages.filter((x: R) => x.code === "styled-components.unknown-value");
  expect(note.problem).toContain("the value of colors.a, colors.b, colors.c and 2 more, so theme");
  expect(note.sources.map((x: R) => x.path)).toEqual(["colors.a", "colors.b", "colors.c", "colors.d", "colors.e"]);
});

// ---- the declarations against the module

/** A value as TypeScript writes it, `undefined` too. */
const literal = (v: unknown): string => (v === null || typeof v !== "object" ? (v === undefined ? "undefined" : JSON.stringify(v)) : `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}:${literal(x)}`).join(",")}}`);

describe("the declarations are the module's values", () => {
  for (const f of THEMES)
    it(f.name, async () => {
      const list = [{ use: "styled-components" }];
      const r = await run([{ use: css }, ...list], f.theme as R, f.themes === undefined ? {} : { themes: f.themes });
      expect(errors(r)).toEqual([]);
      const m = await load(r.outputs.styled["styled/tokens.js"]);
      const app = appOf(r, [{ use: "css" }, ...list]);
      try {
        const [path, value] = [...flat(m["vars"])][0]!;
        const at = path.split("|").map((k) => `[${JSON.stringify(k)}]`).join("");
        // both ways, so neither has a key or a wider type the other lacks
        writeFileSync(
          join(app.root, "check.ts"),
          `import type { DefaultTheme } from "styled-components";
import type { ProviderTheme, Theme, Vars } from "${PACKAGE}/styled";
import type {} from "${PACKAGE}/styled/default-theme";
const vars = ${literal(m["vars"])} as const;
const theme = ${literal(m["theme"])} as const;
const provider = { ...theme, vars };
declare const declared: { vars: Vars; theme: Theme; provider: ProviderTheme; styled: DefaultTheme };
export const there: [Vars, Theme, ProviderTheme, DefaultTheme] = [vars, theme, provider, provider];
export const back: [typeof vars, typeof theme, typeof provider, typeof provider] = [declared.vars, declared.theme, declared.provider, declared.styled];
type Is<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
export const leaf: Is<Vars${at}, ${JSON.stringify(value)}> = true;
// @ts-expect-error the declared trees are readonly, as the sources are
declared.vars${at} = ${JSON.stringify(value)};
`,
        );
        expect(typecheck(app.root, ["check.ts"], { module: "ESNext", moduleResolution: "Bundler" })).toEqual([]);
      } finally {
        app.remove();
      }
    });
});

it("minified has the same values and no comment", async () => {
  const list = THEMES[0]!.themes;
  const [a, b] = await Promise.all([false, true].map((minify) => run([{ use: "styled-components", minify }], BASE, { themes: list })));
  const [x, y] = await Promise.all([a!, b!].map((r) => load(r.outputs.styled["styled/tokens.js"])));
  expect(JSON.stringify([y!["vars"], y!["theme"]])).toBe(JSON.stringify([x!["vars"], x!["theme"]]));
  for (const f of ["tokens.js", "tokens.d.ts", "default-theme.js", "default-theme.d.ts", "index.js", "index.d.ts"]) expect(b!.outputs.styled[`styled/${f}`], f).not.toMatch(/\/\*(?!#__PURE__)|(^|\s)\/\//);
  expect(b!.outputs.styled["styled/tokens.js"].length).toBeLessThan(a!.outputs.styled["styled/tokens.js"].length);
});

describe("a name the index already has is an error", () => {
  const part = { css: { color: "red" } };
  // core reserves these in every build, before the adapter runs
  for (const [component, name] of [["theme", "Theme"], ["vars", "Vars"], ["global-style", "GlobalStyle"]] as const)
    it(`${component} (core's)`, async () => {
      const r = await run([{ use: "styled-components" }], { format: 2, components: { [component]: part } });
      expect(errors(r).map((m) => [m.code, m.path, m.problem])).toEqual([["name.reserved", `components.${component}`, expect.stringContaining(`as ${name},`)]]);
    });
  for (const [component, name] of [["provider-theme", "ProviderTheme"], ["style-fragment", "StyleFragment"], ["style-fragment-options", "StyleFragmentOptions"]] as const)
    it(component, async () => {
      const r = await run([{ use: "styled-components" }], { format: 2, components: { [component]: part } });
      expect(errors(r).map((m) => [m.code, m.path, m.problem])).toEqual([["name.clash", `components.${component}`, expect.stringContaining(`are both ${name} in styled/index`)]]);
      expect(errors(r)[0]!["fix"]).toMatch(/\(the name is taken only with the styled-components output\)$/);
    });
  it("the list has every name the modules export that no component gives", async () => {
    const element = { import: "@ui/dialog", export: "Content" };
    const theme = { format: 2, colors: { ink: "#111111" }, typography: { mixins: { lead: { css: { fontSize: 20 } } } }, components: { xx: { axes: { kind: { a: { css: { order: 1 } } } }, parts: { root: { ...part, element }, yy: part } } } };
    for (const js of [true, false]) {
      const r = await run([{ use: "styled-components", js }], theme);
      expect(errors(r)).toEqual([]);
      const text = (name: string): string => (r.outputs["styled"] as Record<string, string>)[`styled/${name}.${js ? "d.ts" : "ts"}`]!;
      // `components` declares nothing: what it gives of its own is what it names from `_part`
      const module = (name: string): string[] =>
        (name === "components"
          ? [...text(name).matchAll(/^export (?:type )?\{ ([^}]+) \} from/gm)].flatMap((m) => m[1]!.split(", "))
          : [...text(name).matchAll(/^export (?:declare )?(?:const|type|interface) (\w+)/gm)].map((m) => m[1]!)
        ).filter((n) => !/^xx/i.test(n));
      for (const name of ["_layers", "components", "styles", "tokens", "helpers"]) expect(new Set(module(name)), `${name} ${js}`).toEqual(new Set(OWN.filter(([m]) => m === name).flatMap(([, , names]) => names)));
    }
  });
  it("but a part and another part's props type share a module, and a type and a value can", async () => {
    const list = [{ use: "styled-components" }, { use: "styled-components", name: "styled-ts", js: false }];
    const r = await run(list, { format: 2, components: { button: part, "button-props": part, "part-component": part } });
    expect(errors(r)).toEqual([]);
    // each component is a module of its own, and the barrel still gives each name as a value and as a type
    const app = appOf(r, list);
    try {
      const use = ["styled", "styled-ts/styled"].map((path, i) => `import { ButtonProps as V${i}, PartComponent as P${i} } from "${PACKAGE}/${path}";\nimport type { ButtonProps as T${i}, PartComponent as C${i} } from "${PACKAGE}/${path}";\nexport const t${i}: T${i} = { instance: undefined };\nexport const c${i}: C${i}<"div", object> = V${i};\nexport const p${i} = <><V${i} /><P${i} /></>;\n`).join("");
      writeFileSync(join(app.root, "use.tsx"), use);
      for (const options of [{ module: "NodeNext", moduleResolution: "NodeNext" }, { module: "ESNext", moduleResolution: "Bundler" }]) expect(typecheck(app.root, ["use.tsx"], options)).toEqual([]);
      // the types say each is a value, so the JavaScript has it
      const got = app.node("names.mjs", `import * as s from "${PACKAGE}/styled";\nprocess.stdout.write([s.Button, s.ButtonProps, s.PartComponent].map((x) => x?.displayName).join());\n`);
      expect([got.stderr, got.stdout]).toEqual(["", "Button,ButtonProps,PartComponent"]);
    } finally {
      app.remove();
    }
  });
  it("a part called props beside its component's own props type", async () => {
    for (const js of [true, false]) {
      const list = [{ use: "styled-components", js }];
      const app = appOf(await run(list, { format: 2, components: { dialog: { parts: { root: part, props: part } } } }), list);
      try {
        writeFileSync(join(app.root, "use.tsx"), `import { Dialog, DialogProps } from "${PACKAGE}/styled";\nimport type { DialogProps as T, DialogPropsProps } from "${PACKAGE}/styled";\nexport const t: T = { instance: undefined };\nexport const u: DialogPropsProps = {};\nexport const p = <><Dialog /><DialogProps /></>;\n`);
        expect(typecheck(app.root, ["use.tsx"], { module: "ESNext", moduleResolution: "Bundler" }), String(js)).toEqual([]);
      } finally {
        app.remove();
      }
    }
  });
});

// ---- default-theme in an app whose tsconfig includes the theme's folder

describe("default-theme under an include that matches the theme's folder", () => {
  let root: string;
  let apps: App[];
  beforeAll(async () => {
    // two themes' folders inside the app's own, as `./refract/` is; their tokens differ
    const list = [{ use: "styled-components" }];
    apps = [];
    for (const colors of [{ ink: "#111111" }, { paper: "#eeeeee" }]) apps.push(appOf(await run(list, { format: 2, colors }), list));
    root = apps[0]!.root;
    cpSync(apps[0]!.folder, join(root, "refract"), { recursive: true });
  });
  afterAll(() => apps.forEach((a) => a.remove()));

  const tsc = (source: string, exclude?: string[]): string => {
    writeFileSync(join(root, "page.ts"), source);
    writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { module: "ESNext", moduleResolution: "Bundler", target: "ES2022", strict: true, noEmit: true, skipLibCheck: true, types: [] }, include: ["**/*.ts", "**/*.tsx"], ...(exclude && { exclude: ["node_modules", ...exclude] }) }));
    return spawnSync(process.execPath, [createRequire(import.meta.url).resolve("typescript/bin/tsc"), "-p", "tsconfig.json"], { cwd: root, encoding: "utf8" }).stdout;
  };
  const page = (token: string, from?: string): string => `import { styled } from "styled-components";
${from === undefined ? "" : `import type {} from "./${from}/styled/default-theme";\n`}export const Note = styled.p\`
  color: \${(p) => p.theme.vars.colors.${token}};
\`;
`;

  it("types props.theme with no import, and not once the folder is excluded", () => {
    expect(tsc(page("ink"))).toBe("");
    expect(tsc(page("ink"), ["refract"])).toContain("TS2339");
    expect(tsc(page("ink", "refract"), ["refract"])).toBe("");
  });
  it("with two themes, an import picks one only when the folders are excluded", () => {
    cpSync(apps[1]!.folder, join(root, "second"), { recursive: true });
    // both load: one theme's tokens are lost, with no word of it under skipLibCheck
    expect(tsc(page("ink"))).toBe("");
    expect(tsc(page("paper"))).toContain("TS2339");
    expect(tsc(page("paper", "second"), ["refract", "second"])).toBe("");
    expect(tsc(page("ink", "second"), ["refract", "second"])).toContain("TS2339");
  });
});

// ---- the types, as an app's compiler reads them

const APP = (from: string): string => `import { styled } from "styled-components";
import { Button, ButtonIcon, GlobalStyle, buttonClass, buttonStyles, mixins, portalHost, portalProps, providerTheme, scope, theme, vars } from "${from}";
import type { ProviderTheme, Theme, Vars } from "${from}";

export const Layout = ({ children }: { children: string }) => (
  <html {...scope({ theme: "dark" })}>
    <body>
      <GlobalStyle />
      {children}
    </body>
  </html>
);
export const buttons = (
  <>
    <Button kind="soft">Save</Button>
    <Button kind="outline" position="first" {...scope({ tone: "danger" })}>
      <ButtonIcon /> Delete
    </Button>
    <Button aria-pressed>Bold</Button>
  </>
);
const Card = styled.article\`
  \${mixins.typography("control")}
  padding: \${vars.layout.spacing["control-x"]};
  border-radius: \${vars.borders.radius.control};
  background: \${vars.colors.surface.raised};
  box-shadow: 0 1px 2px \${vars.colors.neutral[900]};
\`;
const CardAction = styled.a\`
  \${buttonStyles.root()}
  \${buttonStyles.root({ kind: "soft" })}
\`;
export const card = (
  <Card>
    <CardAction />
  </Card>
);
export const note = (p: ProviderTheme, t: Theme, v: Vars): string[] => [p.vars.colors.accent.base, t.colors.accent.base, v.colors.accent.base, theme.colors.accent.base, providerTheme.colors.white];
export const others = [buttonClass.root({ kind: "soft" }), portalHost(), portalProps(null)];
// @ts-expect-error no such token
export const nope = vars.colors.nope;
`;
const PROVIDED = (from: string, augmented: boolean): string => `import { styled, ThemeProvider } from "styled-components";
import { providerTheme } from "${from}";
${augmented ? `import "${from}/default-theme";\n` : ""}
const Note = styled.p\`
  color: \${${augmented ? "(p) => p.theme.vars.colors.accent.base" : '"red"'}};
  background: \${${augmented ? "(p) => p.theme.colors.white" : '"blue"'}};
\`;
export const app = (
  <ThemeProvider theme={providerTheme}>
    <Note />
  </ThemeProvider>
);
export const Wrong = styled.p\`
  color: \${(p) =>
    // @ts-expect-error ${augmented ? "no such token" : "without the import the theme is not typed"}
    ${augmented ? "p.theme.vars.colors.nope" : "p.theme.vars.colors"}};
\`;
`;
const RESOLUTIONS = [["NodeNext", { module: "NodeNext", moduleResolution: "NodeNext" }], ["Bundler", { module: "ESNext", moduleResolution: "Bundler" }]] as const;
const BOTH = [{ use: "styled-components" }, { use: "styled-components", name: "styled-ts", js: false }];

describe("an app", () => {
  let app: App;
  beforeAll(async () => {
    app = appOf(await run([{ use: css }, ...BOTH], worked), [{ use: "css" }, ...BOTH]);
  });
  afterAll(() => app.remove());

  for (const [name, from] of [["declarations", `${PACKAGE}/styled`], ["sources", `${PACKAGE}/styled-ts/styled`]] as const)
    for (const [mode, options] of RESOLUTIONS)
      it(`type-checks the usage examples on the ${name} (${mode}), with and without default-theme`, () => {
        writeFileSync(join(app.root, "use.tsx"), APP(from));
        for (const augmented of [false, true]) {
          writeFileSync(join(app.root, "provided.tsx"), PROVIDED(from, augmented));
          expect(typecheck(app.root, ["use.tsx", "provided.tsx"], options), String(augmented)).toEqual([]);
        }
      });

  for (const flags of [[], ["--conditions=react-server"]])
    it(`loads in plain Node ${flags.join(" ")}, default-theme too, and scope() is the main entry's`, () => {
      writeFileSync(
        join(app.root, "load.mjs"),
        `import * as styled from "${PACKAGE}/styled";
import * as main from "${PACKAGE}";
await import("${PACKAGE}/styled/default-theme");
const given = [{ theme: "dark" }, { tone: "danger", size: "lg" }, undefined];
process.stdout.write(JSON.stringify({ mine: given.map((g) => styled.scope(g)), theirs: given.map((g) => main.scope(g)), vars: styled.vars.colors.white, data: styled.theme.layers === undefined, same: [styled.portalProps === main.portalProps, styled.portalHost === main.portalHost] }));
`,
      );
      const r = spawnSync(process.execPath, [...flags, "load.mjs"], { cwd: app.root, encoding: "utf8" });
      expect([r.status, r.stderr]).toEqual([0, ""]);
      const got = JSON.parse(r.stdout) as R;
      expect(got["mine"]).toEqual(got["theirs"]);
      expect(got["mine"][0]).toEqual({ "data-df-theme": "dark" });
      expect([got["vars"], got["data"], got["same"]]).toEqual(["var(--df-color-white)", true, [true, true]]);
    });

  const entry = (name: string, source: string): string => {
    writeFileSync(join(app.root, name), source);
    return join(app.root, name);
  };
  const esb = async (file: string): Promise<string> => (await esbuild({ entryPoints: [file], bundle: true, write: false, format: "esm", external: ["styled-components", "react"], define: { "process.env.NODE_ENV": '"production"' } })).outputFiles[0]!.text;
  // `moduleSideEffects: false` is what the printed package.json says of its modules
  const roll = async (file: string): Promise<string> => {
    const b = await rollup({ input: file, external: ["styled-components", "react"], treeshake: { moduleSideEffects: false }, plugins: [{ name: "resolve", resolveId: (id, from) => (id.startsWith(PACKAGE) ? join(app.folder, "styled/index.js") : id.startsWith(".") ? join(dirname(from!), id) : null) }] });
    return (await b.generate({ format: "es" })).output[0].code;
  };
  it("esbuild resolves the default-theme import, to nothing", async () => {
    expect(await esb(entry("augment.js", `import "${PACKAGE}/styled/default-theme";\nconsole.log(1);\n`))).toMatch(/^(\/\/.*\n)*console\.log\(1\);\n$/);
  });
  for (const [bundler, bundle] of [["esbuild", esb], ["Rollup", roll]] as const)
    it(`${bundler}: a bundle holds only the tree it reads`, async () => {
      const of = async (name: string): Promise<string> => bundle(entry(`${name}.js`, `import { ${name} } from "${PACKAGE}/styled";\nconsole.log(${name});\n`));
      const [v, t, p, l] = await Promise.all(["vars", "theme", "providerTheme", "LAYERS"].map(of));
      const has = (code: string): boolean[] => [code.includes("var(--df-color-white)"), /scopes: \{/.test(code), code.includes("Object.assign"), /["']styled-components["']/.test(code)];
      expect(has(v!), "vars").toEqual([true, false, false, false]);
      expect(v).not.toMatch(/#[0-9a-f]{6}\b/i);
      expect(has(t!), "theme").toEqual([false, true, false, false]);
      expect(has(p!), "providerTheme").toEqual([true, true, true, false]);
      expect(has(l!), "LAYERS").toEqual([false, false, false, false]);
    });
});

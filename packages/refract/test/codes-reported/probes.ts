// Small themes and command lines of the codes the corpus doesn't print and no other test reaches: each is named by its code, and the run must print that code from it.
import { truncateSync } from "node:fs";
import { join } from "node:path";

type Dict = Record<string, unknown>;

const theme = (rest: Dict): string => JSON.stringify({ format: 2, colors: { ink: "#111111" }, ...rest });
const config = (rest: Dict = {}): string => JSON.stringify({ themes: [{ name: "main", theme: "./theme.json" }], adapters: [{ use: "css" }], ...rest });
const built = (rest: Dict, settings?: Dict): Probe => ({ files: { "theme.json": theme(rest), "refract.config.json": config(settings) }, argv: ["build"] });
const element = (key: string, entry: Dict = { css: { margin: "0" } }): Probe => built({ globals: { elements: { [key]: entry } } });
const box = (part: Dict, rest: Dict = {}): Probe => built({ ...rest, components: { box: part } });
const imported = (document: Dict, resolver?: Dict): Probe => ({
  files: resolver === undefined ? { "tokens.json": JSON.stringify(document) } : { "resolver.json": JSON.stringify(resolver), "tokens.json": JSON.stringify(document) },
  argv: ["import", resolver === undefined ? "tokens.json" : "resolver.json"],
});
const brandColour = { $type: "color", $value: { colorSpace: "srgb", components: [0.2, 0.3, 0.4] } };

export interface Probe {
  files: Record<string, string>;
  argv: string[];
  /** Done in the project folder before the run. */
  setup?: (dir: string) => void;
}

export const PROBES: Record<string, () => Probe> = {
  // two selector keys whose hashes start with the same five characters
  "name.hash-lengthened": () => built({ modes: { contrast: { values: ["normal", "more"] } }, globals: { elements: Object.fromEntries([".a11348", ".a18711"].map((k) => [k, { css: { margin: "0" }, when: [{ if: { mode: { contrast: "more" } }, css: { margin: "1px" } }] }])) } }),
  "build.scoped-root": () => built({ globals: { reducedMotion: "scoped" } }),
  "shape.selector": () => element("a["),
  "shape.selector-state": () => element("a:hover"),
  "build.pseudo-key": () => element("p::before", { css: { margin: "0" }, pseudo: { after: { css: { margin: "0" } } } }),
  "cascade.mode-hides": () => box({ css: { padding: 1 }, when: [{ if: { mode: { contrast: "more" } }, css: { paddingLeft: 2 } }] }, { modes: { contrast: { values: ["normal", "more"] } } }),
  "cascade.mode-unlisted": () => box({ css: {}, when: [{ if: { mode: { contrast: "more" } }, css: { color: "red" } }] }, { modes: { contrast: { values: ["normal", "more"] } } }),
  "cascade.sets-conflict": () => box({ css: { color: "red" }, axes: { loud: { yes: { sets: { theme: "dark" } } }, quiet: { yes: { sets: { theme: "light" } } } } }, { modes: { theme: { values: ["light", "dark"] } } }),
  "cascade.mode-name-clash": () =>
    box(
      { css: {}, vars: { color: "red" }, when: [{ if: { mode: { contrast: "more" } }, css: { color: "blue" }, vars: { color: "green" } }] },
      { modes: { contrast: { values: ["normal", "more"] } } },
    ),
  "config.adapters-empty": () => built({}, { adapters: [] }),
  "cli.init-exists": () => ({ files: { "theme.ts": "export default {};\n", "theme.json": "{}" }, argv: ["init", "--force"] }),
  "cli.fonts-import-kept": () => ({ files: { "theme.json": theme({}), "refract.config.json": config(), "src/app.css": '@import "@refract-theme/fonts.css";\n' }, argv: ["build"] }),
  "import.ref-refused": () => imported({}, { version: "2025.10", sets: { base: { sources: [{ $ref: "https://example.com/tokens.json" }] } }, resolutionOrder: [{ $ref: "#/sets/base" }] }),
  // a sparse file: its size is all the check reads
  "import.too-big": () => ({
    files: { "resolver.json": JSON.stringify({ version: "2025.10", sets: { base: { sources: [{ $ref: "tokens.json" }] } }, resolutionOrder: [{ $ref: "#/sets/base" }] }), "tokens.json": "" },
    argv: ["import", "resolver.json"],
    setup: (dir) => truncateSync(join(dir, "tokens.json"), 50 * 1024 * 1024 + 1),
  }),
  "import.order-ignored": () =>
    imported({ brand: brandColour }, { version: "2025.10", sets: { base: { sources: [{ $ref: "tokens.json" }] } }, resolutionOrder: [{ $ref: "#/sets/base" }], $extensions: { "com.refractkit.profile": { version: 2, order: "colors" } } }),
  "import.scheme-guessed": () =>
    imported(
      { brand: brandColour },
      { version: "2025.10", sets: { base: { sources: [{ $ref: "tokens.json" }] } }, modifiers: { theme: { contexts: { day: [], night: [] }, default: "day" } }, resolutionOrder: [{ $ref: "#/sets/base" }, { $ref: "#/modifiers/theme" }] },
    ),
  "import.brands": () =>
    imported(
      { brand: brandColour },
      { version: "2025.10", sets: { base: { sources: [{ $ref: "tokens.json" }] } }, modifiers: { brand: { contexts: { default: [], acme: [{ brand: { ...brandColour, $value: { colorSpace: "srgb", components: [1, 0, 0] } } }] }, default: "default" } }, resolutionOrder: [{ $ref: "#/sets/base" }, { $ref: "#/modifiers/brand" }] },
    ),
  "import.brand-modes": () =>
    imported(
      { brand: brandColour },
      {
        version: "2025.10",
        sets: { base: { sources: [{ $ref: "tokens.json" }] } },
        modifiers: {
          theme: { contexts: { light: [], dark: [{ brand: { ...brandColour, $value: { colorSpace: "srgb", components: [0, 0, 0] } } }] }, default: "light" },
          brand: { contexts: { default: [], acme: [{ brand: { ...brandColour, $value: { colorSpace: "srgb", components: [1, 0, 0] } } }] }, default: "default" },
        },
        resolutionOrder: [{ $ref: "#/sets/base" }, { $ref: "#/modifiers/theme" }, { $ref: "#/modifiers/brand" }],
      },
    ),
};

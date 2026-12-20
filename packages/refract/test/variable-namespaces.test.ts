// M1.T6.S26 (step 180): a token's variable is `--<prefix>-<namespace>-<rest>` (ADR 0010 decision 6, Q1013); the manifest's `tokens` map spells it, and what is not a token's variable keeps its name.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import { checkPrintedNames, toggleNames, tokenNames } from "../src/core/build/hooks";
import { namespaceTable } from "../src/core/subsystem";
import { SUBSYSTEMS } from "../src/subsystems/index";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe("the manifest's tokens map (Q1013)", () => {
  it("gives each token its namespaced variable; a slot with no namespace keeps its path; a keyframes token has no variable", async () => {
    const theme = {
      format: 2,
      colors: { brand: { 600: "#336699" }, font: { body: "#222222" } },
      typography: { fontFamily: { body: "Inter, sans-serif" }, fontSize: { base: 1, md: 1.25 } },
      layout: { spacing: { md: 16 } },
      effects: { zIndex: { modal: 100 } },
      animation: { duration: { fast: 100 }, keyframes: { spin: { from: { opacity: 0 }, to: { opacity: 1 } } }, transitions: { fade: { property: "opacity", duration: 200 } } },
    };
    const r = await build(theme as never, { prefix: "df", adapters: [] } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const tokens = (JSON.parse(r.files["manifest.json"] as string) as R).tokens as Record<string, { variable: string | null }>;
    const variable = (p: string): string | null | undefined => tokens[p]?.variable;
    expect(variable("colors.brand.600")).toBe("--df-color-brand-600");
    expect(variable("colors.font.body"), "a colour named font is no clash").toBe("--df-color-font-body");
    expect(variable("typography.fontFamily.body")).toBe("--df-font-body");
    expect(variable("typography.fontSize.md")).toBe("--df-text-md");
    expect(variable("layout.spacing.md")).toBe("--df-spacing-md");
    expect(variable("effects.zIndex.modal")).toBe("--df-z-modal");
    expect(variable("animation.duration.fast")).toBe("--df-duration-fast");
    expect(variable("animation.keyframes.spin")).toBeNull();
    expect(variable("animation.transitions.fade")).toBe("--df-transition-fade");
  });
  it("two real slots under one namespace print one name: the clash error names both paths", async () => {
    const r = await build({ format: 2, typography: { fontFamily: { "weight-bold": "Inter" }, fontWeight: { bold: 700 } } } as never, { prefix: "df", adapters: [] } as never);
    const clash = r.messages.filter((m) => m.code === "name.clash");
    expect(clash).toHaveLength(1);
    expect(clash[0]!.problem).toContain("typography.fontFamily.weight-bold");
    expect(clash[0]!.problem).toContain("typography.fontWeight.bold");
    expect(clash[0]!.problem).toContain("--df-font-weight-bold");
  });
  it("a keyframes token beside an animation of the same name is no clash (a keyframes token prints no variable)", async () => {
    const r = await build({ format: 2, animation: { duration: { x: 100 }, keyframes: { spin: { from: { opacity: 0 }, to: { opacity: 1 } } }, animations: { spin: { keyframes: "spin", duration: 1000 } } } } as never, { prefix: "df", adapters: [] } as never);
    expect(r.messages.filter((m) => m.code === "name.clash")).toEqual([]);
  });
});

describe("every printed name meets the clash pass (ADR 0001: in every kind of name)", () => {
  const theme = (varName: string, extra: R = {}) => ({
    format: 2,
    typography: { fontSize: { sm: 0.875, md: 1 } },
    layout: { spacing: { sm: 4 } },
    components: { text: { parts: { root: { vars: { [varName]: { ref: "layout.spacing.sm" } }, css: { paddingInline: { local: varName } } } } } },
    ...extra,
  });
  it("a component `text` with `vars: { sm }` beside `typography.fontSize.sm` fails with name.clash naming both", async () => {
    const r = await build(theme("sm") as never, { prefix: "df", adapters: [] } as never);
    const clash = r.messages.filter((m) => m.code === "name.clash");
    expect(clash).toHaveLength(1);
    expect(clash[0]!.problem).toContain("components.text.sm");
    expect(clash[0]!.problem).toContain("typography.fontSize.sm");
    expect(clash[0]!.problem).toContain("--df-text-sm");
  });
  it("a component `text` with `vars: { gap }` and no `typography.fontSize.gap` builds", async () => {
    const r = await build(theme("gap") as never, { prefix: "df", adapters: [] } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  });
});

describe("the namespaces the subsystems declare (the table of ADR 0010 decision 6)", () => {
  it.each([
    ["colors", "color"],
    ["typography.fontFamily", "font"],
    ["typography.fontSize", "text"],
    ["typography.fontWeight", "font-weight"],
    ["typography.lineHeight", "leading"],
    ["typography.letterSpacing", "tracking"],
    ["typography.textTransform", "text-transform"],
    ["layout.spacing", "spacing"],
    ["layout.gutters", "gutter"],
    ["layout.sizes", "sizes"],
    ["layout.aspectRatio", "aspect"],
    ["borders.width", "border-width"],
    ["borders.radius", "radius"],
    ["borders.offset", "outline-offset"],
    ["borders.style", "border-style"],
    ["effects.shadow", "shadow"],
    ["effects.opacity", "opacity"],
    ["effects.blur", "blur"],
    ["effects.zIndex", "z"],
    ["effects.gradient", "gradient"],
    ["animation.duration", "duration"],
    ["animation.delay", "delay"],
    ["animation.easing", "ease"],
    ["animation.keyframes", "animate"],
    ["animation.animations", "animate"],
    ["animation.transitions", "transition"],
  ])("%s prints under %s", (slot, namespace) => {
    expect(namespaceTable(SUBSYSTEMS)[slot]).toBe(namespace);
  });
  it("lists no slot beyond the table", () => {
    expect(Object.keys(namespaceTable(SUBSYSTEMS))).toHaveLength(26);
  });
});

describe("the clash fix says why", () => {
  it("two slots whose namespaces share a prefix: the fix names both slots and namespaces", async () => {
    const r = await build({ format: 2, typography: { fontFamily: { "weight-bold": "Inter" }, fontWeight: { bold: 700 } } } as never, { prefix: "df", adapters: [] } as never);
    const fix = r.messages.find((m) => m.code === "name.clash")!.fix;
    expect(fix).toContain("`typography.fontFamily` prints under `font`");
    expect(fix).toContain("`typography.fontWeight` prints under `font-weight`");
    expect(fix).toContain("`--df-font-weight-bold`");
  });
  it("a toggle against a token: the fix says the mode's toggle spells the token's name", () => {
    const modes = { size: { order: 0, kind: "values", values: ["sm", "md"], default: "md" } } as never;
    const tokens = [{ path: "x.sm", kind: "length" }] as never;
    const m = checkPrintedNames([...tokenNames(tokens, "df", { x: "size" }), ...toggleNames(modes, "df")], new Map());
    expect(m).toHaveLength(1);
    expect(m[0]!.fix).toContain("the mode's toggle spells the token's name");
    expect(m[0]!.fix).toContain("`--df-size-sm`");
  });
});

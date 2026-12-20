// M1.T6.S26 (step 180): what is not a token's variable keeps its name (a toggle, a component-local variable, a generated part variable), and an `external` name is the other system's (ADR 0010 decision 6, Q1013).
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe("the names that are not a token's variable", () => {
  it("a toggle, a component-local variable and a generated part variable keep their names beside namespaced tokens", async () => {
    const theme = (await import(pathToFileURL(golden("extras", "theme", "extras.ts")).href)).default as R;
    const r = await build(theme as never, { prefix: "ex", adapters: [{ use: "css", skip: ["keyframes", "animation", "transition"] }] } as never, { adapters: { css } } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const text = r.outputs["css"]!["theme.css"] as string;
    expect(text).toContain("--ex-density-compact:"); // a toggle
    expect(text).toContain("--ex-card-pad:"); // a component-local variable
    expect(text).toContain("--_ex-card-header-padding-block:"); // a generated part variable
    expect(text).toContain("--ex-spacing-sm:"); // a token, on its namespace
    expect(text).not.toContain("--ex-layout-spacing-");
  });
  it("a path-form external takes the build's table under external.prefix (Q1022)", async () => {
    const r = await build({ format: 2, external: { prefix: "host" }, colors: { page: { external: "colors.surface" }, spacing: { external: "layout.spacing.md" } } } as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const text = r.outputs["css"]!["theme.css"] as string;
    expect(text).toContain("--df-color-page: var(--host-color-surface);");
    expect(text).toContain("--df-color-spacing: var(--host-spacing-md);");
  });
});

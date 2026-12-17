import { describe, expect, it } from "vitest";
import { local, ref, tokens } from "../src/index";
import { checkShape } from "../src/core/schema/index";
import { RawTheme } from "../src/subsystems/index";
import type { RawThemeInput } from "../src/index";

describe("a theme written with satisfies", () => {
  it("passes the shape check", () => expect(checkShape(RawTheme, { format: 2, colors: { brand: "#0af" } } satisfies RawThemeInput)).toEqual([]));
});

describe("ref and local", () => {
  it("build plain objects", () => {
    expect(ref("colors.brand")).toEqual({ ref: "colors.brand" });
    expect(local("pad")).toEqual({ local: "pad" });
  });
});

describe("tokens tag", () => {
  it("builds a join", () => {
    expect(tokens`calc(-1 * ${ref("borders.width.thin")})`).toEqual({ join: ["calc(-1 * ", { ref: "borders.width.thin" }, ")"] });
    expect(tokens`${ref("a.b")}`).toEqual({ join: [{ ref: "a.b" }] });
  });
  it("flattens a nested join and concatenates text", () => {
    expect(tokens`a ${"b"} ${tokens`c ${ref("x.y")}`}`).toEqual({ join: ["a b c ", { ref: "x.y" }] });
  });
  it("keeps numbers as numbers", () => {
    expect(tokens`${1}px ${ref("a.b")}${2}`).toEqual({ join: [1, "px ", { ref: "a.b" }, 2] });
  });
  it("takes local() in a declaration join", () => expect(tokens`${local("pad")}px`).toEqual({ join: [{ local: "pad" }, "px"] }));
});

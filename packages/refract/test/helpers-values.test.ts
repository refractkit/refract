import { describe, expect, it } from "vitest";
import { defineTheme, local, ref, tokens } from "../src/index";
import { checkShape } from "../src/core/schema/index";
import { RawTheme } from "../src/subsystems/index";

describe("defineTheme", () => {
  it("injects format first", () => {
    const t = defineTheme({ colors: { brand: "#0af" } });
    expect(t).toEqual({ format: 2, colors: { brand: "#0af" } });
    expect(Object.keys(t)[0]).toBe("format");
  });
  it("passes the shape check", () => expect(checkShape(RawTheme, defineTheme({ colors: { brand: "#0af" } }))).toEqual([]));
  it("keeps a format the author wrote", () => {
    // @ts-expect-error format 3 is a type error; the check reports it
    expect(defineTheme({ format: 3, colors: {} }).format).toBe(3);
  });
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

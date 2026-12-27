// Step 295 item 1: a CSS function in a shadow length builds and prints as written; it used to throw in the CSS adapter's number printer.
// Also item 2: the forms the colour error suggests (tokens`Canvas`, { join: ["Canvas"] }, { var: "--x" }) build and print as written.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { tokens } from "@refractkit/core";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const sheet = async (theme: R) => {
  const r = await build({ format: 2, colors: { ink: "#112233" }, ...theme } as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
  return { messages: r.messages, text: ((r.outputs["css"] ?? {}) as Record<string, string>)["theme.css"] ?? "" };
};
const decl = (text: string, name: string): string | undefined => new RegExp(`${name}: ([^;]+);`).exec(text)?.[1];
const ink = { ref: "colors.ink" };
const errors = (m: { level: string }[]) => m.filter((x) => x.level === "error");

describe("a CSS function in a shadow length", () => {
  it("calc() in offsetY prints the whole declaration", async () => {
    const { messages, text } = await sheet({ effects: { shadow: { c: { offsetY: "calc(1px + 1px)", blur: 2, color: ink } } } });
    expect(errors(messages)).toEqual([]);
    expect(decl(text, "--df-shadow-c")).toBe("0 calc(1px + 1px) 2px var(--df-color-ink)");
  });
  it("clamp() in blur prints the whole declaration", async () => {
    const { messages, text } = await sheet({ effects: { shadow: { c: { offsetY: 1, blur: "clamp(1px, 1vw, 4px)", color: ink } } } });
    expect(errors(messages)).toEqual([]);
    expect(decl(text, "--df-shadow-c")).toBe("0 1px clamp(1px, 1vw, 4px) var(--df-color-ink)");
  });
  it("a spread and two layers", async () => {
    const { messages, text } = await sheet({ effects: { shadow: { c: [{ offsetY: "calc(1px + 1px)", blur: 2, spread: "min(2px, 1vw)", color: ink }, { offsetY: 4, blur: "clamp(1px, 1vw, 4px)", color: ink }] } } });
    expect(errors(messages)).toEqual([]);
    expect(decl(text, "--df-shadow-c")).toBe("0 calc(1px + 1px) 2px min(2px, 1vw) var(--df-color-ink), 0 4px clamp(1px, 1vw, 4px) var(--df-color-ink)");
  });
  it("a shadow field written { var } prints (the form the literal-var message suggests)", async () => {
    const { messages, text } = await sheet({ effects: { shadow: { c: { offsetY: { var: "--y" }, blur: 2, spread: 1, color: ink } } } });
    expect(errors(messages)).toEqual([]);
    expect(messages.map((m) => m.code)).not.toContain("css.no-form");
    expect(decl(text, "--df-shadow-c")).toBe("0 var(--y) 2px 1px var(--df-color-ink)");
  });
});

describe("the forms the colour error suggests build", () => {
  it("tokens`Canvas` and { join: [\"Canvas\"] } print Canvas", async () => {
    for (const v of [tokens`Canvas`, { join: ["Canvas"] }]) {
      const { messages, text } = await sheet({ colors: { c: v } });
      expect(errors(messages)).toEqual([]);
      expect(decl(text, "--df-color-c")).toBe("Canvas");
    }
  });
  it("{ var: \"--x\" } prints var(--x)", async () => {
    const { messages, text } = await sheet({ colors: { c: { var: "--x" } } });
    expect(errors(messages)).toEqual([]);
    expect(decl(text, "--df-color-c")).toBe("var(--x)");
  });
});

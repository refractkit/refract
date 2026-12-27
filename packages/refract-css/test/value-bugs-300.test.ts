// Step 300 (S68): the CSS side of the value bugs. Each test failed before its fix (the shadow `var` colour already built after step 295: its test keeps it so).
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { add, multiply, ref, tokens } from "@refractkit/core";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const sheet = async (theme: R) => {
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
  return { messages: r.messages, text: ((r.outputs["css"] ?? {}) as Record<string, string>)["theme.css"] ?? "" };
};
const decl = (text: string, name: string): string | undefined => new RegExp(`${name}: ([^;]+);`).exec(text)?.[1];
const errors = (m: { level: string }[]) => m.filter((x) => x.level === "error");

describe("a radius { literal }", () => {
  it("prints as written", async () => {
    const { messages, text } = await sheet({ borders: { radius: { l: { literal: "50% / 10%" }, m: { literal: "10px 20px / 5px" } } } });
    expect(errors(messages)).toEqual([]);
    expect(decl(text, "--df-radius-l")).toBe("50% / 10%");
    expect(decl(text, "--df-radius-m")).toBe("10px 20px / 5px");
  });
});

describe("add on a time", () => {
  it("prints the time string as written, also after a first step", async () => {
    const { messages, text } = await sheet({ animation: { duration: { base: 200, a: add("animation.duration", "50ms"), c: add(multiply("animation.duration", 2), "50ms") } } });
    expect(errors(messages)).toEqual([]);
    expect(decl(text, "--df-duration-c")).toBe("calc(calc(var(--df-duration) * 2) + 50ms)");
    expect(decl(text, "--df-duration-a")).toBe("calc(var(--df-duration) + 50ms)");
  });
});

describe("a shadow colour written { var }", () => {
  it("prints var(--x) and drops nothing", async () => {
    const { messages, text } = await sheet({ effects: { shadow: { a: { offsetY: 2, blur: 4, color: { var: "--x" } } } } });
    expect(errors(messages)).toEqual([]);
    expect(messages.map((m) => m.code)).not.toContain("css.no-form");
    expect(decl(text, "--df-shadow-a")).toBe("0 2px 4px var(--x)");
  });
});

describe("a keyframes alias", () => {
  const frames = { f: { from: { opacity: 0 }, to: { opacity: 1 } }, g: ref("animation.keyframes.f") };
  it("prints one @keyframes block, and an animation reading the alias names the original", async () => {
    const { messages, text } = await sheet({ animation: { keyframes: frames, animations: { a: { keyframes: ref("animation.keyframes.g"), duration: 200 } } } });
    expect(errors(messages)).toEqual([]);
    expect(text.match(/@keyframes /g)?.length).toBe(1);
    expect(text).toContain("@keyframes df-f");
    expect(decl(text, "--df-animate-a")).toContain("df-f");
    expect(decl(text, "--df-animate-a")).not.toContain("df-g");
  });
});

describe("tokens`…` in the light cell of a colour pair", () => {
  it("prints Canvas in light and black in dark", async () => {
    const { messages, text } = await sheet({ colors: { edge: [tokens`Canvas`, "#000"] } });
    expect(errors(messages)).toEqual([]);
    expect(decl(text, "--df-color-edge")).toBe("Canvas");
    expect(/prefers-color-scheme: dark[\s\S]*?--df-color-edge: ([^;]+);/.exec(text)?.[1]).toBe("oklch(0 0 0)");
  });
});

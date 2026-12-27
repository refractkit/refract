// Step 307 (M1.T9.S74) item 2: plain DTCG 2025.10's gradient is its stops only, so a gradient's angle is not in the plain file and the build says so once, naming the token; `profile: true` carries it.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { dtcg } from "../src/index.ts";

const theme = { format: 2, colors: { a: "#112233", b: "#445566" }, effects: { gradient: { brand: { angle: 135, stops: [{ color: { ref: "colors.a" }, position: 0 }, { color: { ref: "colors.b" }, position: 1 }] }, flat: { stops: [{ color: { ref: "colors.a" }, position: 0 }, { color: { ref: "colors.b" }, position: 1 }] } } } };
const go = (instance: object) => build(theme as never, { prefix: "df", adapters: [instance] } as never, { adapters: { dtcg } } as never);

describe("a gradient's angle", () => {
  it("plain: one note naming the gradient that has one, none for a gradient without", async () => {
    const r = await go({ use: "dtcg" });
    const notes = r.messages.filter((m) => m.code === "dtcg.field-dropped");
    expect(notes).toHaveLength(1);
    expect(notes[0]!.problem).toContain("effects.gradient.brand");
    expect(notes[0]!.problem).toContain("angle");
    expect(notes[0]!.level).toBe("note");
  });
  it("with the profile: carried, no note", async () => {
    const r = await go({ use: "dtcg", profile: true });
    expect(r.messages.filter((m) => m.code === "dtcg.field-dropped")).toEqual([]);
    expect(JSON.stringify(r.outputs)).toContain("\\\"angle\\\": 135");
  });
});

describe("a radial gradient's type (F5)", () => {
  it("is named in the note", async () => {
    const t = { ...theme, effects: { gradient: { rad: { type: "radial", stops: [{ color: { ref: "colors.a" }, position: 0 }, { color: { ref: "colors.b" }, position: 1 }] } } } };
    const r = await build(t as never, { prefix: "df", adapters: [{ use: "dtcg" }] } as never, { adapters: { dtcg } } as never);
    const n = r.messages.filter((m) => m.code === "dtcg.field-dropped");
    expect(n).toHaveLength(1);
    expect(n[0]!.problem).toContain("type");
  });
  it("an animation that reads the left-out keyframes says so", async () => {
    const kf = { from: { transform: "rotate(0deg)" }, to: { transform: "rotate(45deg)" } };
    const r = await build({ format: 2, animation: { keyframes: { spin: kf }, animations: { go: { keyframes: { ref: "animation.keyframes.spin" }, duration: 200 } } } } as never, { prefix: "df", adapters: ["dtcg"] } as never, { adapters: { dtcg } } as never);
    expect(r.messages.find((m) => m.code === "dtcg.left-out" && m.path === "animation.animations.go")!.problem).toContain("reads animation.keyframes.spin");
  });
});

describe("keyframes with a CSS string (item 1)", () => {
  it("are left out with the usual notes and no unknowable warning", async () => {
    const r = await build({ format: 2, animation: { keyframes: { spin: { from: { transform: "rotate(0deg)" }, to: { transform: "rotate(45deg)" } } } } } as never, { prefix: "df", adapters: ["dtcg"] } as never, { adapters: { dtcg } } as never);
    expect(r.messages.map((m) => m.code)).toEqual(["dtcg.left-out", "dtcg.left-out-count"]);
  });
});

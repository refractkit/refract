// Step 284 item 1 (M1.T9.S52): a rule with no declarations is not printed. `sets` inside an axis value moves the mode in the token sheet and leaves the part's own rule bare.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "../src/index.ts";

const theme = {
  format: 2,
  modes: { tone: ["calm", "danger"] },
  colors: { ink: "#111111" },
  components: { card: { axes: { look: { calm: { css: { color: "#111" } }, urgent: { sets: { tone: "danger" } } } }, css: { padding: 8 } } },
};
const files = async (t: object, opts: object = {}): Promise<Record<string, string>> => {
  const r = await build(t as never, { prefix: "acme", adapters: [{ use: "css", ...opts }] } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.outputs["css"] as Record<string, string>;
};
const sheet = async (min: boolean): Promise<string> => (await files(theme, min ? { minify: true } : {}))["theme.css"]!;
// every axis value only sets a mode: the component has no declaration at all
const allGone = {
  format: 2,
  modes: { tone: ["calm", "danger"] },
  colors: { bg: { base: "#ffffff", modes: { tone: { danger: "#ffeeee" } } } },
  components: { allgone: { axes: { a: { x: { sets: { tone: "danger" } }, y: { sets: { tone: "calm" } } } } } },
};

describe("no empty rule (step 284)", () => {
  it("an axis value that only sets a mode prints no rule in refract.base.parts, in either form", async () => {
    for (const min of [false, true]) {
      const text = await sheet(min);
      expect(text).not.toMatch(/\{\s*\}/);
      expect(text).toContain('[data-acme-card-look="calm"]');
      // the mode switch itself is still printed, in the token layer
      expect(text).toContain('.acme-card:where([data-acme-card-look="urgent"])');
      expect(text.split('[data-acme-card-look="urgent"]').length - 1).toBe(1);
    }
  });
  it("a layer whose every rule is empty is not printed at all: no @layer block, in either form", async () => {
    for (const min of [false, true]) {
      const text = (await files(allGone, min ? { minify: true } : {}))["theme.css"]!;
      expect(text).not.toMatch(/@layer refract\.base\.parts\s*\{/);
      expect(text).not.toMatch(/\{\s*\}/);
      expect(text).toContain("data-acme-tone");
    }
  });
  it("with files: components the component's file is the layer statement alone, with no empty block", async () => {
    const f = await files(allGone, { files: "components" });
    const own = f["components/allgone.css"]!;
    expect(own.trim().startsWith("@layer refract.tokens")).toBe(true);
    expect(own).not.toMatch(/\{/);
    expect(f["theme.css"]).not.toMatch(/\{\s*\}/);
  });
});

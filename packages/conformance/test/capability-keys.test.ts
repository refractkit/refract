// Step 158 (M2.1.T1.S2): every form of the suite fails an adapter that states a capability key core does not know.
import { describe, expect, it } from "vitest";
import { FIRST_PARTY_KINDS, defineAdapter } from "@refractkit/core/adapter";
import { layersConformance, resolveConformance, runTokenConformance } from "../src/index.ts";

const misspelt = (cascade: "tokens" | "layers" | "resolve") =>
  defineAdapter({ name: "misspelt", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade, conditons: ["state"] } as never, print: () => [] });
const named = expect.objectContaining({ message: expect.stringContaining("capabilities.conditons") as string });

describe("an unknown capability key", () => {
  it("fails the token form", async () => {
    const report = await runTokenConformance({ adapter: misspelt("tokens"), read: () => ({ names: () => [], name: () => undefined, value: () => undefined }), fixtures: [], only: ["capabilities"] });
    expect(report.failures).toEqual([named]);
  });
  it("fails the layers form", async () => {
    const report = await layersConformance({ adapter: misspelt("layers"), fixtures: [], run: async () => [] });
    expect(report.failures).toEqual([named]);
  });
  it("fails the resolve form", async () => {
    const report = await resolveConformance({ adapter: misspelt("resolve"), read: () => ({ parts: () => [], style: () => undefined }), fixtures: [] });
    expect(report.failures).toEqual([named]);
  });
});

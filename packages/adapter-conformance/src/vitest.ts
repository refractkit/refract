// The vitest wrapper: `describeConformance(adapter, read, options?)` runs the suite and fails with one line per failure. `vitest` is the caller's.
import { describe, expect, it } from "vitest";
import { lines, runTokenConformance } from "./index.ts";
import type { AdapterUnderTest, Options, Read } from "./index.ts";

export function describeConformance(adapter: AdapterUnderTest, read: Read, options: Omit<Options, "adapter" | "read"> = {}): void {
  describe(`${adapter.name}: token conformance`, () => {
    it("passes", async () => {
      const r = await runTokenConformance({ adapter, read, ...options });
      expect(lines(r)).toEqual([]);
    }, 60_000);
  });
}

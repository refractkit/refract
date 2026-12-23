// Step 233 (M1.T9.S2): the b2bean port's review found a declaration migrate dropped as "equal to the base" though the axis value's own plain entry set it otherwise and printed later.
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { migrate } from "../src/index.ts";

type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const BPS = { breakpoints: { sm: 576, md: 768, lg: 992 } };
const theme = (centered: Dict): Dict => ({
  ...BPS,
  components: {
    recipes: {
      hero: {
        root: { css: { paddingBottom: "80px", display: "flex" }, responsive: [{ breakpoint: "md", query: "max", css: { paddingBottom: "48px" } }] },
        "root-style-centered": centered,
      },
    },
  },
});
const MAP = { hero: { root: "root", modifiers: { "root-style-centered": { part: "root" } } } };
const entriesOf = (o: ReturnType<typeof migrate>): Dict[] => ((o.raw as Dict)["components"]["hero"]["parts"]?.["root"]?.["when"] ?? (o.raw as Dict)["components"]["hero"]["when"] ?? []) as Dict[];
const centeredAt = (o: ReturnType<typeof migrate>): Dict | undefined => entriesOf(o).find((w) => w["if"]?.["at"] !== undefined && w["if"]?.["axis"] !== undefined);

describe("an axis value keeps a copy of the base when its own plain entry sets the property otherwise", () => {
  it("the value's responsive paddingBottom equal to the base's is kept: the value's plain 80px would win over the base's 48px below md", async () => {
    const o = migrate(theme({ css: { paddingBottom: "120px", textAlign: "center" }, responsive: [{ breakpoint: "md", query: "max", css: { paddingBottom: "48px", textAlign: "left" } }] }), { axes: MAP });
    expect(centeredAt(o)?.["css"]).toMatchObject({ paddingBottom: "48px", textAlign: "left" });
    const r = await build(o.raw as never, { prefix: "b2", adapters: [] } as never, { json: true, adapters: [] } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  });
  it("positive control: a copy no entry of the value contradicts is still dropped", () => {
    const o = migrate(theme({ css: { textAlign: "center" }, responsive: [{ breakpoint: "md", query: "max", css: { paddingBottom: "48px", textAlign: "left" } }] }), { axes: MAP });
    expect(centeredAt(o)?.["css"]).toEqual({ textAlign: "left" });
  });
});

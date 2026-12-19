// M1.T5.S14 (step 156): a container query matches in all three engines. A component whose root says `container: true` (declaration printed by `containerRules`, via the test helper `parts-sheet.ts`, replaced by M1.T6.S5's
// printer) holds a body whose `@panel/md` rule applies only when the container is at least 480px wide; the anchor class `df-cq-panel` establishes it on hand-written markup the same way.
import { describe, expect, it } from "vitest";
import { built } from "../src/fixture.ts";
import { ENGINES, withPage } from "../src/index.ts";
import { partsSheet, readAll } from "../src/parts-sheet.ts";
import { pageOf } from "../src/worked.ts";

const theme = {
  format: 2,
  containers: { $sizes: { sm: 320, md: 480 }, panel: {} },
  components: { panel: { parts: { root: { container: true }, body: { css: { paddingTop: "1px" }, at: { "@panel/md": { css: { paddingTop: "9px" } } } } } } },
};
const BODY = [
  `<div class="df-panel" style="width:600px"><div class="df-panel-body" data-id="wide"></div></div>`,
  `<div class="df-panel" style="width:300px"><div class="df-panel-body" data-id="narrow"></div></div>`,
  `<div class="df-cq-panel" style="width:600px"><div class="df-panel-body" data-id="anchor-wide"></div></div>`,
  `<div class="df-cq-panel" style="width:300px"><div class="df-panel-body" data-id="anchor-narrow"></div></div>`,
].join("");

describe("@container rules", () => {
  it("apply when the container is wide enough and not otherwise, in every engine", async () => {
    const sheet = await built(theme, "df");
    for (const engine of ENGINES) {
      const got = await withPage(engine, pageOf(sheet.css + partsSheet(sheet), BODY), (page) => readAll(page, ["wide", "narrow", "anchor-wide", "anchor-narrow"], ["paddingTop"]));
      expect(Object.fromEntries(Object.entries(got).map(([k, v]) => [k, v["paddingTop"]])), engine).toEqual({ wide: "9px", narrow: "1px", "anchor-wide": "9px", "anchor-narrow": "1px" });
    }
  });
});

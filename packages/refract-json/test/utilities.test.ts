// Step 113b: the JSON adapter prints the utility rules: per family, each rule with its class (`name`) and the class as a selector (`selector`), against the published schema.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { validateSchema } from "@theme-registry/theme-fixtures";
import { json } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const schema = JSON.parse(readFileSync("schema/theme.schema.json", "utf8")) as R; // vitest runs in the package root
const run = async (theme: R) => {
  const r = await build(theme, { prefix: "df", adapters: ["json"] } as never, { adapters: { json } });
  return { r, doc: JSON.parse((r.outputs["json"] as Record<string, string>)["theme.json"]!) as R };
};

describe("utility rules in theme.json", () => {
  it("a utility rule holds its class, selector, condition, band and order; the file validates", async () => {
    const { r, doc } = await run({ breakpoints: { md: 768 }, colors: { ink: "#0e1117" }, layout: { spacing: { md: 16 } }, utilities: { spacing: { at: ["md"] }, colors: { states: ["hover"] } } });
    expect(r.messages.filter((m) => m.level !== "note")).toEqual([]);
    expect(validateSchema(schema, doc)).toEqual([]);
    const spacing = doc["rules"]["utilities.spacing"] as R;
    expect([spacing["kind"], "name" in spacing]).toEqual(["utility", false]);
    const md = (spacing["rules"] as R[]).find((x) => x["name"] === "df-md:p-md")!;
    expect(md).toEqual({ name: "df-md:p-md", selector: ".df-md\\:p-md", key: expect.any(String), condition: { at: { min: "md" } }, band: "base", order: expect.any(Number), declarations: [{ property: "padding", value: { ref: "layout.spacing.md" }, source: "utilities.spacing.at[0]" }], source: "utilities.spacing.at[0]" });
    const hover = (doc["rules"]["utilities.colors"]["rules"] as R[]).find((x) => x["name"] === "df-hover:bg-ink")!;
    expect([hover["selector"], hover["band"], hover["condition"]]).toEqual([".df-hover\\:bg-ink", "interactive", { state: { all: ["hover"] } }]);
    // every rule of the model is there, and `order` ranks them across the families
    const all = Object.values<R>(doc["rules"]).flatMap((o) => o["rules"] as R[]);
    const model = r.model!.rules.filter((x) => x.owner.kind === "utility");
    expect(all.sort((a, b) => (a["order"] as number) - (b["order"] as number)).map((x) => x["name"])).toEqual(model.map((x) => x.owner.name));
  });

  it("the schema refuses an unknown owner kind and a selector that is no text", async () => {
    const { doc } = await run({ layout: { spacing: { md: 16 } }, utilities: { spacing: true } });
    const kind = structuredClone(doc);
    kind["rules"]["utilities.spacing"]["kind"] = "utilities";
    expect(validateSchema(schema, kind).length).toBeGreaterThan(0);
    const selector = structuredClone(doc);
    selector["rules"]["utilities.spacing"]["rules"][0]["selector"] = 1;
    expect(validateSchema(schema, selector).length).toBeGreaterThan(0);
  });
});

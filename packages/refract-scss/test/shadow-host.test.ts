// `root: ":host"` in the SCSS adapter (ADR 0003 decision 7, step 216): the sheet is rooted at the host, and derivations.js, which changes the page's root, is not written.
import { build } from "@refractkit/core/build";
import { expect, it } from "vitest";
import { scss } from "../src/index.js";

it("root: \":host\" roots the sheet at the host and says why there is no derivations.js", async () => {
  const theme = { format: 2, colors: { ink: ["#222222", "#dddddd"], brand: { ladder: "#6d28d9" } } };
  const made = async (derivations?: false) => build(theme as never, { prefix: "df", root: ":host", adapters: [{ use: "scss", ...(derivations === false && { derivations }) }] } as never, { adapters: { scss } } as never);
  const r = await made();
  const files = r.outputs["scss"] as Record<string, string>;
  expect(Object.values(files).join("\n")).toContain(":host {");
  expect(files["derivations.js"]).toBeUndefined();
  expect(r.messages.filter((m) => m.code === "scss.no-derivations").map((m) => m.level)).toEqual(["note"]);
  expect((await made(false)).messages.some((m) => m.code === "scss.no-derivations")).toBe(false);
});

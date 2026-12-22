// A 0.1 build config whose theme is fixtures/0.1/media.json (breakpoints, containers, responsive and container entries) and whose media unit comes from MEDIA_UNIT (px, em or rem) and whose baseFontSize from BASE (a number); the test sets them.
import { readFileSync } from "node:fs";
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

const unit = process.env["MEDIA_UNIT"] as "px" | "em" | "rem" | undefined;
const base = process.env["BASE"] === undefined ? undefined : Number(process.env["BASE"]);

export default defineConfig({
  raw: JSON.parse(readFileSync(new URL("./media.json", import.meta.url), "utf8")),
  ...((unit !== undefined || base !== undefined) && { media: { ...(unit !== undefined && { unit }), ...(base !== undefined && { baseFontSize: base }) } }),
  targets: [{ name: "css", adapter: createCssAdapter({ prefix: "df" }), outDir: "dist/css" }],
});

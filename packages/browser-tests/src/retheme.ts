// The retheme browser fixture (M1.T4.S10 part 2): a parent theme built with the css adapter (theme.css + the derivations module), a child build with the same seeds (`extends`), both served to one page, the child in an iframe, so that
// an engine's computed values after `retheme.apply` can be set against an engine's computed values of the child build's own sheet.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";

type Raw = Record<string, unknown>;
export interface Files {
  css: string;
  module: string;
  /** scopes/blue.css when the theme has an island */
  island?: string;
}
/** `more`: other entries of the config's `themes`, such as a child theme that is a brand of this one. */
export async function sheetsOf(theme: Raw, more: readonly Raw[] = []): Promise<Files> {
  const r = await build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }, ...more], adapters: ["css"] } as never, { adapters: { css }, theme: "diffract" } as never);
  const errors = r.messages.filter((m) => m.level === "error");
  if (errors.length > 0) throw new Error(`the fixture theme did not build: ${errors.map((m) => `${m.code} ${m.problem}`).join("; ")}`);
  const f = r.outputs["css"] as Record<string, string>;
  return { css: f["theme.css"]!, module: f["derivations.js"]!, ...(f["scopes/blue.css"] !== undefined && { island: f["scopes/blue.css"] }) };
}

/** A folder holding the parent's sheet and module and the child's sheet, with the two pages (`index.html`, `child.html`). */
export function fixtureDir(parent: Files, child: Files, body = ""): string {
  const dir = mkdtempSync(join(tmpdir(), "refract-retheme-"));
  // the island file is the parent's in both pages (it was built against the parent; an island keeps what it re-declares, Q850)
  const isl = parent.island === undefined ? "" : `<link rel="stylesheet" href="blue.css">`;
  const page = (sheet: string, extra = ""): string => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${sheet}">${isl}<style>*{transition:none!important}</style></head><body>${body}${extra}</body></html>`;
  writeFileSync(join(dir, "theme.css"), parent.css);
  writeFileSync(join(dir, "child.css"), child.css);
  if (parent.island !== undefined) writeFileSync(join(dir, "blue.css"), parent.island);
  writeFileSync(join(dir, "derivations.js"), parent.module);
  writeFileSync(join(dir, "child.html"), page("child.css"));
  writeFileSync(join(dir, "index.html"), page("theme.css", `<iframe id="ref" src="child.html" style="width:300px;height:200px"></iframe><script type="module">import * as m from "./derivations.js"; window.rt = m;</script>`));
  return dir;
}

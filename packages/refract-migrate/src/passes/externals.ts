// The `externals` pass (step 216b, ADR 0009 decision 5 "Mechanical rewrites"): the theme-level keys that change name or go. `extends: { prefix }` is `external: { prefix }` (0.1's `extends.prefix` named the
// variable prefix of the parent whose variables the theme reads; an `extends` with no prefix says nothing and is dropped), and `modes.nesting` is dropped: per-value blocks give any nesting order the right
// result (ADR 0003, goal 12). 0.1's RawTheme has no `parent` (it is a build-config key, S10's). The `{ external: "--x" }` token form is `references`' (it walks the written tree).
import { isObj } from "../path.js";
import type { Pass } from "../types.js";

export const externals: Pass = {
  name: "externals",
  run(ctx) {
    const ext = ctx.old["extends"];
    if (isObj(ext)) {
      if (typeof ext["prefix"] === "string" && Object.keys(ext).length === 1) {
        ctx.set(["external"], { prefix: ext["prefix"] }, ["extends"]);
        ctx.rewrite("external");
      } else if (Object.keys(ext).length === 0) ctx.rewrite("extends");
      if (typeof ext["prefix"] === "string" ? Object.keys(ext).length === 1 : Object.keys(ext).length === 0) ctx.claim(["extends"]);
    }
    const modes = ctx.old["modes"];
    if (isObj(modes) && "nesting" in modes) {
      ctx.claim(["modes", "nesting"]);
      ctx.rewrite("nesting");
    }
  },
};

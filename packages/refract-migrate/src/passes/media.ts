// The `media` pass (step 221, Q1229, Q1230, Q1265, Q1266, ADR 0002 decision 13): 0.1's top-level `breakpoints` and `containers` become 0.2's.
//  - `breakpoints: { name: px }` is the same map (names and widths kept; 0.2 orders by width). A theme that names a breakpoint and wrote none gets 0.1's default widths written (a `done` line offers deleting them for
//    0.2's starter set): the migrated theme prints the queries 0.1 printed. A zero-width first breakpoint (0.1's `xs: 0`) is never written: 0.2's base holds at every width, and an entry on it is rewritten (`atCondition`).
//  - `containers: { name: { type?, sizes } }` is the same map: a container with `sizes`. A part's container override (`container`, `size`, `query`) is `if.container` in the entry (`conditions.ts`).
//    The names the migrated theme prints (the anchor class, the container name) are report items of the CLI (`naming.ts`), where the prefix is known.
import { isObj } from "../path.js";
import { namedBreakpoints, planBreakpoints } from "./breakpoints.js";
import type { Ctx, Dict, Pass } from "../types.js";

function breakpoints(ctx: Ctx): void {
  const own = ctx.old["breakpoints"];
  if (own !== undefined && !isObj(own)) return; // not a map: `carry` copies it and lists it
  const plan = planBreakpoints(ctx.old, ctx.child);
  if (plan.how === "none") return;
  const named = namedBreakpoints(ctx.old);
  const out: Dict = {};
  for (const [name, w] of Object.entries(plan.write ?? {})) {
    if (w !== 0) {
      out[name] = w;
      continue;
    }
    // the zero-width breakpoint holds at every width, which 0.2's base does: it is never written, and an entry that names it was rewritten (`atCondition`, Q1266)
    if (plan.how === "written" || named.has(name))
      ctx.item({ kind: "done", path: ["breakpoints", name], what: `${name}: 0 (0.1's first breakpoint, every width) is not written: 0.2's base holds at every width; an entry on ${name} is rewritten (its own window and max become { max: <the next breakpoint> }, min becomes the base)`, fix: "", entries: [] });
  }
  if (plan.how === "defaults")
    ctx.item({
      kind: "done",
      path: ["breakpoints"],
      what: `this theme wrote no breakpoints, and 0.1's widths are kept so every query prints as before: ${Object.entries(out).map(([k, v]) => `${k} ${v}`).join(", ")}`,
      fix: "delete breakpoints to adopt 0.2's starter set (sm 640, md 768, lg 1024, xl 1280, 2xl 1536)",
      entries: [],
    });
  if (plan.how === "written") ctx.claim(["breakpoints"]);
  if (Object.keys(out).length === 0) {
    if (plan.how === "written") ctx.rewrite("breakpoints");
    return;
  }
  ctx.set(["breakpoints"], out, plan.how === "written" ? ["breakpoints"] : undefined);
  ctx.rewrite("breakpoints");
}

function containers(ctx: Ctx): void {
  const own = ctx.old["containers"];
  if (!isObj(own)) return;
  ctx.claim(["containers"]);
  const out: Dict = {};
  for (const [name, c] of Object.entries(own)) {
    if (!isObj(c)) {
      out[name] = c;
      ctx.item({ kind: "unmigrated", path: ["containers", name], what: "this 0.1 container is not an object of { type, sizes }", fix: "it is copied as it is: write { sizes: { ... } } by hand" });
      continue;
    }
    const written: Dict = {};
    if (c["type"] !== undefined) written["type"] = c["type"];
    if (c["sizes"] !== undefined) written["sizes"] = c["sizes"];
    for (const k of Object.keys(c)) {
      if (k === "type" || k === "sizes") continue;
      written[k] = c[k];
      ctx.item({ kind: "unmigrated", path: ["containers", name, k], what: `the 0.1 container key ${k} is not one 0.2 reads (type, sizes)`, fix: "it is copied as it is: remove it, or rewrite it by hand" });
    }
    out[name] = written;
    ctx.rewrite("container");
  }
  ctx.set(["containers"], out, ["containers"]);
}

export const media: Pass = {
  name: "media",
  run(ctx) {
    breakpoints(ctx);
    containers(ctx);
  },
};

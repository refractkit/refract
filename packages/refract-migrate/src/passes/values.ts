// The `values` pass (step 216a, ADR 0009 decision 5 "Mechanical rewrites"): the token domains' 0.1 value forms as 0.2's. It writes one token at a time (`ctx.set([domain, name], value, [domain, name])`, so a
// source line survives) and claims the tokens it handled; `domains` copies what it left. A token it can only partly rewrite is written once with the 0.1 keys it could not read, each listed as not built yet.
// Quoted from the ADR, where used: "0.1's implicit ladders -> `ladder: true`"; "alpha 0-100 -> 0-1"; "`[r, g, b]` tuples -> hex strings; `darken`/`lighten`/`setL`/`rotateHue` -> `shift`/`adjust`";
// "typography's `algorithm` function -> `scale` data where a curve reproduces it, otherwise written-out steps"; "0.1's harmony variants (`colors.brand.complement`) -> the promoted palettes".
import { isObj } from "../path.js";
import { modeRows } from "./colour-modes.js";
import { useBreakpoints } from "./breakpoint-order.js";
import { colourToken, reachedTones } from "./values-colour.js";
import type { ColourEnv, Handled } from "./values-colour.js";
import { plainToken } from "./values-plain.js";
import { TOKEN_DOMAINS } from "./domains.js";
import { STRUCTURE_KEYS } from "./structures.js";
import type { Pass } from "../types.js";

/** `colors.lightness: [hi, lo]`, the theme-wide range of the numeric ladder (0.1), when it is a valid one. */
function rangeOf(v: unknown): readonly [number, number] | undefined {
  return Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n)) && (v[1] as number) >= 0 && (v[0] as number) > (v[1] as number) && (v[0] as number) <= 100 ? [v[0] as number, v[1] as number] : undefined;
}

/** The keys of a domain that are not tokens: the recipes (a later step's). `colors.lightness` is read as the range below. */
const NOT_TOKENS = ["recipes"];
/** layout's structure settings: a container or a column count is no token (the structures pass writes them), whatever shape it has. */
const isStructure = (domain: string, name: string): boolean => domain === "layout" && STRUCTURE_KEYS.includes(name);

export const values: Pass = {
  name: "values",
  run(ctx) {
    useBreakpoints(ctx.old["breakpoints"]);
    const reached = reachedTones(ctx.old);
    for (const domain of TOKEN_DOMAINS) {
      const tokens = ctx.old[domain];
      if (!isObj(tokens)) continue;
      const range = domain === "colors" ? rangeOf(tokens["lightness"]) : undefined;
      const env: ColourEnv = { reached, ...(range !== undefined && { range }), follow: ctx.shadesFollowModes, keep: ctx.keepTones };
      const written: Record<string, unknown> = {};
      let usedRange = false;
      for (const [name, v] of Object.entries(tokens)) {
        if (NOT_TOKENS.includes(name) || isStructure(domain, name) || (domain === "colors" && name === "lightness" && range !== undefined)) continue;
        const done: Handled | undefined = domain === "colors" ? colourToken(name, v, env) : plainToken(domain, name, v, ctx.child);
        if (done === undefined) {
          written[name] = v;
          continue;
        }
        written[name] = done.value;
        done.acc.flush(ctx);
        ctx.set([domain, name], done.value, [domain, name]);
        ctx.claim([domain, name]);
        if (domain === "colors" && isObj(done.value) && isObj(done.value["ladder"]) && done.value["ladder"]["lightness"] !== undefined) usedRange = true;
      }
      // the range is read by every ladder that has steps: it is theirs now, so it is not copied as a token of its own
      if (range !== undefined) {
        ctx.claim([domain, "lightness"]);
        if (usedRange) ctx.rewrite("lightness-range");
      }
      // 0.1 kept every colour made from a seed at its default-mode value when a mode changed the seed; 0.2 makes it from the mode's seed (Q441, Q1205)
      if (domain === "colors" && !ctx.shadesFollowModes) {
        const { rows, unmeasured } = modeRows(written);
        for (const r of rows) ctx.colour(r);
        const groups = new Map<string, typeof unmeasured>();
        for (const u of unmeasured) {
          const key = `${u.token.split(".").slice(0, 2).join(".")}\n${u.cell}`;
          (groups.get(key) ?? groups.set(key, []).get(key)!).push(u);
        }
        for (const [key, list] of groups) {
          const [palette, cell] = key.split("\n") as [string, string];
          ctx.item({ kind: "colour-unmeasured", path: palette.split("."), what: `a mode (${cell}) changes the seed of ${list.length} colour${list.length === 1 ? "" : "s"} made from it, which 0.1 kept at the default-mode value and 0.2 derives from the mode's seed; the seed is not a colour this reads, so the change is not measured`, fix: `compare them by eye, and pin the 0.1 colour of any that moved at its cell (for ${list[0]!.token}: ${list[0]!.pin})`, entries: list.map((u) => u.token) });
        }
      }
    }
  },
};

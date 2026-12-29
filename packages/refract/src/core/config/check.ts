// The config check: the shape and every rule across keys, as messages (conventions C1). Collect-all: every fault at once, in document order.
import { CODES } from "../messages/index.js";
import type { Message } from "../messages/index.js";
import type { DeclaredCodes } from "../messages/declared.js";
import { checkShape, formatPath, isPlain } from "../schema/index.js";
import { messageIssues, RefractConfig } from "./schema.js";

const wrong = (problem: string, fix: string): Message => ({ code: "shape.wrong-form", level: CODES["shape.wrong-form"].level, path: "", problem, fix });

/** The `messages` maps of a config (the top level's and each `themes` entry's), with the path of each. */
const messageMaps = (data: unknown): { at: (string | number)[]; map: Record<string, unknown> }[] => {
  if (!isPlain(data)) return [];
  const d = data as Record<string, unknown>;
  const maps = isPlain(d["messages"]) ? [{ at: ["messages"] as (string | number)[], map: d["messages"] as Record<string, unknown> }] : [];
  if (Array.isArray(d["themes"])) d["themes"].forEach((e, i) => isPlain(e) && isPlain((e as Record<string, unknown>)["messages"]) && maps.push({ at: ["themes", i, "messages"], map: (e as Record<string, Record<string, unknown>>)["messages"]! }));
  return maps;
};
const CODE_KEY = /^[a-z]+\.[a-z][a-z0-9-]*$/;

/**
 * Checks a config's data (the default export of `refract.config.ts|js`, or the parsed JSON). `file` is put on every message.
 * `declared`: the codes the loaded adapters and importers declare (R50), which the `messages` maps may set as they set core's. Absent: no package declares any. `false`: the adapters are not loaded
 * yet, so a code core does not own (a package's area, or an unknown one) is left for the check after they load (`resolveConfig` with `codes`, which `build` runs).
 */
export function checkConfig(data: unknown, file?: string, declared?: DeclaredCodes | false): Message[] {
  const early =
    data === null || data === undefined
      ? [wrong("the config is empty", "export an object: export default { … }")]
      : typeof data === "object" && !Array.isArray(data) && !isPlain(data)
        ? [wrong("a config is plain data, not a class instance", "write an object literal")]
        : undefined;
  const checked = early ?? checkShape(RefractConfig, data);
  // `raw` is a boolean now (whether raw.js is written); 0.1's `raw` was the theme itself: that message comes before the type check's
  const old = isPlain(data) && (data as Record<string, unknown>)["raw"] !== undefined && typeof (data as Record<string, unknown>)["raw"] !== "boolean" ? ({ code: "config.legacy-option", level: CODES["config.legacy-option"].level, path: "raw", problem: "raw was 0.1's way to give the theme, and is now true or false: whether raw.js and raw.d.ts are written", fix: 'put the theme in its own file and list it in themes: themes: ["./theme.ts"]; the theme is that file\'s default export' } as Message) : undefined;
  const messages = old === undefined ? checked : [old, ...checked.filter((m) => m.path !== "raw")];
  // the codes core does not own, against the packages' codes: only a key the shape check accepted as a code
  if (early === undefined && declared !== false)
    for (const { at, map } of messageMaps(data))
      for (const { path, text } of messageIssues(Object.fromEntries(Object.entries(map).filter(([k]) => CODE_KEY.test(k))), declared ?? {}))
        messages.push({ code: text.code!, level: CODES[text.code!].level, path: formatPath([...at, ...(path ?? [])]), problem: text.problem, ...(text.fix !== undefined && { fix: text.fix }) });
  return file === undefined ? messages : messages.map((m) => ({ ...m, file }));
}

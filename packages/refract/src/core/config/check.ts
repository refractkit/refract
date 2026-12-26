// The config check: the shape and every rule across keys, as messages (conventions C1). Collect-all: every fault at once, in document order.
import { CODES } from "../messages/index.js";
import type { Message } from "../messages/index.js";
import { checkShape, isPlain } from "../schema/index.js";
import { RefractConfig } from "./schema.js";

const wrong = (problem: string, fix: string): Message => ({ code: "shape.wrong-form", level: CODES["shape.wrong-form"].level, path: "", problem, fix });

/** Checks a config's data (the default export of `refract.config.ts|js`, or the parsed JSON). `file` is put on every message. */
export function checkConfig(data: unknown, file?: string): Message[] {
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
  return file === undefined ? messages : messages.map((m) => ({ ...m, file }));
}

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
  const messages = early ?? checkShape(RefractConfig, data);
  return file === undefined ? messages : messages.map((m) => ({ ...m, file }));
}

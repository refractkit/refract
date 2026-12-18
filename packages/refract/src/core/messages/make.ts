// The one maker of a message from a registered code: the level is the code's own (C5–C7), so a pass writes only what it found.
import { CODES } from "./codes.js";
import type { Code } from "./codes.js";
import type { Message } from "./message.js";

export const message = (code: Code, path: string, problem: string, fix?: string): Message => ({ code, level: CODES[code].level, path, problem, ...(fix !== undefined && { fix }) });

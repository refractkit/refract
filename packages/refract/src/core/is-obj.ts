/** A plain object (not an array, not null). */
export const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
/** A value as a message quotes it: a string in quotes, anything else as written. */
export const q = (v: unknown): string => (typeof v === "string" ? JSON.stringify(v) : String(v));

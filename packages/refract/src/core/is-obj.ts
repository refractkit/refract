/** A plain object (not an array, not null). */
export const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
/** A value as a message quotes it: a string in quotes, anything else as written. */
export const q = (v: unknown): string => (typeof v === "string" ? JSON.stringify(v) : String(v));
/** Whether the object has the key itself (not from its prototype). */
export const hasOwn = (o: object, k: PropertyKey): boolean => Object.prototype.hasOwnProperty.call(o, k);

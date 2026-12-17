/** The kebab form of a name (A0002.4): lowercase, `-` before each upper-case letter except at index 0; `_` and digits as written. */
export const kebab = (name: string): string => name.replace(/[A-Z]/g, (c, i: number) => (i === 0 ? "" : "-") + c.toLowerCase());

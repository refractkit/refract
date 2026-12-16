// Path spelling (conventions C9): segments joined by `.`; a segment that is not `[A-Za-z0-9_-]+` is written
// `["…"]` with JSON string escaping; a list item is `[n]`, 0-based. The theme root is "".

/** One step of a path: a key, or a list index. */
export type PathSegment = string | number;

const PLAIN = /^[A-Za-z0-9_-]+$/;

export function formatPath(path: readonly PathSegment[]): string {
  let out = "";
  for (const seg of path) {
    if (typeof seg === "number") out += `[${seg}]`;
    else if (PLAIN.test(seg)) out += out ? `.${seg}` : seg;
    else out += `[${JSON.stringify(seg)}]`;
  }
  return out;
}

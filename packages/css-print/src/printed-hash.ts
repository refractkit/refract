// The key of a text in `printed-min.ts`: its length and a 32-bit FNV-1a of its UTF-16 code units. `scripts/gen-printed-min.mjs` has the same function (it cannot import this file); the build's `--check` fails when the two disagree.
export function hashOf(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `${text.length}.${h.toString(36)}`;
}

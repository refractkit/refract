// The hash of a global element's mode variable (ADR 0002 decision 13; conventions C27-C29). Kept out of `index.ts`: it is core's own, not part of the adapter-facing naming helpers.

/** C28 (ADR 0002 decision 13): FNV-1a 64-bit over the UTF-8 bytes (BigInt, no dependency), reduced mod 36^12, base 36, left-padded with `0` to 12 characters. */
export const hash12 = (input: string): string => {
  // BigInt is a runtime global of every supported engine; the type libraries of the no-node build do not name it
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const big: (v: string | number) => any = (globalThis as any).BigInt;
  const mask = big("0xffffffffffffffff");
  const prime = big("0x100000001b3");
  let h = big("0xcbf29ce484222325");
  // TextEncoder writes a lone surrogate as U+FFFD, so no input can throw
  for (const b of new TextEncoder().encode(input)) h = ((h ^ big(b)) * prime) & mask;
  return ((h % big("4738381338321616896")) as { toString(radix: number): string }).toString(36).padStart(12, "0");
  /* eslint-enable */
};

/**
 * C27–C29: the hash segment of each global element's mode variable (`--_<prefix>-g-<hash>-<property>`), named by the selector key as written. The name takes the first 5 characters; every group of
 * different keys that share their current prefix takes one more character, for all its members, repeating, so a name changes only when its own key changes or a clashing one appears or goes.
 * Two keys with the same 12 characters are returned in `collisions`. `hash` is the hash function (tests inject a weak one).
 */
export function globalHashes(keys: readonly string[], hash: (input: string) => string = hash12): { hashes: Map<string, string>; collisions: [string, string][] } {
  const unique = [...new Set(keys)];
  const full = new Map(unique.map((k) => [k, hash(k)] as const));
  const length = new Map<string, number>(unique.map((k) => [k, 5] as const));
  const collisions: [string, string][] = [];
  const dead = new Set<string>();
  for (let again = true; again; ) {
    again = false;
    const groups = new Map<string, string[]>();
    for (const k of unique) if (!dead.has(k)) groups.set(full.get(k)!.slice(0, length.get(k)!), [...(groups.get(full.get(k)!.slice(0, length.get(k)!)) ?? []), k]);
    for (const members of groups.values()) {
      if (members.length < 2) continue;
      const w = length.get(members[0]!)!;
      if (w >= 12) {
        collisions.push([members[0]!, members[1]!]);
        for (const m of members) dead.add(m);
        continue;
      }
      for (const m of members) length.set(m, w + 1);
      again = true;
    }
  }
  return { hashes: new Map(unique.map((k) => [k, full.get(k)!.slice(0, length.get(k)!)] as const)), collisions };
}

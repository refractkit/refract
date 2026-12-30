// A brand shows what a build of the child theme with its values shows: random themes with random brands (brand-random.ts).
import { describe, expect, it } from "vitest";
import { compareBrands } from "./brand-random.ts";
import { Refused } from "./retheme-random.ts";

// RANDOM_THEMES and RANDOM_SEED run more of them, or one again: RANDOM_THEMES=1 RANDOM_SEED=<the seed a failure names>
describe("random brands have the values of the child theme", () => {
  const many = process.env["RANDOM_THEMES"];
  const count = Number(many ?? 40), first = Number(process.env["RANDOM_SEED"] ?? 1);
  it(`${count} themes from seed ${first}`, { timeout: 600_000 }, async () => {
    let seen = 0, wrong = 0, refused = 0;
    const failed: string[] = [];
    for (let seed = first; seed < first + count; seed++) {
      const r = await compareBrands(seed, many !== undefined).catch((err: unknown) => {
        if (!(err instanceof Refused)) throw new Error(`seed ${seed}: ${String(err)}`);
        if (process.env["SHOW"] !== undefined) console.log(`seed ${seed}: ${err.message}`);
        return undefined;
      });
      if (r === undefined) { refused++; continue; }
      seen += r.seen;
      wrong += r.wrong.length;
      if (r.wrong.length > 0 && process.env["SHOW"] !== undefined) console.log(`seed ${seed}: ${r.wrong.length} wrong\n  ${r.wrong.filter((_, i) => i % Math.ceil(r.wrong.length / 4) === 0).join("\n  ")}`);
      if (r.wrong.length > 0) failed.push(`seed ${seed}: ${r.wrong.length} wrong, first ${r.wrong[0]}\n${JSON.stringify(r.theme)}`);
    }
    if (many !== undefined) process.stderr.write(`${count} themes from seed ${first}: ${seen} values, ${wrong} wrong in ${failed.length} themes, ${refused} themes refused\n`);
    expect(seen).toBeGreaterThan(count * 1000);
    expect(refused).toBeLessThanOrEqual(Math.ceil(count / 10));
    expect([wrong, ...failed.slice(0, 3)]).toEqual([0]);
  });
});

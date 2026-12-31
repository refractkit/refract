// Every token of the conformance fixtures (the worked example and the default themes): the entry's `dep` is the model token's, and what an adapter prints under a combination of `dep`
// is what it prints under any fuller one, when every expression is printed as an expression.
import { defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import type { ValueEntry } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { expect, it } from "vitest";
import { fixtures } from "../src/fixtures.js";

/** `x` with only the top-level fields that print as `form`. */
const keep = (x: unknown, fields: NonNullable<ValueEntry["fields"]>, form: string): unknown =>
  Array.isArray(x) ? x.map((y) => keep(y, fields, form)) : x !== null && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([k]) => (fields[k] ?? form) === form).map(([k, v]) => [k, keep(v, fields, form)])) : x;
/** What an adapter prints for an entry, as data: the expression where the entry says so, the value elsewhere. */
const printed = (e: ValueEntry | undefined): string =>
  e?.fields !== undefined ? JSON.stringify([keep(e.derivation, e.fields, "expression"), keep(e.value, e.fields, "resolved")]) : JSON.stringify(e?.print === "expression" ? (e.derivation ?? e.value) : (e?.value ?? e?.derivation));

it("dep is the model token's, and its combinations are enough, in every default fixture", async () => {
  // collected and asserted outside `print`: the build turns what a printer throws into a message
  const wrong: string[] = [];
  for (const fx of await fixtures()) {
    let [seen, shorter] = [0, 0];
    const probe = defineAdapter({
      name: "dep",
      capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "resolve" },
      print(model, core) {
        const tokens = new Map(model.tokens.map((t) => [t.path, t]));
        for (const e of core.values(model)) {
          const [t, dep] = [tokens.get(e.path)!, e.dep ?? []];
          if (JSON.stringify([e.dep, core.entryAt(model, e.path)!.dep]) !== JSON.stringify([t.dep, t.dep])) wrong.push(`${fx.name} ${e.path}: dep is not the model's`);
          for (const full of core.combos(model, t.vary ?? [])) {
            const short = Object.fromEntries(Object.entries(full).filter(([m]) => dep.includes(m)));
            if (printed(core.entryAt(model, e.path, full)) !== printed(core.entryAt(model, e.path, short))) wrong.push(`${fx.name} ${e.path}: dep ${JSON.stringify(dep)} misses ${JSON.stringify(full)}`);
          }
          if (dep.length < (t.vary ?? []).length) shorter++;
          seen++;
        }
        return [];
      },
    });
    const { messages } = await build(fx.theme as never, { adapters: [{ use: probe }], ...(fx.themes && { themes: fx.themes }) } as never);
    expect(messages.filter((m) => m.code === "adapter.failed"), fx.name).toEqual([]);
    expect(seen, fx.name).toBeGreaterThan(0);
    if (fx.name === "worked-example") expect(shorter).toBeGreaterThan(0);
  }
  expect(wrong).toEqual([]);
});

// Compiled against the built `dist/adapter` by test/adapter-types.test.ts (Q762): an adapter written the way a user would, over the exported model types.
import { defineAdapter, FIRST_PARTY_KINDS } from "../../dist/adapter";
import type { Condition, Expr, Owner, Rule, Token, ValueEntry } from "../../dist/adapter";
const kindOf = (e: Expr): string => e.kind;
const cond = (c: Condition): string => typeof c;
const own = (o: Owner): string => o.path;
export default defineAdapter({
  name: "x",
  capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" },
  print(model, core) {
    const t: Token = model.tokens[0]!;
    core.walk(t.value, () => {});
    kindOf(t.value);
    for (const o of t.overrides) cond(o.condition);
    const r: Rule | undefined = model.rules[0];
    if (r) own(r.owner);
    for (const e of core.values(model) as ValueEntry[]) if (e.derivation) core.walk(e.derivation, () => {});
    return [];
  },
});

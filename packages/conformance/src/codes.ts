// M2.1.T2.S1: the message codes an adapter reports against the ones it declares (`codes` of `defineAdapter`). A build prints an undeclared code; this suite, run by the author, is where it is a fault. All three forms use it.
import { defineAdapter } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import type { AdapterUnderTest } from "./compare.js";

/** One line per capability key the core does not know (a misspelt key is read by nothing), as the build words it. All three forms fail on them. */
export async function capabilityFaults(adapter: AdapterUnderTest): Promise<string[]> {
  const r = await build({ format: 2, colors: { a: "#336699" } } as never, { prefix: "df", adapters: [{ use: adapter }] } as never);
  return r.messages.filter((m) => m.code === "adapter.unknown-capability").map((m) => `${m.problem}; ${m.fix}`);
}

const own = <T>(o: Readonly<Record<string, T>> | undefined, k: string): T | undefined => (o !== undefined && Object.hasOwn(o, k) ? o[k] : undefined);

export interface WatchedReports {
  /** The adapter to build with: it prints what the given one prints, and every `ctx.report` of its `print` is noted. */
  adapter: AdapterUnderTest;
  /** The codes reported so far. */
  codes(): string[];
  /** One line per fault, each once: a code in the adapter's own area that it does not declare, a declared code reported with another level. (A code outside its area that core lacks stops the build itself.) */
  faults(): string[];
}
export function watchReports(adapter: AdapterUnderTest): WatchedReports {
  const codes = new Set<string>();
  const faults = new Set<string>();
  const seen = (code: string, level: string | undefined): void => {
    codes.add(code);
    if (!code.startsWith(`${adapter.name}.`)) return;
    const declared = own(adapter.codes, code)?.level;
    if (declared === undefined) faults.add(`${adapter.name} reports the code ${code}, which it does not declare: add it to the codes of its defineAdapter ({ "${code}": { level: "${level ?? "note"}" } })`);
    else if (level !== undefined && level !== declared) faults.add(`${adapter.name} reports ${code} with the level ${JSON.stringify(level)}, and declares it as "${declared}": leave level out of ctx.report, or change the declaration`);
  };
  return {
    adapter: defineAdapter({ ...adapter, print: (model, core, ctx) => adapter.print(model, core, { ...ctx, report: (m) => { seen(m.code, m.level); ctx.report(m); } }) }),
    codes: () => [...codes],
    faults: () => [...faults],
  };
}

/** Core refuses a rule-printing adapter of contract level 1 for a theme with sizes that grow with the window (`adapter.capability`), so such a fixture is left out for it, and said. */
export const ABOVE_LEVEL = "its sizes grow with the window, which needs level 2 of the contract: state api: 2 once the adapter prints both ends";
export const aboveLevel = (a: { api?: number; capabilities: { cascade: string } }, theme: unknown): boolean => a.capabilities.cascade === "layers" && (a.api ?? 1) < 2 && /"fluid":(null|\{[^{}]*"(base|ratio|value|from|to)":)/.test(JSON.stringify(theme));

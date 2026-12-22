// 0.1's breakpoints in ascending order, as the passes that read a breakpoint name see them (step 221). Kept apart from `conditions.ts` so the token passes can read it without a cycle.
export const DEFAULT_BREAKPOINTS: Record<string, number> = { xs: 0, sm: 576, md: 768, lg: 992, xl: 1280 };
let ORDER: string[] = Object.keys(DEFAULT_BREAKPOINTS);
/** The zero-width breakpoint (0.1's `xs: 0`): 0.2 does not write it, so an entry that names it is rewritten (`atCondition`). */
let ZERO: string | undefined = "xs";
/** Sets the breakpoint order from a 0.1 theme's `breakpoints` (the passes that read breakpoints call it once per run). */
export function useBreakpoints(bps: unknown): void {
  const b = (typeof bps === "object" && bps !== null && !Array.isArray(bps) ? bps : DEFAULT_BREAKPOINTS) as Record<string, unknown>;
  ORDER = Object.entries(b).filter(([, v]) => typeof v === "number").sort(([, x], [, y]) => (x as number) - (y as number)).map(([k]) => k);
  ZERO = Object.entries(b).find(([, v]) => v === 0)?.[0];
}
/** Whether a breakpoint is the zero-width one, and the breakpoint above a name (`undefined` for the last). */
export const isZeroBreakpoint = (name: string): boolean => name === ZERO;
export const nextBreakpoint = (name: string): string | undefined => ORDER[ORDER.indexOf(name) + 1];

export const isKnownBreakpoint = (name: string): boolean => ORDER.includes(name);

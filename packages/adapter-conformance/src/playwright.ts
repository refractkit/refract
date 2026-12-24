// The Playwright runner of the layers form (M1.T6.S16, Q998): `layersRunner(engine)` renders a `LayersPage` in Chromium, Firefox or WebKit and returns `readProbeInPage` for each probe. Private-surface until M2.1; `playwright-core` is an optional peer: only a
// caller of this subpath needs it, and the browsers are the ones its cache holds (nothing is downloaded here). An engine that cannot launch throws an error naming it: there is no silent skip.
import { chromium, firefox, webkit } from "playwright-core";
import type { Page } from "playwright-core";
import type { Emulate, Interaction, LayersObservation, LayersPage, LayersRunner } from "./layers.ts";
import { holdsInPage, readProbeInPage } from "./in-page.ts";

export const ENGINES = ["chromium", "firefox", "webkit"] as const;
export type Engine = (typeof ENGINES)[number];

const MATCH: Record<Interaction, string> = { hover: ":hover", active: ":active", focus: ":focus-visible" };
const at = (id: string): string => `[data-lc="${id}"]`;

/** Reaches the state on the probe's element, then checks the engine holds it (`el.matches`). Returns why not, or undefined. */
async function reach(p: Page, id: string, kind: Interaction): Promise<string | undefined> {
  const held = (): Promise<boolean> => p.evaluate(holdsInPage, [id, MATCH[kind]] as const);
  const target = p.locator(at(id));
  if (kind === "hover" || kind === "active") {
    // a pointer needs a box to point at: an element with none (empty, display: none) cannot be hovered
    const box = await target.boundingBox({ timeout: 5000 }).catch(() => null);
    if (box === null || box.width === 0 || box.height === 0) return "nobox";
    await target.hover({ timeout: 10000 });
    if (kind === "active") await p.mouse.down();
  }
  else {
    // `focus({ focusVisible: true })` first in every engine; then the keyboard, which an engine with its own idea of focus-visible needs
    await p.evaluate(([i]) => (document.querySelector(`[data-lc="${i}"]`) as HTMLElement).focus({ focusVisible: true } as FocusOptions), [id] as const);
    if (!(await held())) {
      await p.keyboard.press("Shift");
      await target.focus();
    }
    if (!(await held())) {
      await p.keyboard.press("Shift+Tab");
      await p.keyboard.press("Tab");
    }
    if (!(await held())) {
      await p.keyboard.press("Alt+Shift+Tab");
      await p.keyboard.press("Alt+Tab");
    }
  }
  return (await held()) ? undefined : `${MATCH[kind]} does not match`;
}

export function layersRunner(engine: Engine): LayersRunner {
  return async (page: LayersPage): Promise<LayersObservation[]> => {
    const type = ({ chromium, firefox, webkit } as Record<string, typeof chromium | undefined>)[engine];
    let browser;
    try {
      if (type === undefined) throw new Error(`no such engine (${ENGINES.join(", ")})`);
      browser = await type.launch({ headless: true, timeout: 60000 });
    } catch (e) {
      throw new Error(`browser engine ${engine} could not launch: ${(e as Error).message.split("\n")[0]} (the browsers are installed once with pnpm browser:install)`, { cause: e });
    }
    try {
      const e: Emulate = page.emulate ?? {};
      const context = await browser.newContext({ colorScheme: e.colorScheme ?? "light", ...(e.reducedMotion && { reducedMotion: e.reducedMotion }), ...(e.contrast && { contrast: e.contrast }) });
      const p = await context.newPage();
      await p.setContent(page.html);
      const out: LayersObservation[] = [];
      for (const probe of page.probes) {
        let unreached: string | undefined;
        let noBox = false;
        for (const i of probe.interact ?? []) {
          const why = await reach(p, i.id, i.kind);
          if (why === "nobox") { noBox = true; break; }
          if (why !== undefined) { unreached = `${i.kind}: ${why}`; break; }
        }
        for (const r of await p.evaluate(readProbeInPage, [probe.id, probe.props] as const)) out.push({ id: probe.id, ...r, ...(unreached !== undefined && { forced: false, unreached }), ...(noBox && { skip: "a pointer state (hover, active) on an element with no box: nothing to point at" }) });
        if (probe.interact !== undefined) {
          await p.mouse.up();
          await p.mouse.move(0, 0);
          await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        }
      }
      return out;
    } finally {
      await browser.close();
    }
  };
}

// The Playwright runner of the layers form (layers form): `layersRunner(engine)` renders a `LayersPage` in Chromium, Firefox or WebKit and returns `readProbeInPage` for each probe. `playwright-core` is an optional peer: only a
// caller of this subpath needs it, and the browsers are the ones its cache holds (nothing is downloaded here). An engine that cannot launch throws an error naming it: there is no silent skip.
import { chromium, firefox, webkit } from "playwright-core";
import type { Page } from "playwright-core";
import { DEFAULT_WIDTH } from "./layers.js";
import type { Emulate, Interaction, LayersObservation, LayersPage, LayersRunner } from "./layers.js";
import { contentWidthInPage, holdsInPage, readProbeInPage } from "./in-page.js";

export const ENGINES = ["chromium", "firefox", "webkit"] as const;
export type Engine = (typeof ENGINES)[number];

const MATCH: Record<Interaction, string> = { hover: ":hover", active: ":active", focus: ":focus-visible" };
const at = (id: string): string => `[data-lc="${id}"]`;

/** Reaches the state on the probe's element, then checks the engine holds it (`el.matches`). Returns why not, or undefined. */
async function reach(p: Page, id: string, kind: Interaction): Promise<string | undefined> {
  const held = (): Promise<boolean> => p.evaluate(holdsInPage, [id, MATCH[kind]] as const);
  const target = p.locator(at(id));
  if (kind === "hover" || kind === "active") {
    // the probe holds a text node, so it has a box; one that still has none (display: none, a void element) cannot be pointed at: the state is unreached, which fails the run
    try {
      await target.hover({ timeout: 10000 });
    } catch (e) {
      return `the element cannot be pointed at (${(e as Error).message.split("\n")[0]})`;
    }
    if (kind === "active") await p.mouse.down();
  }
  else {
    // `focus({ focusVisible: true })` first in every engine; then the keyboard, which an engine with its own idea of focus-visible needs
    await p.evaluate(([i]) => (document.querySelector(`[data-lc="${i}"]`) as HTMLElement).focus({ focusVisible: true } as FocusOptions), [id] as const);
    if (!(await held())) {
      // an element a press already focused (WebKit focuses a button with text on a mouse press) keeps that focus: blurred and focused again, focus-visible follows how focus came
      await p.evaluate(([i]) => { const e = document.querySelector(`[data-lc="${i}"]`) as HTMLElement; if (document.activeElement === e) e.blur(); e.focus({ focusVisible: true } as FocusOptions); }, [id] as const);
    }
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
      const width = e.viewportWidth ?? DEFAULT_WIDTH;
      const context = await browser.newContext({ viewport: { width, height: 720 }, colorScheme: e.colorScheme ?? "light", ...(e.reducedMotion && { reducedMotion: e.reducedMotion }), ...(e.contrast && { contrast: e.contrast }), ...(e.forcedColors && { forcedColors: e.forcedColors }) });
      const p = await context.newPage();
      await p.setContent(page.html);
      // an emulation the engine does not take is said, never read as if it held: forced colors that do not match are skipped with the engine named; a viewport that is not the width asked for fails the probes
      const rows = (fill: Partial<LayersObservation>): LayersObservation[] => page.probes.flatMap((probe) => Object.keys(probe.props).map((prop) => ({ id: probe.id, prop, got: "", want: "", taken: true, ...fill })));
      if (e.forcedColors === "active" && !(await p.evaluate(() => matchMedia("(forced-colors: active)").matches))) return rows({ skip: `forced colors: ${engine} does not emulate forced-colors: active` });
      if (e.viewportWidth !== undefined && !(await p.evaluate((w) => matchMedia(`(width: ${w}px)`).matches, width))) return rows({ forced: false, unreached: `${engine} did not take a viewport of ${width}px` });
      const out: LayersObservation[] = [];
      for (const probe of page.probes) {
        let unreached: string | undefined;
        // a container is read only at the size the probe asked for: the holder or anchor's content inline size is measured, as the viewport is
        for (const z of probe.sized ?? []) {
          const got = await p.evaluate(contentWidthInPage, z.id);
          if (Math.abs(got - z.width) >= 0.5) { unreached = `the container ${z.name} is ${Math.round(got * 100) / 100}px wide in ${engine}, the probe asked for ${z.width}px (a width, padding or display of the element sets it, not the adapter)`; break; }
        }
        const wanted = probe.interact ?? [];
        // focus first (a press keeps a focus that was there; a press that focuses an element makes focus-visible false in some engines), then the pointer; if the engine drops one on the way, the other order (the pointer first, focus last) is tried
        const attempt = async (list: typeof wanted): Promise<string | undefined> => {
          for (const i of list) {
            const why = await reach(p, i.id, i.kind);
            if (why !== undefined) return `${i.kind}: ${why}`;
          }
          for (const i of list) if (!(await p.evaluate(holdsInPage, [i.id, MATCH[i.kind]] as const))) return `${i.kind}: ${MATCH[i.kind]} was lost by the next state`;
          return undefined;
        };
        const reset = async (): Promise<void> => { await p.mouse.up(); await p.mouse.move(0, 0); await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); };
        if (wanted.length > 0 && unreached === undefined) {
          const focusFirst = [...wanted].sort((x, y) => Number(y.kind === "focus") - Number(x.kind === "focus"));
          unreached = await attempt(focusFirst);
          if (unreached !== undefined && wanted.some((i) => i.kind === "focus") && wanted.length > 1) { await reset(); unreached = await attempt(wanted); }
        }
        for (const r of await p.evaluate(readProbeInPage, [probe.id, probe.props, probe.via ?? {}] as const)) out.push({ id: probe.id, ...r, ...(unreached !== undefined && { forced: false, unreached }) });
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

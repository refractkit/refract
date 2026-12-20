// The browser helper: `withPage(engine, source, fn)` runs `fn` on a headless page of one engine, then closes it. Chromium, Firefox and WebKit come from playwright-core 1.59.1 and the browsers the machine already caches
// (`~/Library/Caches/ms-playwright`: this package downloads none). An engine that cannot launch throws an error naming it: there is no silent skip.
import { readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium, firefox, webkit } from "playwright-core";
import type { Page } from "playwright-core";

export const ENGINES = ["chromium", "firefox", "webkit"] as const;
export type Engine = (typeof ENGINES)[number];
export type { Page };

/** A page: an HTML string, or the files of a build output dir served from `http://refract.test/` (a real origin, so storage works), opened at `entry` (`index.html` by default). */
export type Source = string | { dir: string; entry?: string };

export interface PageOptions {
  colorScheme?: "light" | "dark";
  /** Run in the page before any of its own scripts (e.g. to seed `localStorage`). */
  initScript?: string;
  /** A browser binary to launch instead of the cached one (the launch-failure test points it at a path that is not there). */
  executablePath?: string;
}

const ORIGIN = "http://refract.test";
const TYPES: Record<string, string> = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json" };

/** Launches `engine` headless, opens one page from `source`, runs `fn`, closes the browser. */
export async function withPage<T>(engine: Engine, source: Source, fn: (page: Page) => Promise<T>, options: PageOptions = {}): Promise<T> {
  const type = ({ chromium, firefox, webkit } as Record<string, typeof chromium | undefined>)[engine];
  let browser;
  try {
    if (type === undefined) throw new Error(`no such engine (${ENGINES.join(", ")})`);
    browser = await type.launch({ headless: true, timeout: 60000, ...(options.executablePath !== undefined && { executablePath: options.executablePath }) });
  } catch (e) {
    throw new Error(`browser engine ${engine} could not launch: ${(e as Error).message.split("\n")[0]} (the browsers are installed once with pnpm browser:install)`, { cause: e });
  }
  try {
    const context = await browser.newContext({ colorScheme: options.colorScheme ?? "light" });
    const page = await context.newPage();
    if (options.initScript !== undefined) await page.addInitScript(options.initScript);
    // every request goes to the string or the dir: a page never reaches the network
    await page.route(`${ORIGIN}/**`, async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (typeof source === "string") return route.fulfill({ status: 200, contentType: "text/html", body: source });
      const rel = normalize(path === "/" ? (source.entry ?? "index.html") : path.slice(1));
      if (rel.startsWith("..")) return route.fulfill({ status: 403, body: "" });
      try {
        return await route.fulfill({ status: 200, contentType: TYPES[extname(rel)] ?? "text/plain", body: readFileSync(join(source.dir, rel)) });
      } catch {
        return route.fulfill({ status: 404, body: "" });
      }
    });
    await page.goto(`${ORIGIN}/`);
    return await fn(page);
  } finally {
    await browser.close();
  }
}

/** The computed value of `prop` on the first element matching `selector`; a custom property (`--x`) is read with `getPropertyValue` and trimmed. */
export async function computed(page: Page, selector: string, prop: string): Promise<string> {
  return page.locator(selector).first().evaluate((el, p) => {
    const s = getComputedStyle(el);
    return p.startsWith("--") ? s.getPropertyValue(p).trim() : s.getPropertyValue(p);
  }, prop);
}

/** Sets (or, with `null`, removes) an attribute on the first element matching `selector`. */
export async function setAttr(page: Page, selector: string, name: string, value: string | null): Promise<void> {
  await page.locator(selector).first().evaluate((el, [n, v]) => (v === null ? el.removeAttribute(n!) : el.setAttribute(n!, v)), [name, value] as const);
}

export async function emulateMedia(page: Page, colorScheme: "light" | "dark"): Promise<void> {
  await page.emulateMedia({ colorScheme });
}

export { layersRunner } from "@theme-registry/adapter-conformance/playwright";

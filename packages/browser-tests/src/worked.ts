// The worked example built once with the CSS adapter, with the model and `core` kept: the browser checks compare what an engine computes with what the build resolved (`core.entryAt`), never with the printed text alone.
import { pathToFileURL } from "node:url";
import { build } from "@theme-registry/refract/build";
import { defineAdapter } from "@theme-registry/refract/adapter";
import type { Core, ThemeModel } from "@theme-registry/refract/adapter";
import { css } from "@theme-registry/refract-css";
import { golden } from "@theme-registry/theme-fixtures";

export interface Worked {
  css: string;
  model: ThemeModel;
  core: Core;
  prefix: string;
  messages: { level: string; code: string; problem: string }[];
}

let cached: Promise<Worked> | undefined;

/** The worked example (`golden/theme/theme.ts`), prefix `df`, the css adapter alone, no island. Built once per process. */
export function worked(): Promise<Worked> {
  cached ??= (async () => {
    const theme = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as Record<string, unknown>;
    let kept: { model: ThemeModel; core: Core } | undefined;
    // the same adapter, with a print that keeps what core handed it (the theme's call comes last)
    const spy = defineAdapter({ ...css, print: (model, core, ctx) => ((kept = { model, core }), css.print(model, core, ctx)) });
    const r = await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css: spy } } as never);
    const errors = r.messages.filter((m) => m.level === "error");
    if (errors.length > 0 || kept === undefined) throw new Error(`the worked example did not build: ${errors.map((m) => m.problem).join("; ")}`);
    return { css: (r.outputs["css"]?.["theme.css"] ?? "") as string, ...kept, prefix: "df", messages: r.messages };
  })();
  return cached;
}

/** A page around a stylesheet: the sheet in <head>, a `body` of the caller's markup. */
export const pageOf = (sheet: string, body: string, head = ""): string => `<!doctype html><html><head><meta charset="utf-8">${head}<style>${sheet}</style></head><body>${body}</body></html>`;

/** The registry's modes that list values (the worked example has no on/off mode), in registry order. */
export function valueModes(model: ThemeModel): [string, { values: string[]; default: string }][] {
  return Object.entries(model.context.modes).flatMap(([name, info]) => (info.kind === "values" ? [[name, { values: [...info.values], default: info.default }] as [string, { values: string[]; default: string }]] : []));
}

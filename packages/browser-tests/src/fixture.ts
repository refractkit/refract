// Fixture builders for the correctness fixtures of M1.T4.S11 (step 135a): a raw theme built with the css adapter alone, keeping the model and core the theme's print call got, and the build's messages (an error is a result here, not a throw).
import { build } from "@theme-registry/refract/build";
import { defineAdapter } from "@theme-registry/refract/adapter";
import type { Core, ThemeModel } from "@theme-registry/refract/adapter";
import { css } from "@theme-registry/refract-css";

export interface Message {
  level: string;
  code: string;
  path: string;
  problem: string;
  fix?: string;
}
export interface Sheet {
  css: string;
  derivations: string;
  model: ThemeModel;
  core: Core;
  prefix: string;
}
export interface Attempt {
  messages: Message[];
  errors: Message[];
  /** Present when the theme built (no error). */
  sheet?: Sheet;
}

/** Builds `theme` with the css adapter alone and the given prefix. Never throws on a build error: the errors are the result. */
export async function attempt(theme: Record<string, unknown>, prefix: string): Promise<Attempt> {
  let kept: { model: ThemeModel; core: Core } | undefined;
  const spy = defineAdapter({ ...css, print: (model, core, ctx) => ((kept = { model, core }), css.print(model, core, ctx)) });
  const r = await build(theme as never, { prefix, adapters: ["css"] } as never, { adapters: { css: spy } } as never);
  const messages = r.messages as unknown as Message[];
  const errors = messages.filter((m) => m.level === "error");
  const files = (r.outputs["css"] ?? {}) as Record<string, string>;
  return { messages, errors, ...(errors.length === 0 && kept !== undefined && { sheet: { css: files["theme.css"] ?? "", derivations: files["derivations.js"] ?? "", ...kept, prefix } }) };
}

/** The same, but a build error is thrown with its codes (a fixture that must build). */
export async function built(theme: Record<string, unknown>, prefix: string): Promise<Sheet> {
  const a = await attempt(theme, prefix);
  if (a.sheet === undefined) throw new Error(`the fixture theme did not build: ${a.errors.map((m) => `${m.code} ${m.problem}`).join("; ")}`);
  return a.sheet;
}

// Names that a first-party output spells itself (ADR 0010 decisions 3 and 4, M2.1.T1.S5b): a token's SCSS variable, a part's SCSS mixin, a component's styled-components exports. Each is
// reserved in core for every build (the member lists are `grammar/reserved-names.ts`), so adding an SCSS or styled-components instance later never breaks a theme that builds.
import { CODES } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { isPlain } from "../schema/builder.js";
import { formatPath } from "../schema/path.js";
import { HOLDS_IN_EVERY_BUILD } from "../grammar/names.js";
import { SC_EXPORT_WHY, SCSS_MEMBER_WHY, SCSS_VARIABLE_NAMES, SCSS_VARIABLE_WHY } from "../grammar/reserved-names.js";
import { reservedComponentName, sass, scExports } from "./reserved-component-names.js";

const msg = (path: string, problem: string, fix: string): Message => ({ code: "name.reserved", level: CODES["name.reserved"].level, path, problem, fix });
const sub = (base: string, ...keys: (string | number)[]): string => base + formatPath(["_", ...keys]).slice(1);

const SCSS_VARIABLES: ReadonlySet<string> = new Set(SCSS_VARIABLE_NAMES);
/**
 * A token whose printed name, without the prefix, is a variable of the SCSS module (`$tokens`): `name.reserved` at the token. `names` are printed spellings with their paths (`--df-modes`).
 * A guard: with the first-party subsystems every slot has a namespace, so a variable is `<namespace>-<rest>` and none equals a member. It holds for a custom subsystem (a slot with no
 * namespace) and for a later change of a namespace, so the rule stays and the build wires it (a test stubs a subsystem whose variable equals a member).
 */
export function checkTokenVariableNames(items: readonly { name: string; source: string }[], prefix = ""): Message[] {
  const lead = prefix === "" ? "--" : `--${prefix}-`;
  const out: Message[] = [];
  for (const i of items) {
    if (!i.name.startsWith(lead)) continue;
    const bare = sass(i.name.slice(lead.length));
    if (!SCSS_VARIABLES.has(bare)) continue;
    out.push(msg(i.source, `the token ${JSON.stringify(i.source)} prints ${i.name}, so its SCSS variable would be $${bare}, which is ${SCSS_VARIABLE_WHY}`, `rename the token or its group; ${HOLDS_IN_EVERY_BUILD}`));
  }
  return out;
}

const wording = (output: "scss" | "styled-components", spelling: string, component: string, part?: string): string => {
  const what = part === undefined ? "the component" : "the part";
  if (output === "scss") return `${what} prints the SCSS mixin ${spelling} (@include <namespace>.${spelling}), which is ${SCSS_MEMBER_WHY}`;
  return part === undefined && spelling === scExports(component).fragment
    ? `the component's styles are exported by the styled-components output as ${spelling}, which is ${SC_EXPORT_WHY}`
    : `${what} is exported by the styled-components output as ${spelling}, which is ${SC_EXPORT_WHY}`;
};

/** A component or part whose SCSS mixin (`<component>`, `<component>-<part>`) is a member of the SCSS module, or whose styled-components exports are one of the module's: `name.reserved` at the component or the part. */
export function checkComponentOutputNames(raw: Record<string, unknown>): Message[] {
  const out: Message[] = [];
  const comps = isPlain(raw["components"]) ? (raw["components"] as Record<string, unknown>) : {};
  for (const [name, c] of Object.entries(comps)) {
    if (name === "mixins" || !isPlain(c)) continue;
    const parts = isPlain(c["parts"]) ? Object.keys(c["parts"] as object).filter((k) => k !== "root") : [];
    const places: { part?: string; path: string }[] = [{ path: sub("components", name) }, ...parts.map((part) => ({ part, path: sub("components", name, "parts", part) }))];
    for (const { part, path } of places)
      for (const [output, spelling] of reservedComponentName(name, part)) out.push(msg(path, wording(output, spelling, name, part), `rename the ${part === undefined ? "component" : "part or its component"}, e.g. ${JSON.stringify(part === undefined ? `${name}-ui` : `${part}-part`)}; ${HOLDS_IN_EVERY_BUILD}`));
  }
  return out;
}

// One spelling per DOM state (ADR 0004 decision 5, M1.T5.S12): an `aria` or `data` condition equal to a member of a state (a core state's added member or an alias's) is an error naming the state to write, so one DOM
// state never sits in two bands. The core forms (`aria-pressed="true"`) are the grammar's (`STATE_ARIA`); this pass adds what the theme itself declares in `states`. It reads the raw theme, so the message sits at the written
// condition: the `if` of any `when` entry (a part's, a mixin's in any domain, a global element's) and the subjects of its `has` and `within`, to any depth. A condition holding every attribute of a member (a
// superset, Q912) is the error too. Two states declaring one member is the error at the later one.
import { isPlain } from "../schema/builder.js";
import { CODES } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import type { Context, StateMember } from "./types.js";

type Dict = Record<string, unknown>;
type Attrs = Record<string, string>;

/** The attributes a written `aria` or `data` value names, name to value (`bare` for a name alone), each with the path it sits at under the written value. */
function attrsOf(v: unknown, bare: string): { attrs: Attrs; at: Record<string, string> } | undefined {
  if (typeof v === "string") return { attrs: { [v]: bare }, at: { [v]: "" } };
  if (Array.isArray(v)) return { attrs: Object.fromEntries(v.map((n) => [String(n), bare])), at: Object.fromEntries(v.map((n, i) => [String(n), `[${i}]`])) };
  if (isPlain(v)) return { attrs: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === undefined || x === true ? bare : String(x)])), at: Object.fromEntries(Object.keys(v).map((k) => [k, `.${k}`])) };
  return undefined;
}
const holds = (cond: Attrs, member: Attrs): boolean => Object.entries(member).every(([k, v]) => cond[k] === v);
const same = (a: Attrs, b: Attrs): boolean => Object.keys(a).length === Object.keys(b).length && holds(a, b);
const one = (kind: "aria" | "data", k: string, v: string): string => (v === "" || (kind === "aria" && v === "true") ? `${kind}-${k}` : `${kind}-${k}="${v}"`);
const text = (kind: "aria" | "data", a: Attrs): string => Object.entries(a).map(([k, v]) => one(kind, k, v)).join(" with ");

/** Every `when` entry's `if` object of a raw value, with its path; a `when` list is the only place the grammar puts a condition, so a key named `if` elsewhere (a component, a part, an axis value) is not one. */
export function walk(node: unknown, path: string, onIf: (cond: Dict, path: string) => void): void {
  if (Array.isArray(node)) node.forEach((x, i) => walk(x, `${path}[${i}]`, onIf));
  else if (isPlain(node))
    for (const [k, v] of Object.entries(node)) {
      const p = path === "" ? k : `${path}.${k}`;
      if (k === "when" && Array.isArray(v)) {
        v.forEach((e, i) => {
          if (isPlain(e) && isPlain(e["if"])) onIf(e["if"], `${p}[${i}].if`);
          walk(e, `${p}[${i}]`, onIf);
        });
      } else walk(v, p, onIf);
    }
}

type Member = { state: string; kind: "aria" | "data"; attrs: Attrs };

/** Every `aria`/`data` condition of the theme that holds a member of a state the context holds, and every member two states both declare. */
export function checkMemberSpelling(raw: Dict, context: Context): Message[] {
  const members: Member[] = [];
  const out: Message[] = [];
  const error = (path: string, problem: string, fix: string): void => void out.push({ code: "condition.one-spelling", level: CODES["condition.one-spelling"].level, path, problem, fix });
  for (const s of context.vocabulary.states)
    for (const m of (s.members ?? []) as readonly StateMember[])
      for (const kind of ["aria", "data"] as const) {
        const a = m[kind] === undefined ? undefined : attrsOf(m[kind], kind === "aria" ? "true" : "")?.attrs;
        if (a === undefined || Object.keys(a).length === 0) continue;
        const dup = members.find((x) => x.kind === kind && same(x.attrs, a));
        if (dup !== undefined && dup.state !== s.name) error(`states.${s.name}`, `${text(kind, a)} is already a member of the state ${dup.state}`, `keep the member in one state (${dup.state} or ${s.name}); a state member means one DOM state`);
        else members.push({ state: s.name, kind, attrs: a });
      }
  if (members.length === 0) return out;
  const check = (kind: "aria" | "data", v: unknown, path: string): void => {
    const w = attrsOf(v, kind === "aria" ? "true" : "");
    if (w === undefined) return;
    const hit = members.find((m) => m.kind === kind && holds(w.attrs, m.attrs));
    if (hit === undefined) return;
    const first = Object.keys(hit.attrs)[0]!;
    error(`${path}${w.at[first] ?? ""}`, `${text(kind, hit.attrs)} is a member of the state ${hit.state}${same(w.attrs, hit.attrs) ? "" : `, and this condition holds it`}`, `write state: ${JSON.stringify(hit.state)}${same(w.attrs, hit.attrs) ? "" : " (and the rest of this condition beside it)"}`);
  };
  const subject = (s: unknown, path: string): void => {
    if (!isPlain(s)) return;
    if (s["aria"] !== undefined) check("aria", s["aria"], `${path}.aria`);
    subject(s["has"], `${path}.has`);
  };
  walk(Object.fromEntries(Object.entries(raw).filter(([k]) => k !== "states")), "", (cond, path) => {
    if (cond["aria"] !== undefined) check("aria", cond["aria"], `${path}.aria`);
    if (cond["data"] !== undefined) check("data", cond["data"], `${path}.data`);
    subject(cond["has"], `${path}.has`);
    subject(cond["within"], `${path}.within`);
  });
  return out;
}

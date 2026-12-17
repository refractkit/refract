// The child-theme markers (A0002 decision 11, Q463, Q464, Q500): `$new: true` marks an addition, `$replace: true` replaces
// the parent's node whole. Only a child theme (`partial()`) takes them; a full theme refuses both with a fix.
import { lit, opt } from "../schema/builder.js";
import type { AnyNode, IssueText, ObjOptions, RefineIssue, RefineRule } from "../schema/builder.js";

/** The two child-theme markers: a merge reads and strips them. */
export const MARKS = ["$new", "$replace"] as const;
const KEYS = MARKS;
const refused = (k: string): IssueText => ({ problem: `${k} marks a change in a child theme`, fix: "only a child theme marks additions or replacements: remove it" });
const mark = (k: string) =>
  opt(lit(true, { msg: (v) => (v === false ? { problem: `${k}: false is not a form`, fix: "remove the key" } : { problem: `${k} is true or absent`, fix: `write ${k}: true` }) }) as AnyNode);

/** A marked node with nothing else, or both markers: the child form's own rules (the full theme refuses the markers before). */
const markRules = (noun: string, alone: boolean) => (v: Record<string, unknown>): RefineIssue[] => {
  const out: RefineIssue[] = [];
  const has = (k: string) => v[k] !== undefined;
  if (has("$new") && has("$replace")) out.push({ path: ["$replace"], kind: "clash", text: { problem: "$new and $replace are both written", fix: "one or the other: $new adds, $replace replaces what the parent has" } });
  const content = Object.keys(v).filter((k) => v[k] !== undefined && !KEYS.includes(k as (typeof KEYS)[number]) && k !== "$description" && k !== "$extensions");
  if (!alone && content.length === 0 && (has("$new") || has("$replace"))) {
    const k = has("$new") ? "$new" : "$replace";
    out.push({ path: [k], kind: "missing", text: has("$new") ? { problem: `${k} is written with no value`, fix: `an added ${noun} needs ${noun === "token" ? "a value" : "its content"} (write it beside ${k})` } : { problem: `${k} is written with no value`, fix: `a replaced ${noun} needs its new ${noun === "token" ? "value" : "content"}` } });
  }
  return out;
};

/**
 * Object options for a node that stands for a token, a token child, a component, a part, a mixin or an axis value: the full theme denies the
 * two keys (not in the TS type: it is `RawThemePartial` that carries them), `partial()` takes them as `true`, alone they
 * need content (`alone`: not an axis value, which may have nothing of its own, Q587), and not together.
 */
export const marked = <V extends AnyNode>(o: ObjOptions<V>, noun = "token", alone = false): ObjOptions<V> => ({
  ...o,
  deny: { ...o.deny, ...Object.fromEntries(KEYS.map((k) => [k, refused(k)])) },
  tsDeny: o.tsDeny ?? Object.keys(o.deny ?? {}),
  partialProps: { ...o.partialProps, ...Object.fromEntries(KEYS.map((k) => [k, mark(k)])) },
  partialRefine: [...(o.partialRefine === undefined ? [] : "rule" in o.partialRefine ? [o.partialRefine] : (o.partialRefine as readonly RefineRule[])), { reads: [...KEYS], rule: markRules(noun, alone) }],
  // the schema states the same: a marker has company (beside content or metadata), and the two do not come together
  partialJsonRules: [
    ...(alone ? [] : KEYS.map((k) => ({ if: { required: [k], properties: { [k]: true } }, then: { minProperties: 2 } }))),
    { not: { required: [...KEYS], properties: { $new: true, $replace: true } } },
  ],
});

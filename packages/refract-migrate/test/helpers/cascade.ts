// A small CSS cascade for the winner tests (step 223a): it reads the CSS 0.1 printed (golden, `golden/generate-winners.cjs`) and says which declaration wins each property on an element: specificity, then the
// latest rule. Selectors: classes, attributes, `:hover`-like states, `:disabled`, `:is`, `:not`, `:where`, `:has` (over `kids`) and descendant combinators (over `parent`). Written for these fixtures, not a general engine.
export interface El {
  classes: string[];
  attrs: Record<string, string>;
  pseudo: string[];
  parent?: El;
  kids?: El[];
}
interface Rule {
  sel: string;
  decls: Record<string, string>;
  n: number;
}
export function parseCss(input: string): Rule[] {
  const css = input.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Rule[] = [];
  let n = 0;
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    if (open < 0) break;
    const close = css.indexOf("}", open);
    const head = css.slice(i, open).trim();
    const decls: Record<string, string> = {};
    for (const d of css.slice(open + 1, close).split(";")) {
      const k = d.indexOf(":");
      if (k > 0) decls[d.slice(0, k).trim()] = d.slice(k + 1).trim();
    }
    if (!head.startsWith("@")) rules.push({ sel: head, decls, n: n++ });
    i = close + 1;
  }
  return rules;
}
const splitTop = (s: string, ch: string): string[] => {
  const out: string[] = [];
  let d = 0;
  let cur = "";
  for (const c of s) {
    if (c === "(" || c === "[") d++;
    if (c === ")" || c === "]") d--;
    if (c === ch && d === 0) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
};
type R = { ok: boolean; spec: number };
function simple(tok: string, el: El): R {
  if (tok[0] === ".") return { ok: el.classes.includes(tok.slice(1)), spec: 10 };
  if (tok[0] === "[") {
    const m = /^\[([\w-]+)(?:="?([^"\]]*)"?)?\]$/.exec(tok)!;
    return { ok: m[2] === undefined ? m[1]! in el.attrs : el.attrs[m[1]!] === m[2], spec: 10 };
  }
  if (tok[0] === ":") {
    const m = /^:([\w-]+)(?:\(([\s\S]*)\))?$/.exec(tok)!;
    const [, name, arg] = m;
    if (name === "is" || name === "where" || name === "not") {
      const rs = splitTop(arg!, ",").map((a) => complex(a, el));
      const any = rs.some((r) => r.ok);
      return { ok: name === "not" ? !any : any, spec: name === "where" ? 0 : Math.max(...rs.map((r) => r.spec)) };
    }
    if (name === "disabled") return { ok: "disabled" in el.attrs, spec: 10 };
    if (name === "has") return { ok: (el.kids ?? []).some((k) => splitTop(arg!, ",").some((a) => complex(a, k).ok)), spec: 10 };
    return { ok: el.pseudo.includes(name!), spec: 10 };
  }
  return { ok: true, spec: 0 };
}
function compound(c: string, el: El): R {
  const toks = c.match(/::?[\w-]+(?:\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))?|\.[\w-]+|\[[^\]]+\]|\*/g) ?? [];
  let ok = true;
  let spec = 0;
  for (const t of toks) {
    const r = simple(t, el);
    ok &&= r.ok;
    spec += r.spec;
  }
  return { ok, spec };
}
function complex(sel: string, el: El): R {
  const parts = splitTop(sel.replace(/\s*>\s*/g, " "), " ");
  let cur = el;
  let spec = 0;
  let ok = true;
  for (let i = parts.length - 1; i >= 0; i--) {
    if (i === parts.length - 1) {
      const r = compound(parts[i]!, cur);
      ok &&= r.ok;
      spec += r.spec;
    } else {
      let p = cur.parent;
      let found = false;
      while (p) {
        const r = compound(parts[i]!, p);
        if (r.ok) {
          found = true;
          spec += r.spec;
          cur = p;
          break;
        }
        p = p.parent;
      }
      if (!found) {
        ok = false;
        spec += compound(parts[i]!, { classes: [], attrs: {}, pseudo: [] }).spec;
      }
    }
  }
  return { ok, spec };
}
const camelCss = (p: string): string => p.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
/** A declaration as the longhands it sets (the shorthands these fixtures use; others stay as written), so a shorthand and a longhand are ordered by the rule order. */
export function longhands(p: string, v: string): [string, string][] {
  const sides = ["Top", "Right", "Bottom", "Left"];
  const k = camelCss(p);
  if (k === "background") return [["backgroundColor", v]];
  if (k === "borderColor") return sides.map((s) => [`border${s}Color`, v]);
  if (k === "border") return sides.map((s) => [`border${s}Color`, v.split(" ").pop()!]);
  return [[k, v]];
}
/** The winning declaration of each property on the element, as longhands: its value and the selector that gave it. Specificity first, then the later declaration (a later rule, then a later declaration of one rule). */
export function computed(rules: readonly Rule[], el: El): Record<string, { v: string; sel: string }> {
  const out: Record<string, { v: string; sel: string; key: [number, number] }> = {};
  for (const r of rules)
    for (const s of splitTop(r.sel, ",")) {
      const m = complex(s, el);
      if (!m.ok) continue;
      Object.entries(r.decls).forEach(([p, v], at) => {
        for (const [lp, lv] of longhands(p, v)) {
          const prev = out[lp];
          const key: [number, number] = [m.spec, r.n * 1000 + at];
          if (!prev || key[0] > prev.key[0] || (key[0] === prev.key[0] && key[1] >= prev.key[1])) out[lp] = { v: lv, sel: s, key };
        }
      });
    }
  return Object.fromEntries(Object.entries(out).map(([p, x]) => [p, { v: x.v, sel: x.sel }]));
}

// The two stylesheets read into one form, so a 0.1 class and its 0.2 class compare: each rule is its conditions (from the at-rules and the whole selector; a shape not in the tables is `?…` and never matches) and its declarations,
// each variable read as the token it names with the value behind it.
export interface Rule {
  sel: string;
  at: string;
  body: string;
}
export interface Side {
  /** A variable -> the token's name, the same on both sides. */
  token: (variable: string) => string;
  /** A variable -> its value. */
  vars: ReadonlyMap<string, string>;
}

const px = (n: string, unit: string): number => Math.round(Number(n) * (unit === "rem" || unit === "em" ? 16 : 1) * 1000) / 1000;

const AT: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^@container (?:df-)?([\w-]+) \((?:min-width: |width >= )([\d.]+)(px|rem)\)$/, // a container's name is kebab-cased in 0.2 (a listed rename)
  (m) => `container:${m[1]!.replace(/-/g, "").toLowerCase()}:${px(m[2]!, m[3]!)}`],
  [/^(?:@media )?\((?:min-width: |width >= )([\d.]+)(px|rem|em)\)$/, (m) => `width:${px(m[1]!, m[2]!)}`],
  [/^(?:@media )?\(prefers-color-scheme: (dark|light)\)$/, (m) => `os:${m[1]}`],
  [/^(?:@media )?\(prefers-reduced-motion: reduce\)$/, () => "reduced-motion"],
  [/^(?:@media )?print$/, () => "print"],
  // 0.2 keeps hover to devices that hover
  [/^(?:@media )?\(hover: hover\)$/, () => ""],
];

const ATTR = String.raw`\[data-(?:df-)?(theme|tone)="(\w+)"\]`;
const UNSET = String.raw`:root:not\(:where\(\[data-(?:df-)?theme\]\)\)`;
/** A whole selector (one of a list) -> its conditions. */
const SELECTOR: [RegExp, (m: RegExpExecArray) => string[]][] = [
  [/^\.&$/, () => []],
  // 0.2 keeps a state at one class's weight: its layers give the order
  [/^\.&(?::hover|:where\(:hover\))$/, () => ["hover"]],
  [/^\.&(?::focus-visible|:where\(:focus-visible\))$/, () => ["focus-visible"]],
  [/^\.&:(?:is|where)\(:disabled, \[disabled\](?:, \[aria-disabled="true"\])?\)$/, () => ["disabled"]],
  // a mode attribute on the element or an ancestor
  [new RegExp(String.raw`^\.&:where\(${ATTR}, \[data-(?:df-)?\1="\2"\] \*\)$`), (m) => [`${m[1]}=${m[2]}`]],
  [new RegExp(String.raw`^:where\(${ATTR}\) \.&$`), (m) => [`${m[1]}=${m[2]}`]],
  [new RegExp(String.raw`^\.&:where\(${ATTR}\)$`), (m) => [`${m[1]}=${m[2]}`]],
  [/^:where\(:root:not\(\[data-(?:df-)?theme="(?:dark|light)"\]\)\) \.&$/, () => ["unset"]],
  [new RegExp(String.raw`^\.&:where\(${UNSET}, ${UNSET} \*\)$`), () => ["unset"]],
  // the marked ancestor of a group state
  [/^\.df-group:hover \.&$/, () => ["group-hover"]],
  [/^:where\(\[data-(?:df-)?group\]:hover\) \.&$/, () => ["group-hover"]],
  [/^\.&:where\(\[data-(?:df-)?group\]:hover \*\)$/, () => ["group-hover"]],
  [/^\[data-(?:df-)?group\]:hover \.&$/, () => ["group-hover"]],
  [/^\.&(?::dir\(rtl\)|:where\(:dir\(rtl\)\))$/, () => ["rtl"]],
  [/^\[dir="rtl"\] \.&$/, () => ["rtl"]],
];

/** A selector list, split at the commas outside brackets. */
function alternatives(sel: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < sel.length; i++) {
    if (sel[i] === "(" || sel[i] === "[") depth++;
    else if (sel[i] === ")" || sel[i] === "]") depth--;
    else if (sel[i] === "," && depth === 0) {
      out.push(sel.slice(from, i).trim());
      from = i + 1;
    }
  }
  return [...out, sel.slice(from).trim()];
}

export function conditions(sel: string, at: string): string {
  const around = at
    .split(/ \| | and /)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((part) => {
      const hit = AT.find(([re]) => re.test(part));
      return hit === undefined ? `?at ${part}` : hit[1](hit[0].exec(part)!);
    })
    .filter(Boolean);
  const each = alternatives(sel).map((one) => {
    const hit = SELECTOR.find(([re]) => re.test(one));
    return hit === undefined ? `?selector ${one}` : hit[1](hit[0].exec(one)!).join("+");
  });
  // the selectors of one list say one thing
  return [...new Set([...around, ...new Set(each)])].filter(Boolean).sort().join("+");
}

function value(v: string, side: Side, depth = 0): string {
  const whole = depth > 8 ? v : v.replace(/var\((--[\w-]+)\)/g, (all, name: string) => (side.vars.has(name) ? value(side.vars.get(name)!, side, depth + 1) : all));
  return depth > 0 ? whole : whole.replace(/#[0-9a-fA-F]{3,8}\b|(?:oklch|rgba?|hsla?)\([^)]*\)/g, "COLOUR").replace(/([\d.]+)rem\b/g, (_, n: string) => `${px(n, "rem")}px`).replace(/\b0px\b/g, "0");
}

/** A class's rules as a set of `conditions { declarations }`. */
export function shown(rules: readonly Rule[], side: Side): string[] {
  // the prefixed spelling Safari needs stands beside the property and says the same
  const plain = (body: string): string[] => body.split(";").map((d) => d.trim()).filter((d) => d !== "" && !/^-webkit-(user-select|backdrop-filter):/.test(d));
  const one = (d: string): string => {
    const i = d.indexOf(":");
    const written = d.slice(i + 1).trim();
    const named = written.replace(/var\((--[\w-]+)\)/g, (_, v: string) => `var(${side.token(v).replace(/-/g, "")})`);
    return `${d.slice(0, i)}: ${named} = ${value(written, side)}`;
  };
  return [...new Set(rules.map((r) => `${conditions(r.sel, r.at)} { ${plain(r.body).map(one).join("; ")} }`))].sort();
}

/** Every rule of a stylesheet under each class that has the lead (taken off), with the at-rules around it, and the variables of the root. */
export function classesOf(sheet: string, lead: string): { classes: Map<string, Rule[]>; vars: Map<string, string> } {
  const classes = new Map<string, Rule[]>();
  const vars = new Map<string, string>();
  const stack: string[] = [];
  const re = /\s*(?:(@[^{};]+)\{|(@[^{};]+;)|([^{}@;\s][^{}]*)\{([^{}]*)\}|\})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sheet)) !== null) {
    if (m[1] !== undefined) stack.push(m[1].trim());
    else if (m[3] !== undefined) {
      const sel = m[3].trim().replace(/\s+/g, " ");
      const body = m[4]!.trim().replace(/\s+/g, " ");
      const around = stack.filter((a) => !a.startsWith("@layer")).join(" | ");
      if (around === "" && /^(:root|:where\(:root\))$/.test(sel)) for (const d of body.split(";")) if (d.trim().startsWith("--")) vars.set(d.slice(0, d.indexOf(":")).trim(), d.slice(d.indexOf(":") + 1).trim());
      const cls = new RegExp(String.raw`\.${lead}((?:\\.|[\w-])+)`).exec(sel);
      if (cls === null) continue;
      const name = cls[1]!.replace(/\\(.)/g, "$1");
      classes.set(name, [...(classes.get(name) ?? []), { sel: sel.split(cls[0]).join(".&"), at: around, body }]);
    } else if (m[2] === undefined) stack.pop();
  }
  return { classes, vars };
}

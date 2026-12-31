// `scss/mixins/_<component>.scss` (ADR 0010 decision 4): a mixin for each part, which writes the part's rules on the app's own selector. The rules are the pieces the component's partial prints, in the same layers and
// order. Every selector is the shared printer's: for an include that fixes an axis, the one it prints for the condition without that axis.
import { className } from "@refractkit/core/adapter";
import type { Core, File, ThemeModel } from "@refractkit/core/adapter";
import { declarationLine, printPartOn, selectorItems } from "@refractkit/css-print";
import type { RulePart, RulePiece } from "@refractkit/css-print";
import { rewrite } from "./partials.js";
import { quoted } from "./sass.js";

/** A name as a Sass identifier: one that starts with a digit has it escaped (`\\32 col`), as CSS writes it. */
const ident = (name: string): string => name.replace(/^\d/, (d) => `\\3${d} `);

/** What the mixins share. Not forwarded by `_api.scss`. */
export const partScss = `@use "errors";
@use "sass:list";
@use "sass:meta";
@use "sass:string";

/// The rules in their layer, or as they stand.
@mixin layer($name, $unlayered) {
  @if $unlayered != true and $unlayered != false { @error string.unquote("$unlayered is true or false, not #{meta.inspect($unlayered)}."); }
  @if $unlayered {
    @content;
  } @else {
    @layer #{$name} { @content; }
  }
}

/// The rule the mixin is included in: there must be one, and nothing can follow a pseudo-element.
@function on($fn, $rule, $conditions) {
  @if not $rule { @error string.unquote("#{$fn}: there is no element at the top level; include it inside a rule: .a { @include df.#{string.slice($fn, 1, -3)}; }"); }
  @if $conditions { @return errors.conditionable($fn, $rule); }
  @return true;
}

/// An axis argument as text (\`red\`, \`2\` and \`true\` are values too), or null: the attribute decides.
@function axis($fn, $axis, $value, $known) {
  @if $value == null { @return null; }
  @if not list.index($known, "#{$value}") {
    // 010 is the number 10 to Sass, 1e3 is 1000
    @if meta.type-of($value) == "number" {
      @error string.unquote("#{$fn}: unknown value \\"#{$value}\\": \\"#{$axis}\\" has #{errors.names($known)}. Sass reads an unquoted number its own way; write the value in quotes.");
    }
    $_: errors.unknown($fn, "value", $value, $known, "\\"#{$axis}\\" has");
  }
  @return "#{$value}";
}

/// Whether the rules of a value are printed: always while the attribute decides.
@function has($axis, $value) {
  @return $axis == null or $axis == $value;
}

/// The selector while the attribute decides, or the one for a fixed value.
@function pick($axis, $open, $fixed) {
  @if $axis == null { @return $open; }
  @return $fixed;
}
`;

/** `mixins/_typography.scss`: the text is fixed, the presets are `$typography`. */
const TYPOGRAPHY = `@use "sass:map";
@use "../errors";
@use "../maps";
@use "../part";

/// A typography preset on your own selector: \`.title { @include df.typography(heading); }\` prints its declarations in the parts' base layer, so your own declarations and the theme's states win over them.
/// What a preset has under a state, a mode or a width is not in it (\`$typography\` says what is).
/// $unlayered: true prints them outside the layers: they then beat every layered rule.
@mixin typography($name, $unlayered: false) {
  $_: part.on("typography()", &, false);
  @if not map.has-key(maps.$typography, "#{$name}") {
    $_: errors.unknown("typography()", "preset", $name, map.keys(maps.$typography));
  }
  @include part.layer("refract.base.parts", $unlayered) {
    & {
      @each $property, $value in map.get(maps.$typography, "#{$name}") { #{$property}: $value; }
    }
  }
}
`;

/** Stands for the styled element in a selector on its way to `&`; no theme text can hold it. */
const HERE = "\u0001";
/** `HERE` as the app's rule. After another element (`.p:hover HERE`) the relation goes behind the rule, `&:where(.p:hover *)`: the same elements and the same specificity, and right for any selector of the app's (`.nav a`, a list). */
function onRule(item: string): string {
  const at = item.indexOf(HERE);
  const [before, after] = [item.slice(0, at), item.slice(at + 1).split(HERE).join("*")];
  return before === "" ? `&${after}` : `&:where(${before}*)${after}`;
}

/** The names two parts, or two axes of a component, share once Sass reads them (`_` is `-` to it): each would stop every stylesheet that loads the module. */
export function clashes(model: ThemeModel, core: Core): { path: string; problem: string }[] {
  const out: { path: string; problem: string }[] = [];
  const once = (names: readonly (readonly [path: string, name: string])[], what: string): void => {
    const seen = new Map<string, string>();
    for (const [path, name] of names) {
      const key = name.replace(/_/g, "-");
      const other = seen.get(key);
      if (other === undefined) seen.set(key, path);
      else out.push({ path, problem: `${path} and ${other} are both the ${what} ${key} in Sass, which reads "_" as "-"` });
    }
  };
  once(core.parts(model).map((p) => [`components.${p.replace(".", ".parts.")}`, className(p.slice(0, p.indexOf(".")), { prefix: "", part: p.slice(p.indexOf(".") + 1) })]), "mixin");
  for (const [owner, axes] of Object.entries(model.context.axes)) if (owner.startsWith("components.")) once(Object.keys(axes).map((a) => [`${owner}.axes.${a}`, core.kebab(a)]), "argument");
  return out;
}

export function mixinFiles(model: ThemeModel, core: Core, prefix: string, pieces: readonly RulePiece[]): { files: File[]; index: string } {
  const { context } = model;
  const files: File[] = [];
  const parts = core.parts(model).map((p) => [p.slice(0, p.indexOf(".")), p.slice(p.indexOf(".") + 1)] as const);
  for (const component of new Set(parts.map(([c]) => c))) {
    const info = context.axes[`components.${component}`] ?? {};
    const mixins = parts.filter(([c]) => c === component).map(([, part]) => mixin(component, part, info));
    files.push({ path: `scss/mixins/_${core.kebab(component)}.scss`, contents: `@use "../part";\n\n${mixins.join("\n")}` });
  }

  files.push({ path: "scss/mixins/_typography.scss", contents: TYPOGRAPHY });

  function mixin(component: string, part: string, info: (typeof context.axes)[string]): string {
    // a derived fix can hold several parts: each takes its own selectors
    const mine = pieces.flatMap((piece) => (piece.sharedBy?.map((x) => x.part) ?? (piece.part === undefined ? [] : [piece.part])).filter((p) => p.component === component && p.part === part).map((p) => ({ piece, part: p })));
    // the root takes every axis of the component; another part those it reads on itself
    const read = new Set(mine.flatMap((m) => Object.keys(m.part.condition.axis ?? {})));
    const axes = Object.keys(info).filter((a) => part === "root" || read.has(a));
    const valuesOf = (a: string): string[] => (info[a]!.values.length === 1 && info[a]!.values[0] === true ? ["true", "false"] : info[a]!.values.map(String));
    const arg = (a: string): string => `$${ident(core.kebab(a))}`;

    /** The rule's selector list with the axes in `fixed` taken out of its condition. */
    const selectorOf = (piece: RulePiece, p: RulePart, fixed: readonly string[]): string => {
      const left = Object.entries(p.condition.axis ?? {}).filter(([a]) => !fixed.includes(a));
      const { axis: _, ...others } = p.condition;
      const condition = left.length === 0 ? others : { ...others, axis: Object.fromEntries(left) };
      const same = printPartOn(HERE, { ...p, condition }, context, prefix).filter((s) => s.wrappers.join("\0") === piece.wrappers.join("\0"));
      if (same.length === 0) throw new Error(`scss: the rule ${piece.source} has no selector under ${piece.wrappers.join(" ")} in the mixin of ${component}.${part}`);
      return [...new Set(same.flatMap((s) => selectorItems(s.selector)).map(onRule))].join(", ");
    };
    /** The selector as Sass, one variant per axis the include may fix. */
    const choice = (piece: RulePiece, p: RulePart, open: readonly string[], fixed: readonly string[]): string => {
      const [a, ...rest] = open;
      return a === undefined ? quoted(selectorOf(piece, p, fixed)) : `part.pick(${arg(a)}, ${choice(piece, p, rest, fixed)}, ${choice(piece, p, rest, [...fixed, a])})`;
    };

    const body: string[] = [];
    let conditions = false;
    let layer = "";
    let wrappers = "";
    let depth = 0;
    const line = (text: string): void => void body.push(`${"  ".repeat(depth + 1)}${text}`);
    const close = (to: number): void => {
      while (depth > to) {
        depth--;
        line("}");
      }
    };
    for (const { piece, part: p } of mine) {
      const under = piece.wrappers.join("\0");
      if (piece.layer !== layer) {
        close(0);
        line(`@include part.layer("${piece.layer}", $unlayered) {`);
        depth = 1;
        wrappers = "";
      }
      if (under !== wrappers) {
        close(1);
        for (const w of piece.wrappers) {
          line(`${rewrite.atRule!(w)} {`);
          depth++;
        }
      }
      [layer, wrappers] = [piece.layer, under];
      const from = depth;
      const own = Object.entries(p.condition.axis ?? {});
      if (own.length > 0) {
        line(`@if ${own.map(([a, v]) => `part.has(${arg(a)}, ${quoted(String(v))})`).join(" and ")} {`);
        depth++;
      }
      const selector = own.length > 0 ? `#{${choice(piece, p, own.map(([a]) => a), [])}}` : rewrite.selector!(selectorOf(piece, p, []));
      if (selector !== "&") conditions = true;
      line(`${selector} {`);
      depth++;
      // without the `readable` comments: they would stand in every include
      for (const { note: _, ...d } of piece.declarations) line(declarationLine(d, rewrite));
      close(from);
    }
    close(0);

    const cls = className(component, { prefix, part });
    const name = className(component, { prefix: "", part });
    const classOf = (q: string): string => `\`.${className(q.slice(0, q.indexOf(".")), { prefix, part: q.slice(q.indexOf(".") + 1) })}\``;
    const others = [...new Set(mine.flatMap((m) => m.part.otherParts))].map(classOf);
    // the parts whose rules look at this one: they find it by its class alone
    const followers = [...new Set(pieces.flatMap((x) => x.sharedBy?.map((y) => y.part) ?? (x.part === undefined ? [] : [x.part])).filter((p) => p.otherParts.includes(`${component}.${part}`)).map((p) => classOf(`${p.component}.${p.part}`)))];
    const modes = [...new Set(model.rules.filter((r) => r.owner.path === `components.${component}` && r.owner.kind === "part" && (r.part ?? "root") === part).flatMap((r) => Object.entries(r.sets ?? {}).map(([m, v]) => `\`${core.modeAttributeName(m, { prefix })}="${typeof v === "string" ? core.kebab(v) : String(v)}"\``)))];
    const about = [
      `The rules of \`.${cls}\` on your own selector, with its states and in its layers: \`.a { @include df.${ident(name)}; }\`.${mine.length === 0 ? " This part has no rules of its own." : ""}`,
      ...axes.map((a) => {
        const { default: base } = info[a]!;
        if (!read.has(a)) return `${arg(a)}: nothing here depends on it.`;
        return `${arg(a)}: ${valuesOf(a).map((v) => (base !== undefined && String(base) === v ? `${v} (the default)` : v)).join(", ")}. Left out, the attribute \`${core.attributeName(component, a, { prefix })}\` decides, as on the class.`;
      }),
      "$unlayered: true prints the rules outside the layers: they then beat every layered rule, also the theme's disabled and forced-colors ones. Pass it inside a `@layer` of your own.",
      ...(others.length > 0 ? [`Some rules look at another element of the markup, which needs its class: ${others.join(", ")}. A CSS module renames that class too, and the rules then match nothing: write this include in a plain stylesheet.`] : []),
      ...(followers.length > 0 ? [`${followers.join(", ")} ${followers.length === 1 ? "follows" : "follow"} this part's states and attributes by its class: keep \`${cls}\` on your element where the markup has ${followers.length === 1 ? "it" : "them"}.`] : []),
      ...(modes.length > 0 ? [`The class also sets a mode for what is inside; an include can't, so write the attribute: ${modes.join(", ")}.`] : []),
    ];
    const args = [...axes.map((a) => `${arg(a)}: null`), "$unlayered: false"].join(", ");
    return [
      ...about.map((l) => `/// ${l}`),
      `@mixin ${ident(name)}(${args}) {`,
      `  $_: part.on("${name}()", &, ${conditions});`,
      ...axes.map((a) => `  ${arg(a)}: part.axis("${name}()", ${quoted(a)}, ${arg(a)}, (${valuesOf(a).map((v) => `${quoted(v)},`).join(" ")}));`),
      ...body,
      "}",
      "",
    ].join("\n");
  }
  return { files, index: files.map((f) => `@forward "${f.path.replace(/^scss\/mixins\/_(.*)\.scss$/, "mixins/$1")}";\n`).join("") };
}

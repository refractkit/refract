// `scss/_conditions.scss` (ADR 0010 decision 4): `mode()` and `state()`. A mode's attribute selectors and bound queries and a state's selector come from `_maps.scss`; the parts whose `sets` fixes a mode are a
// private map here, written from the shared printer's own selectors. The floor is Sass 1.50: no `string.split`, no `@elseif`, no `if()`, and `not all and (…)` for a negated query.
import type { Core, ModeInfo, ThemeModel } from "@refractkit/core/adapter";
import { setsSelectors } from "@refractkit/css-print";
import type { Mode } from "@refractkit/css-print";
import { quoted, sassValue } from "./sass.js";
import type { Node } from "./sass.js";

/**
 * Per mode and value, the selectors of the parts whose `sets` fixes it, each matching only where the part's value is the one in force: the mode's own attribute on the same element beats a `sets` (the tokens
 * print the value blocks after it), and a conditioned `sets` beats an unconditioned one (printed after it). `$modes` in `_maps.scss` holds the attribute selectors alone.
 */
function setsMap(model: ThemeModel, core: Core, prefix: string): Node {
  const out = new Map<string, Node>();
  for (const [name, info] of Object.entries(model.context.modes) as [string, ModeInfo][]) {
    if (info.generated === true) continue;
    const values: readonly Mode[] = info.kind === "values" ? info.values : [false, true];
    const attribute = `[${core.modeAttributeName(name, { prefix })}]`;
    const byValue = new Map<string, Node>();
    for (const value of values) {
      const beating = values.filter((v) => v !== value).flatMap((v) => setsSelectors(model, prefix, name, v, true));
      const guarded = (conditioned: boolean): string[] =>
        setsSelectors(model, prefix, name, value, conditioned).map((s) => quoted(`${s}:where(:not(${[attribute, ...(conditioned ? [] : beating)].join(", ")}))`));
      const list = [...guarded(false), ...guarded(true)];
      if (list.length > 0) byValue.set(typeof value === "string" ? core.kebab(value) : String(value), list);
    }
    if (byValue.size > 0) out.set(name, byValue);
  }
  return out;
}

const CONDITIONS = `/// The rules inside apply where the mode has the value: the nearest element that sets the mode wins (itself, an ancestor, or a part that fixes it). That is exact for up to three setting elements inside one another; a fourth that switches again matches the stale value too. A value bound to a
/// media query also applies in that query where nothing sets the mode, and the default value where nothing sets it. Inside a rule, \`.a { @include df.mode(theme, dark) { … } }\` prints
/// \`.a:where([data-df-theme="dark"], [data-df-theme="dark"] *):not(:where(…)), .a:where(…) { … }\` and keeps the specificity of \`.a\`. At the top level it prints a block of its own, \`[data-df-theme="dark"] { … }\`, for
/// custom properties (write one for each value), with \`:root:not(:where([data-df-theme]))\` in the bound query.
@mixin mode($mode, $value) {
  $name: "#{$mode}";
  @if not map.has-key(maps.$modes, $name) {
    $_: errors.unknown("mode()", "mode", $name, map.keys(maps.$modes));
  }
  $info: map.get(maps.$modes, $name);
  $selectors: map.get($info, "selectors");
  $key: "#{$value}";
  @if not map.has-key($selectors, $key) {
    $_: errors.unknown("mode()", "value", $key, map.keys($selectors), "\\"#{$name}\\" has");
  }
  $own: _setters($info, $name, $key);
  $others: ();
  $all: ();
  @each $other, $selector in $selectors {
    $setters: _setters($info, $name, $other);
    $all: list.join($all, $setters, comma);
    @if $other != $key { $others: list.join($others, $setters, comma); }
  }
  // the query this value is bound to, those of the bound values after it (the later one wins), and all of them (they switch the default away)
  $bound: null;
  $later: ();
  $queries: ();
  @if map.has-key($info, "media") {
    @each $other, $query in map.get($info, "media") {
      $queries: list.append($queries, $query, comma);
      @if $bound != null { $later: list.append($later, $query, comma); }
      @if $other == $key { $bound: $query; }
    }
  }
  $default: map.get($info, "default") == $key;
  $root: ":root:not(:where([#{map.get($info, "attribute")}]))";

  @if & {
    $_: _element("mode()", &);
    $d: _one($own);
    $o: _one($others);
    $a: _one($all);
    @if $default and list.length($queries) == 0 {
      &:where(#{$d}, #{$d} *):not(:where(#{$d} #{$o}, #{$d} #{$o} *)),
      &:where(#{$d} #{$o} #{$d}, #{$d} #{$o} #{$d} *),
      &:not(:where(#{$a}, #{$a} *)) { @content; }
    } @else {
      &:where(#{$d}, #{$d} *):not(:where(#{$d} #{$o}, #{$d} #{$o} *)),
      &:where(#{$d} #{$o} #{$d}, #{$d} #{$o} #{$d} *) { @content; }
    }
    @if $bound != null {
      @include _unless($later) {
        @media #{$bound} {
          &:not(:where(#{$a}, #{$a} *)) { @content; }
        }
      }
    }
    @if $default and list.length($queries) > 0 {
      @include _unless($queries) {
        &:not(:where(#{$a}, #{$a} *)) { @content; }
      }
    }
  } @else {
    $block: _join($own);
    @if $default and list.length($queries) == 0 { $block: "#{$block}, #{$root}"; }
    #{$block} { @content; }
    @if $bound != null {
      @include _unless($later) {
        @media #{$bound} {
          #{$root} { @content; }
        }
      }
    }
    @if $default and list.length($queries) > 0 {
      @include _unless($queries) {
        #{$root} { @content; }
      }
    }
  }
}

/// The rules inside apply in the state, as the theme's parts have it: \`.a { @include df.state(hover) { … } }\` prints \`@media (hover: hover) { .a:where(:hover:not(:disabled, …)) { … } }\`; an alias of hover and other
/// members prints both halves. Include it inside a rule.
@mixin state($name) {
  $key: "#{$name}";
  @if not map.has-key(maps.$states, $key) {
    $_: errors.unknown("state()", "state", $key, map.keys(maps.$states));
  }
  @if not & {
    @error string.unquote("state(): there is no element to be in a state at the top level; include it inside a rule: .a { @include df.state(#{$key}) { … } }");
  }
  $_: _element("state()", &);
  $state: map.get(maps.$states, $key);
  @include _half($state) { @content; }
  @if map.has-key($state, "guarded") {
    @include _half(map.get($state, "guarded")) { @content; }
  }
}

@mixin _half($half) {
  $selector: map.get($half, "selector");
  @if map.has-key($half, "media") {
    @media #{map.get($half, "media")} {
      &:where(#{$selector}) { @content; }
    }
  } @else {
    &:where(#{$selector}) { @content; }
  }
}

// inside every query of the list negated: \`not all and (…)\`, since Sass 1.50 can't read \`not (…)\`
@mixin _unless($queries) {
  @if list.length($queries) == 0 {
    @content;
  } @else {
    $rest: ();
    @each $query in $queries {
      @if list.index($queries, $query) > 1 { $rest: list.append($rest, $query, comma); }
    }
    @media not all and #{list.nth($queries, 1)} {
      @include _unless($rest) { @content; }
    }
  }
}

// the selectors that set a value: its attribute's, then the parts whose \`sets\` fixes it
@function _setters($info, $mode, $value) {
  $out: list.append((), map.get($info, "selectors", $value), comma);
  @if map.has-key($_sets, $mode) {
    @if map.has-key(map.get($_sets, $mode), $value) {
      $out: list.join($out, map.get($_sets, $mode, $value), comma);
    }
  }
  @return $out;
}

@function _join($list) {
  $out: "";
  @each $item in $list {
    @if $out != "" { $out: "#{$out}, "; }
    $out: "#{$out}#{$item}";
  }
  @return $out;
}

// several selectors as one compound
@function _one($list) {
  @if list.length($list) == 1 { @return list.nth($list, 1); }
  @return ":where(#{_join($list)})";
}

// Nothing can follow a pseudo-element in a selector, so a rule that ends in one can't take a condition.
@function _element($fn, $rule) {
  @each $complex in $rule {
    @each $simple in selector.simple-selectors(list.nth($complex, list.length($complex))) {
      @if string.index($simple, "::") == 1 or list.index((":before", ":after", ":first-line", ":first-letter"), $simple) {
        @error string.unquote("#{$fn}: \\"#{$rule}\\" ends in a pseudo-element, and no condition can follow one. Include #{$fn} on the element and write the pseudo-element inside it: &#{$simple} { … }");
      }
    }
  }
  @return true;
}
`;

export function conditionsFile(model: ThemeModel, core: Core, prefix: string): string {
  return [
    ...["list", "map", "selector", "string"].map((m) => `@use "sass:${m}";`),
    '@use "errors";',
    '@use "maps";',
    "",
    `$_sets: ${sassValue(setsMap(model, core, prefix))};`,
    "",
    CONDITIONS,
  ].join("\n");
}

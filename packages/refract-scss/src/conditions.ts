// `scss/_conditions.scss` (ADR 0010 decision 4): `mode()` and `state()`. A mode's attribute selectors and bound queries and a state's selector come from `_maps.scss`; the parts whose `sets` fixes a mode are a
// private map here, written from the shared printer's own selectors. The floor is Sass 1.50: no `string.split`, no `@elseif`, no `if()`, and `not all and (…)` for a negated query.
import type { Core, ThemeModel } from "@refractkit/core/adapter";
import { appModes, nearestDefault, nearestValue, whereNotSet, rootOf } from "@refractkit/css-print";
import { quoted, sassValue } from "./sass.js";
import type { Node } from "./sass.js";

/** Per mode and value, the parts whose `sets` fixes it, each guarded as `appModes` says; `$modes` in `_maps.scss` holds the attribute selectors alone. */
function setsMap(model: ThemeModel, core: Core, prefix: string): Node {
  const out = new Map<string, Node>();
  for (const { name, values } of appModes(model, core, prefix)) {
    const byValue = new Map<string, Node>(values.filter((v) => v.sets.length > 0).map((v) => [v.key, v.sets.map(quoted)]));
    if (byValue.size > 0) out.set(name, byValue);
  }
  return out;
}

/** Stands for the selector of a root that carries no attribute of the mode. */
const ROOT = "%root%";
const CONDITIONS = `/// The rules inside apply where the mode has the value: the nearest element that sets the mode wins (itself, an ancestor, or a part that fixes it). That is exact for up to three setting elements inside one another; a fourth that switches again matches the stale value too. A value bound to a
/// media query also applies in that query where nothing sets the mode, and the default value where nothing sets it. Inside a rule, \`.a { @include df.mode(theme, dark) { … } }\` prints
/// \`.a:where([data-df-theme="dark"], [data-df-theme="dark"] *):not(:where(…)), .a:where(…) { … }\` and keeps the specificity of \`.a\`. At the top level it prints a block of its own, \`[data-df-theme="dark"] { … }\`, for
/// custom properties (write one for each value), with \`:root:not(:where([data-df-theme]))\` in the bound query.
///
/// Include it inside the rule, not around it: \`@include df.mode(theme, dark) { .card { … } }\` prints \`[data-df-theme="dark"] .card\`, which also applies below a nearer light element and not on a card that is the switch
/// itself. The attribute must hold a value of the mode (\`data-df-theme="system"\` is none: leave the attribute off instead). For a bound value the content prints twice, and no \`@extend\` can stand in it.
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
  @each $other, $selector in $selectors {
    @if $other != $key { $others: list.join($others, _setters($info, $name, $other), comma); }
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
  $root: "${ROOT}";

  @if & {
    $_: errors.conditionable("mode()", &);
    $d: _one($own);
    @if list.length($others) == 0 {
      & { @content; }
    } @else {
      $o: _one($others);
      // an ancestor is a setter further out, so \`D O\` is another value inside this one; three levels say which is nearest
      @if $default and list.length($queries) == 0 {
        ${nearestDefault("#{$d}", "#{$o}")} { @content; }
      } @else {
        ${nearestValue("#{$d}", "#{$o}").join(",\n        ")} { @content; }
      }
    }
    // where nothing sets the mode: no attribute of it, no part that fixes it
    $any: "[#{map.get($info, "attribute")}]";
    @if map.has-key($_sets, $name) {
      @each $_value, $parts in map.get($_sets, $name) { $any: "#{$any}, #{_join($parts)}"; }
      $any: ":where(#{$any})";
    }
    @if $bound != null {
      @include _unless($later) {
        @media #{$bound} {
          ${whereNotSet("#{$any}")} { @content; }
        }
      }
    }
    @if $default and list.length($queries) > 0 {
      @include _unless($queries) {
        ${whereNotSet("#{$any}")} { @content; }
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
  $_: errors.conditionable("state()", &);
  @each $half in map.get(maps.$states, $key) {
    @if map.get($half, "media") {
      @media #{map.get($half, "media")} {
        &#{map.get($half, "selector")} { @content; }
      }
    } @else {
      &#{map.get($half, "selector")} { @content; }
    }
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
`;

/** The same mixins for a theme whose root is a shadow host: the host that carries the attribute counts as an element that sets the mode. */
const ON_HOST: readonly [string, string][] = [
  ['$out: list.append((), map.get($info, "selectors", $value), comma);', '$out: list.append(list.append((), map.get($info, "selectors", $value), comma), ":host(:where(#{map.get($info, "selectors", $value)}))", comma);'],
  ['$any: "[#{map.get($info, "attribute")}]";', '$any: ":where([#{map.get($info, "attribute")}], :host(:where([#{map.get($info, "attribute")}])))";'],
];
export function conditionsFile(model: ThemeModel, core: Core, prefix: string): string {
  const host = rootOf(core) === ":host";
  const text = (host ? ON_HOST : []).reduce((t, [page, shadow]) => {
    if (!t.includes(page)) throw new Error(`the SCSS conditions no longer hold ${page}`);
    return t.replace(page, () => shadow);
  }, CONDITIONS).split(ROOT).join(host ? ':host(:not(:where([#{map.get($info, "attribute")}])))' : ':root:not(:where([#{map.get($info, "attribute")}]))').split(":root:not(:where([data-df-theme]))").join(host ? ":host(:not(:where([data-df-theme])))" : ":root:not(:where([data-df-theme]))");
  return [
    ...["list", "map", "string"].map((m) => `@use "sass:${m}";`),
    '@use "errors";',
    '@use "maps";',
    "",
    `$_sets: ${sassValue(setsMap(model, core, prefix))};`,
    "",
    text,
  ].join("\n");
}

// `scss/_media.scss` (ADR 0010 decision 4): `media-up/down/only/between()`, `establish()` and `container-up/down()`. The text is fixed: every query, name and width is read from `_maps.scss`, so it is the CSS output's.
// The floor is Sass 1.50: no `string.split`, no `@elseif`, no `if()`.
const MEDIA = `@use "sass:list";
@use "sass:map";
@use "sass:string";
@use "errors";
@use "maps";

/// \`@include df.media-up(md) { … }\` prints \`@media (width >= 768px) { … }\`, the edge the theme's own rules use; a breakpoint at 0 prints the content alone.
@mixin media-up($bp) {
  @include _media(_query("media-up()", "up", $bp)) { @content; }
}

/// \`@include df.media-down(md) { … }\` prints \`@media (width < 768px) { … }\`.
@mixin media-down($bp) {
  @include _media(_query("media-down()", "down", $bp)) { @content; }
}

/// \`@include df.media-only(md) { … }\` prints \`@media (768px <= width < 1024px) { … }\`, up to the next breakpoint; the widest one has no upper edge.
@mixin media-only($bp) {
  @include _media(_query("media-only()", "only", $bp)) { @content; }
}

/// \`@include df.media-between(sm, lg) { … }\` prints \`@media (640px <= width < 1024px) { … }\`; from a breakpoint at 0 it is \`media-down()\` of the second one.
@mixin media-between($from, $to) {
  $a: _breakpoint("media-between()", $from);
  $b: _breakpoint("media-between()", $to);
  $keys: map.keys(maps.$breakpoints);
  $low: map.get(maps.$breakpoints, $a);
  $high: map.get(maps.$breakpoints, $b);
  @if list.index($keys, $a) >= list.index($keys, $b) or $low == $high {
    @error string.unquote("media-between(): \\"#{$a}\\" (#{$low}) is not below \\"#{$b}\\" (#{$high}); write the lower breakpoint first.");
  }
  $query: "(#{$low} <= width < #{$high})";
  @if $low == $low * 0 { $query: "(width < #{$high})"; }
  @include _media($query) { @content; }
}

/// \`@include df.establish(card);\` prints \`container: df-card / inline-size;\`, the declaration of the container's anchor class.
@mixin establish($name) {
  $container: _container("establish()", $name);
  container: string.unquote("#{map.get($container, "name")} / #{map.get($container, "type")}");
}

/// \`@include df.container-up(card, sm) { … }\` prints \`@container df-card (width >= 280px) { … }\`; a size of 0 prints the content alone.
@mixin container-up($name, $size) {
  $container: _container("container-up()", $name);
  $width: _size("container-up()", $name, $size);
  @if $width == "0px" {
    @content;
  } @else {
    @container #{"#{map.get($container, "name")} (width >= #{$width})"} { @content; }
  }
}

/// \`@include df.container-down(card, sm) { … }\` prints \`@container df-card (width < 280px) { … }\`.
@mixin container-down($name, $size) {
  $container: _container("container-down()", $name);
  $width: _size("container-down()", $name, $size);
  @container #{"#{map.get($container, "name")} (width < #{$width})"} { @content; }
}

// a query that holds everywhere is "" here: the content needs no \`@media\`
@mixin _media($query) {
  @if $query == "" {
    @content;
  } @else {
    @media #{$query} { @content; }
  }
}

@function _breakpoint($fn, $bp) {
  $key: "#{$bp}";
  @if not map.has-key(maps.$breakpoints, $key) {
    $_: errors.unknown($fn, "breakpoint", $key, map.keys(maps.$breakpoints));
  }
  @return $key;
}

@function _query($fn, $edge, $bp) {
  $key: _breakpoint($fn, $bp);
  $query: map.get(maps.$queries, $edge, $key);
  // from 0 up is everywhere: no query, as in the CSS output
  $low: map.get(maps.$breakpoints, $key);
  @if $low == $low * 0 and $query == "(width >= #{$low})" { @return ""; }
  @return $query;
}

@function _container($fn, $name) {
  $key: "#{$name}";
  @if not map.has-key(maps.$containers, $key) {
    $_: errors.unknown($fn, "container", $key, map.keys(maps.$containers));
  }
  @return map.get(maps.$containers, $key);
}

@function _size($fn, $name, $size) {
  $sizes: map.get(_container($fn, $name), "sizes");
  $key: "#{$size}";
  @if not map.has-key($sizes, $key) {
    $_: errors.unknown($fn, "size", $key, map.keys($sizes), "\\"#{$name}\\" has");
  }
  @return map.get($sizes, $key);
}
`;

export const mediaScss = MEDIA;

// `scss/_functions.scss` (ADR 0010 decision 4): `token()`, `value()`, `alpha()`, `mix()`, `keyframe()`. The text is fixed but for two private maps: the variable names by their paths, and the tokens whose value in a scope
// core can't know. Members that start with `_` are private to the module. The floor is Sass 1.50: no `string.split`, no `@elseif`, no global colour or map function.
import type { Core, ThemeModel } from "@refractkit/core/adapter";
import { alphaText, mixText } from "@refractkit/css-print";
import { quoted, sassValue } from "./sass.js";
import type { Node } from "./sass.js";
import type { TokensFile } from "./tokens.js";

const FUNCTIONS = `/// The variable of a token, \`var(--…)\`, for a name built at compile time: its path ("colors.brand.600") or its variable's name ("color-brand-600"). A group with a value of its own gives that value.
@function token($name) {
  @return _find("token()", $name, _path("token()", $name));
}

/// The literal value of a token at the default modes, for build-time maths only; \`$scope\` reads an island's or a brand's. It does not follow modes, scopes or \`retheme\`.
@function value($name, $scope: null) {
  $scoped: null;
  @if $scope != null {
    $scoped: "#{$scope}";
    @if not map.has-key(tokens.$scopes-static, $scoped) {
      $_: errors.unknown("value()", "scope", $scoped, map.keys(tokens.$scopes-static));
    }
  }
  $path: _path("value()", $name);
  $var: _find("value()", $name, $path);
  @if $scoped != null {
    @if map.has-key($_unknown-in-scope, $scoped) {
      @if list.index(map.get($_unknown-in-scope, $scoped), _own($path)) { @return _no-value($name, $var, " in the scope \\"#{$scoped}\\""); }
    }
    $own: _look(map.get(tokens.$scopes-static, $scoped), $path);
    @if $own != null { @return $own; }
  }
  $value: _look(tokens.$tokens-static, $path);
  @if $value == null { @return _no-value($name, $var, ""); }
  @return $value;
}

/// The colour with its alpha replaced by \`$a\` (a number or a percentage), as relative colour: Chrome 131, Safari 18, Firefox 133.
@function alpha($color, $a) {
  $_: _colour("alpha()", $color);
  $ok: _at-runtime($a);
  @if meta.type-of($a) == "number" { $ok: math.is-unitless($a) or math.unit($a) == "%"; }
  @if not $ok { @error string.unquote("alpha(): the alpha #{meta.inspect($a)} is no number or percentage; write 0.2 or 20%."); }
  @return string.unquote("${alphaText("#{$color}", "#{$a}")}");
}

/// \`$pct\` of \`$a\` mixed into \`$b\`, as \`color-mix()\` in oklch: Chrome 111, Safari 16.2, Firefox 113.
@function mix($a, $b, $pct: 50%) {
  $_: _colour("mix()", $a);
  $_: _colour("mix()", $b);
  $ok: _at-runtime($pct);
  @if meta.type-of($pct) == "number" {
    @if math.unit($pct) == "%" { $ok: $pct >= 0% and $pct <= 100%; }
  }
  @if not $ok { @error string.unquote("mix(): #{meta.inspect($pct)} is no percentage from 0% to 100%; write 30%."); }
  @return string.unquote("${mixText("#{$a}", "#{$pct}", "#{$b}")}");
}

/// The name the theme's \`@keyframes\` block is printed under.
@function keyframe($name) {
  $key: "#{$name}";
  @if not map.has-key(maps.$keyframes, $key) {
    $_: errors.unknown("keyframe()", "keyframes", $key, map.keys(maps.$keyframes));
  }
  @return string.unquote(map.get(maps.$keyframes, $key));
}

// An amount the browser works out: \`var(--…)\`, \`calc(…)\`.
@function _at-runtime($value) {
  @return meta.type-of($value) == "calculation" or (meta.type-of($value) == "string" and string.index("#{$value}", "(") != null);
}

@function _colour($fn, $value) {
  @if $value == null { @error string.unquote("#{$fn}: the colour is null; a map.get() with a wrong key gives that (keys are quoted strings), token() stops with the names there are."); }
  @return $value;
}

// The path a name stands for: a path as written, a variable's name ("-" and "_" alike) by the table.
@function _path($fn, $name) {
  $text: "#{$name}";
  @if string.index($text, ".") { @return $text; }
  $key: _hyphens($text);
  @if map.has-key($_names, $key) { @return map.get($_names, $key); }
  @if map.has-key(tokens.$tokens, $text) { @return $text; }
  @return _no-variable($fn, $text, $key);
}

// The variable at a path of $tokens; an error that says where the path stops.
@function _find($fn, $written, $path) {
  $node: tokens.$tokens;
  $seen: "";
  $rest: $path;
  @while $rest != null {
    $i: string.index($rest, ".");
    $key: $rest;
    $rest: null;
    @if $i {
      $rest: string.slice($key, $i + 1);
      $key: string.slice($key, 1, $i - 1);
    }
    @if meta.type-of($node) != "map" {
      @if $seen == "" { @return errors.unknown($fn, "token", $written, ()); }
      @error string.unquote("#{$fn}: unknown token \\"#{$written}\\": \\"#{$seen}\\" is a token with nothing under it, so write that.");
    }
    @if not map.has-key($node, $key) {
      $lead: "this theme has";
      @if $seen != "" { $lead: "\\"#{$seen}\\" has"; }
      @return errors.unknown($fn, "token", $written, map.keys($node), $lead);
    }
    $node: map.get($node, $key);
    @if $seen != "" { $seen: "#{$seen}."; }
    $seen: "#{$seen}#{$key}";
  }
  @if meta.type-of($node) == "map" {
    @if not map.has-key($node, "base") {
      @error string.unquote("#{$fn}: \\"#{$written}\\" is a group with no value of its own; \\"#{$seen}\\" has #{errors.names(map.keys($node))}.");
    }
    @return map.get($node, "base");
  }
  @return $node;
}

// The value at a path of a static tree, or null.
@function _look($tree, $path) {
  $node: $tree;
  $rest: $path;
  @while $rest != null {
    $i: string.index($rest, ".");
    $key: $rest;
    $rest: null;
    @if $i {
      $rest: string.slice($key, $i + 1);
      $key: string.slice($key, 1, $i - 1);
    }
    @if meta.type-of($node) != "map" { @return null; }
    @if not map.has-key($node, $key) { @return null; }
    $node: map.get($node, $key);
  }
  @if meta.type-of($node) == "map" { @return map.get($node, "base"); }
  @return $node;
}

// The token's own path: a parent's value may be asked for as "….base".
@function _own($path) {
  $end: string.length($path) - 4;
  @if $end > 1 {
    @if string.slice($path, $end) == ".base" { @return string.slice($path, 1, $end - 1); }
  }
  @return $path;
}

@function _no-value($written, $var, $where) {
  @error string.unquote("value(): the build can't know the value of \\"#{$written}\\"#{$where}; use the variable, #{$var}.");
}

@function _hyphens($text) {
  $out: $text;
  $i: string.index($out, "_");
  @while $i {
    $out: string.slice($out, 1, $i - 1) + "-" + string.slice($out, $i + 1);
    $i: string.index($out, "_");
  }
  @return $out;
}

// An unknown variable name: the words that may follow the longest start of it that some variable has.
@function _no-variable($fn, $written, $key) {
  $start: "";
  $rest: $key;
  @while $rest != null {
    $i: string.index($rest, "-");
    $word: $rest;
    $next: null;
    @if $i {
      $word: string.slice($rest, 1, $i - 1);
      $next: string.slice($rest, $i + 1);
    }
    $rest: null;
    @if list.length(_words("#{$start}#{$word}-")) > 0 {
      $start: "#{$start}#{$word}-";
      $rest: $next;
    }
  }
  $lead: "the theme's variables start with";
  @if $start != "" { $lead: "after \\"#{$start}\\" the theme's variables go on with"; }
  @return errors.unknown($fn, "token variable", $written, _words($start), $lead);
}

@function _words($start) {
  $out: ();
  @each $name, $path in $_names {
    $begins: $start == "";
    @if not $begins { $begins: string.index($name, $start) == 1; }
    @if $begins {
      $word: string.slice($name, string.length($start) + 1);
      $i: string.index($word, "-");
      @if $i { $word: string.slice($word, 1, $i - 1); }
      @if not list.index($out, $word) { $out: list.append($out, $word, comma); }
    }
  }
  @return $out;
}
`;

export function functionsFile(model: ThemeModel, core: Core, tokens: TokensFile): string {
  const left = new Set(tokens.notPrinted.map((x) => x.entry.path));
  const names: Node = new Map(
    core
      .values(model)
      .filter((e) => e.kind !== "keyframes" && !left.has(e.path))
      .map((e) => [core.variableName(e.path, { prefix: "" }).slice(2).replace(/_/g, "-"), quoted(e.path)]),
  );
  const scoped = new Map<string, string[]>();
  for (const { entry, scope } of tokens.unknown) if (scope !== undefined) scoped.set(scope, [...(scoped.get(scope) ?? []), quoted(entry.path)]);
  return [
    ...["list", "map", "math", "meta", "string"].map((m) => `@use "sass:${m}";`),
    '@use "errors";',
    '@use "maps";',
    '@use "tokens";',
    "",
    `$_names: ${sassValue(names)};`,
    `$_unknown-in-scope: ${sassValue(scoped)};`,
    "",
    FUNCTIONS,
  ].join("\n");
}

// `scss/_errors.scss`: the errors the functions and the mixins share: an unknown name, a condition after a pseudo-element. `_api.scss` does not forward it.
export const errorsScss = `@use "sass:list";
@use "sass:selector";
@use "sass:string";

/// The names of a list, each quoted, with commas between.
@function names($list) {
  $out: "";
  @each $item in $list {
    @if $out != "" { $out: "#{$out}, "; }
    $out: "#{$out}\\"#{$item}\\"";
  }
  @return $out;
}

/// Stops the compile: \`$written\` names no $kind (a breakpoint, a mode, a scope ...). \`$known\` are the names there are, after the words \`$lead\`.
@function unknown($fn, $kind, $written, $known, $lead: "this theme has") {
  $end: "this theme has none";
  @if list.length($known) > 0 { $end: "#{$lead} #{names($known)}"; }
  @error string.unquote("#{$fn}: unknown #{$kind} \\"#{$written}\\": #{$end}.");
}

/// Nothing can follow a pseudo-element in a selector, so a rule that ends in one can't take a condition.
@function conditionable($fn, $rule) {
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

// `scss/_errors.scss`: the one "unknown name" error, for the functions and the mixins. `_api.scss` does not forward it.
export const errorsScss = `@use "sass:list";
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
`;

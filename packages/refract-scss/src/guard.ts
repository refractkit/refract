// The version guard (ADR 0010 decision 4, question 231): a feature test, since Sass can't ask its own version. Before 1.50.0 the parent selector stays unresolved inside `:where(:not(…))`, which the printed rules need.
export const guard = `@use "sass:meta";
@use "sass:selector";
@use "sass:string";

@if string.index(meta.inspect(selector.nest(".refract-probe", ":where(:not(.a > &))")), "&") {
  @error "Refract's SCSS needs Dart Sass 1.50.0 or later, and this one is older. Update the one your project uses: npm i -D sass@latest, or npm i -D sass-embedded@latest";
}
`;

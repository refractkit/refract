// The names the catalogue got after 0.2.2 give way: where one meets a name that was there before (a token, a keyword, a component's class), the older meaning stays, so a theme
// that built then builds the same. Said by property: each of these had no short in that release. Both readers of names ask here: the classes `utilityNames` makes and `apply`.
const LATER = /^(?:scroll(?:Margin|Padding)|(?:margin|padding|inset)Block(?:Start|End)$|(?:min|max)(?:Inline|Block)Size$|flexBasis$|order$|text(?:Indent|UnderlineOffset|DecorationThickness)$|border(?:(?:Start|End){2}Radius|(?:Inline|Block)(?:Start|End)Width|(?:Top|Right|Bottom|Left|Inline|Block)(?:Start|End)?Color)$)/;

export const isLater = (property: string): boolean => LATER.test(property);

/**
 * The kebab form of a name (A0002.4, Q767): change-case's word split. A capital after a lower-case letter or a digit starts a word (`fontSize` -> `font-size`, `size2Xl` -> `size2-xl`); a run of
 * capitals is one word, ending where a lower-case letter follows (`URLBar` -> `url-bar`, `HTMLParser` -> `html-parser`). Letters of any script are lowered; `_`, `-` and digits stay as written.
 */
export const kebab = (name: string): string => name.replace(/(?<=[\p{Ll}0-9])(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})/gu, "-").toLowerCase();

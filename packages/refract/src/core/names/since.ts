/**
 * Which of two things with one name has it: the one of the lower rank. The rule for the classes a family makes and for the words of `apply`: the name of the earlier release (`since` of the
 * catalogue's row; none: 0.2.0) holds, so a theme that built then builds the same; of two of one later release the short's owner, then a keyword before a token.
 * Rank 0 is a name of the first release: two of those are an error.
 */
export const nameRank = (since: string | undefined, owner: boolean | undefined, word: boolean): number => {
  const release = (since ?? "0.2.0").split(".").reduce((n, x) => n * 1000 + Number(x), 0);
  return release > 2000 ? release * 4 + +!owner * 2 + +!word : 0;
};

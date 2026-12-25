// Compiled against the built `dist` by test/mixin-groups-types.test.ts (step 265): a group of mixins, in groups, type-checks in the declaration files a user installs; a mixin still rejects an unknown key.
import type { RawThemeInput } from "../../dist/index";

export const flat = { typography: { mixins: { heading: { css: { fontSize: "1rem" } } } } } satisfies RawThemeInput;
export const grouped = { typography: { mixins: { text: { body: { css: { fontSize: "1rem" } }, lead: { use: ["typography.mixins.text.body"], css: { fontSize: "1.25rem" } } } } } } satisfies RawThemeInput;
export const deep = { typography: { mixins: { text: { display: { h1: { css: { fontSize: "3rem" } } } } } } } satisfies RawThemeInput;
export const beside = { typography: { mixins: { text: { body: { css: { fontSize: "1rem" } } }, label: { css: { fontSize: "0.75rem" } } } } } satisfies RawThemeInput;
export const component = { components: { mixins: { focus: { ring: { css: { outline: "2px solid" } } } } } } satisfies RawThemeInput;

// @ts-expect-error a mixin in a group still rejects an unknown key
export const typo = { typography: { mixins: { text: { body: { css: { fontSize: "1rem" }, bogus: 1 } } } } } satisfies RawThemeInput;
// @ts-expect-error and so does a mixin written flat
export const typoFlat = { typography: { mixins: { body: { css: { fontSize: "1rem" }, bogus: 1 } } } } satisfies RawThemeInput;

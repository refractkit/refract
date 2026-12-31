/** `unlayered: true` prints the rules outside the theme's layers: they then beat every layered rule, also the theme's disabled and forced-colors ones, and your own plain declarations beside the fragment: put those after it in `& { … }`. */
export interface StyleFragmentOptions {
  unlayered?: boolean | undefined;
}
/** A part's styles as CSS. An axis you give is fixed to that value; one you leave out follows the element's attribute, as on the class. */
export type StyleFragment<Axes extends object> = (axes?: Axes | null, options?: StyleFragmentOptions | null) => string;

export declare const buttonStyles: {
  /** The styles of `df-button`. Axes: kind (default solid), position (default none). `df-button-icon` looks at this part by its class: keep `df-button` on your element there. */
  root: StyleFragment<{ "kind"?: "solid" | "soft" | "outline" | null | undefined; "position"?: "none" | "first" | "middle" | "last" | null | undefined }>;
  /** The styles of `df-button-icon`. Axes: kind (default solid), position (default none). Give what you gave the root's fragment, a default you rely on too: a rule for an axis left out looks for the root's class. Some rules look at another element, which needs its class: `df-button`. */
  icon: StyleFragment<{ "kind"?: "solid" | "soft" | "outline" | null | undefined; "position"?: "none" | "first" | "middle" | "last" | null | undefined }>;
};

export declare const mixins: {
  /** The theme's typography presets as CSS, in the parts' base layer. What a preset has under a state, a mode or a width is not in it. */
  typography: (name: "control", options?: StyleFragmentOptions | null) => string;
};

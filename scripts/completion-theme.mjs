// Generator for scripts/completion.mjs: a synthetic theme in the 0.2 grammar at scale N (N=1: 81 components, N=4: 324).
// Returns the data (what `checkShape` reads), the TS source (`theme.ts`, written `satisfies RawThemeInput` by default; `ref` and the
// builders come from the package's public entry), the `RefractTokens` augmentation (strictTokens on, as a build writes it) and the probe markers.
//
// A marker is a data key `__m_<name>`: it emits as a comment line `/*@<name>*/` inside the object, and is stripped from the data.
// The measuring script replaces the active probe's marker with the probe's code and every other marker with nothing.

const isObj = (o) => o && typeof o === "object" && !Array.isArray(o);
const IDENT = /^[A-Za-z_$][\w$]*$/;
const R = (path, modifiers) => (modifiers ? { ref: path, modifiers } : { ref: path });
/** A value written with a builder: `text` is the TS source, `data` the plain value it builds (what the shape check reads). */
const call = (text, data) => ({ __call: text, __data: data });
const alphaOf = (path, a) => call(`alpha(${JSON.stringify(path)}, ${a})`, { ref: path, modifiers: [{ alpha: a }] });
const contrastOf = (path, picks) => call(`contrast(${JSON.stringify(path)}, [${picks.map((x) => `ref(${JSON.stringify(x)})`).join(", ")}])`, { ref: path, modifiers: [{ contrast: picks.map((x) => ({ ref: x })) }] });
/** A builder call over a token path with the modifier it writes, nested as the builders nest: `fn("adjust", "colors.x", '{ c: 0.5 }', { adjust: { c: 0.5 } })`. */
const fn = (name, path, argText, arg, extra = "") => call(`${name}(${JSON.stringify(path)}, ${argText}${extra})`, { ref: path, modifiers: [{ [name]: arg }] });
/** A marker inside an array or inside call text: it stays out of the data and out of the file the checker reads. */
const mark = (name) => Object.assign(call(`/*@${name}*/`, undefined), { __drop: true });
const joinOf = (parts) =>
  call(
    "tokens`" + parts.map((x) => (typeof x === "string" ? x : x.local ? `\${local(${JSON.stringify(x.local)})}` : `\${ref(${JSON.stringify(x.ref)})}`)).join("") + "`",
    { join: parts },
  );
const andOf = (...cs) => call(`and(${cs.map(([k, v]) => `${k}(${JSON.stringify(v)})`).join(", ")})`, Object.fromEntries(cs.map(([k, v]) => [k, v])));

/** Builds the theme at scale `n`. */
export function generate(n, variant = "satisfies-input") {
  const paths = new Set();
  const add = (p) => (paths.add(p), p);
  /** A reference to a token path: registers nothing (the path was registered where the token is written). */
  const ref = R;

  // ---- colours: palettes with a ladder, roles over a palette's steps with a dark pair, aliases
  const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
  const palettes = 8 * n;
  const roles = 24 * n;
  const colors = {};
  for (let i = 0; i < palettes; i++) {
    colors[`pal${i}`] = { ladder: `oklch(${55 + (i % 5) * 3}% 0.0${4 + (i % 5)} ${(i * 47) % 360})` };
    add(`colors.pal${i}`);
    for (const s of STEPS) add(`colors.pal${i}.${s}`);
  }
  for (let i = 0; i < roles; i++) {
    const role = `role${i}`;
    colors[role] = {
      palette: `pal${i % palettes}`,
      base: 400,
      hover: 300,
      pressed: 200,
      subtle: 100,
      text: 700,
      modes: { theme: { dark: { subtle: 700, text: 200 } } },
    };
    add(`colors.${role}`);
    for (const c of ["hover", "pressed", "subtle", "text"]) add(`colors.${role}.${c}`);
  }
  // T3: a ladder in the table curve with an anchor and an adjust pin (the marker sits where `curve` is not yet written), a reference and a computed seed,
  // harmony members, a live seed with a derived child
  colors.tuned = { base: "#0d9488", ladder: { anchor: 500, at: { 50: "#f0fdfa", 100: { l: 95, c: 0.4 }, 750: { l: 41, c: 0.95 } }, __m_ladder: 1 } };
  colors.tabled = { base: "#2563eb", ladder: { curve: "table", anchor: 600 } };
  colors.seeded = { base: ref("colors.pal1.500"), ladder: { anchor: 500 } };
  colors.computed = { base: fn("shift", "colors.pal2.500", "4", 4), ladder: { anchor: 500 } };
  colors.hued = { ladder: "#0d9488", harmony: "complement" };
  colors.trio = { ladder: "#f59e0b", harmony: { triadic: ["mint", "coral"] } };
  colors.__m_harmony = 1;
  colors.livebrand = { ladder: "#64748b", live: true };
  colors.liveglow = alphaOf("colors.livebrand", 0.3);
  for (const p of ["tuned", "tabled", "seeded", "computed", "hued", "trio", "hued-complement", "trio-mint", "trio-coral", "livebrand"]) {
    add(`colors.${p}`);
    for (const s of STEPS) add(`colors.${p}.${s}`);
  }
  add("colors.liveglow");
  // the colour functions with their arguments (adjust and shift are written in tokens, like alpha and contrast)
  colors.warm = { base: fn("adjust", "colors.pal0.500", "{ h: 30, c: 0.9, /*@adjust*/ }", { h: 30, c: 0.9 }) };
  colors.deep = fn("shift", "colors.pal0.500", "-12", -12);
  colors.glow = call('alpha(shift("colors.pal0.500", 10), 0.35)', { ref: "colors.pal0.500", modifiers: [{ shift: 10 }, { alpha: 0.35 }] });
  add("colors.warm"), add("colors.deep"), add("colors.glow");
  colors.blank = { ladder: "oklch(60% 0.1 200)", __m_token: 1 }; // a token with no `base`, so completion offers it
  add("colors.blank");
  colors.white = "#ffffff";
  add("colors.white");
  colors.surface = { base: ref("colors.pal0.50"), raised: ref("colors.white"), modes: { theme: { dark: { base: ref("colors.pal0.900"), raised: ref("colors.pal0.800") } } } };
  add("colors.surface"), add("colors.surface.raised");
  colors.ink = { base: ref("colors.pal0.900"), secondary: ref("colors.pal0.600"), modes: { theme: { dark: { base: ref("colors.pal0.50"), secondary: ref("colors.pal0.200") } } } };
  add("colors.ink"), add("colors.ink.secondary");
  colors.line = { base: ref("colors.pal0.200"), modes: { theme: { dark: ref("colors.pal0.700") } } };
  add("colors.line");
  colors.focus = { base: ref("colors.role0"), modes: { theme: { dark: ref("colors.role0.hover") } } };
  add("colors.focus");
  colors.shadow = { base: "oklch(20% 0 0 / 0.2)" };
  add("colors.shadow");
  // derivations: an alpha tint of a palette step, and a contrast pick over a role
  for (let i = 0; i < 4 * n; i++) {
    colors[`tint${i}`] = { base: alphaOf(`colors.pal${i % palettes}.500`, 0.1 + (i % 5) / 20) };
    colors[`on${i}`] = { base: contrastOf(`colors.role${i % roles}`, ["colors.white", "colors.ink"]) };
    add(`colors.tint${i}`), add(`colors.on${i}`);
  }

  // ---- typography: a modular scale with a fluid range, weights, line heights, families
  const typography = {
    fontFamily: { base: "Inter, ui-sans-serif, system-ui, sans-serif", mono: "'JetBrains Mono', ui-monospace, monospace" },
    fontWeight: { base: 400, medium: 500, semibold: 600, bold: 700 },
    lineHeight: { base: 1.5, snug: 1.25, tight: 1.1, loose: 1.75 },
    letterSpacing: { base: 0, tight: -0.02, wide: 0.05 },
    fontSize: { unit: "rem", base: 16, scale: { curve: "modular", ratio: call('/*@ratio*/"major-third"', "major-third"), __m_scale: 1 }, fluid: { to: "xl", base: 20, ratio: "perfect-fourth" }, control: { base: ref("typography.fontSize.md") } },
  };
  for (const s of ["base", "mono"]) add(s === "base" ? "typography.fontFamily" : "typography.fontFamily.mono");
  for (const s of ["medium", "semibold", "bold"]) add(`typography.fontWeight.${s}`);
  add("typography.fontWeight");
  for (const s of ["snug", "tight", "loose"]) add(`typography.lineHeight.${s}`);
  add("typography.lineHeight");
  for (const s of ["tight", "wide"]) add(`typography.letterSpacing.${s}`);
  add("typography.letterSpacing");
  add("typography.fontSize");
  for (const s of ["xs", "sm", "md", "lg", "xl", "2xl", "control"]) add(`typography.fontSize.${s}`);
  // fontFaces: two families (one a string, one the long form with a fallback), keyed by the family names the fontFamily tokens write
  typography.fontFaces = {
    "JetBrains Mono": "/fonts/jetbrains-mono.woff2",
    Inter: {
      faces: [
        { src: "/fonts/inter-var.woff2", weight: "100 900", preload: true },
        { src: "/fonts/inter-italic-var.woff2", weight: "100 900", style: "italic" },
        mark("face"),
      ],
      fallback: { local: "Arial", sizeAdjust: "107%", ascentOverride: "90%", descentOverride: "22%", lineGapOverride: "0%" },
    },
  };
  // derived numbers: multiply, add, pow and round over a token
  typography.lineHeight.double = fn("multiply", "typography.lineHeight.snug", "2", 2);
  typography.lineHeight.cube = fn("pow", "typography.lineHeight.snug", "3", 3);
  typography.fontSize.tuned = fn("round", "typography.fontSize.md", "4", 4);
  add("typography.lineHeight.double"), add("typography.lineHeight.cube"), add("typography.fontSize.tuned");
  typography.mixins = {
    control: {
      css: {
        fontFamily: ref("typography.fontFamily"),
        fontSize: ref("typography.fontSize.control"),
        fontWeight: ref("typography.fontWeight.medium"),
        lineHeight: ref("typography.lineHeight.snug"),
      },
    },
  };

  // ---- layout: a multiples scale, `at` maps on two tokens, sizes
  const layout = {
    spacing: {
      base: 4,
      scale: { curve: "multiples", factors: { "2xs": 1, xs: 2, sm: 3, md: 4, lg: 6, xl: 8, "2xl": 12 } },
      "control-x": { base: ref("layout.spacing.md") },
      "control-y": { base: ref("layout.spacing.xs") },
      page: { base: 16, at: { md: 24, lg: 32 } },
    },
    gutters: { base: 16, at: { md: 24, xl: 32 } },
    sizes: { base: 20, "control-sm": 32, "control-md": 40, "control-lg": 48, control: { base: ref("layout.sizes.control-md") } },
  };
  // derived lengths: multiply and add over a spacing token
  layout.spacing.double = fn("multiply", "layout.spacing.md", "2", 2);
  layout.spacing.wide = fn("add", "layout.spacing.md", '"2px"', "2px");
  add("layout.spacing.double"), add("layout.spacing.wide");
  // structures: the container, columns, a stack and a grid (base is the container's required key; the markers sit where a key is not yet written)
  layout.container = {
    base: "fluid",
    inset: ref("layout.gutters"),
    maxWidth: 1152,
    prose: { base: "fluid", maxWidth: 720, __m_container: 1 },
    stepped: { base: "fixed", maxWidth: "lg" },
  };
  layout.columns = { size: 12, __m_columns: 1 };
  layout.stacks = {
    page: { direction: "column", gap: ref("layout.spacing.md"), when: [{ if: { at: "md" }, direction: "row" }], __m_stack: 1 },
    toolbar: { direction: "row", gap: ref("layout.spacing.sm"), align: "center", justify: "space-between", wrap: "wrap" },
  };
  layout.grids = {
    cards: { templateColumns: "repeat(auto-fill, minmax(16rem, 1fr))", alignItems: "start", gap: ref("layout.gutters") },
  };
  add("layout.spacing");
  for (const s of ["2xs", "xs", "sm", "md", "lg", "xl", "2xl", "control-x", "control-y", "page"]) add(`layout.spacing.${s}`);
  add("layout.gutters");
  add("layout.sizes");
  for (const s of ["control-sm", "control-md", "control-lg", "control"]) add(`layout.sizes.${s}`);

  // ---- borders, effects, animation
  const borders = {
    radius: { base: 8, sm: 4, md: 8, lg: 12, full: 9999, control: { base: ref("borders.radius.md") } },
    width: { base: 1, thin: 1, thick: 2 },
  };
  add("borders.radius");
  for (const s of ["sm", "md", "lg", "full", "control"]) add(`borders.radius.${s}`);
  add("borders.width"), add("borders.width.thin"), add("borders.width.thick");
  const effects = {
    opacity: { base: 1, disabled: 0.45, muted: 0.7 },
    shadow: {
      base: { offsetX: 0, offsetY: 4, blur: 8, spread: -2, color: ref("colors.shadow") },
      sm: [
        { offsetX: 0, offsetY: 1, blur: 2, spread: 0, color: ref("colors.shadow") },
        { offsetX: 0, offsetY: 1, blur: 3, spread: 0, color: ref("colors.shadow") },
      ],
      focus: { offsetX: 0, offsetY: 0, blur: 0, spread: 3, color: ref("colors.focus") },
      // two layers, the marker after them (the probe adds a third layer)
      deep: [{ offsetY: 2, blur: 4, color: ref("colors.shadow") }, { offsetY: 8, blur: 16, spread: -4, color: ref("colors.shadow") }, mark("layer")],
    },
    // a gradient: a stop with a position, a radial one with a shape, and a layered one
    gradient: {
      brand: { angle: 135, stops: [{ color: ref("colors.pal0.100"), position: 0 }, { color: ref("colors.pal0.700"), position: 1 }, mark("stop")] },
      fade: { angle: 180, stops: [{ color: ref("colors.surface") }, { color: alphaOf("colors.surface", 0) }] },
      glow: { type: "radial", shape: "circle", stops: [{ color: alphaOf("colors.pal1.500", 0.4) }, { color: "transparent" }] },
    },
  };
  add("effects.shadow.deep"), add("effects.gradient"), add("effects.gradient.brand"), add("effects.gradient.fade"), add("effects.gradient.glow");
  add("effects.opacity"), add("effects.opacity.disabled"), add("effects.opacity.muted");
  add("effects.shadow"), add("effects.shadow.sm"), add("effects.shadow.focus");
  const animation = {
    duration: { base: 200, fast: 100, slow: 400 },
    easing: { base: "cubic-bezier(0.2, 0, 0, 1)", out: "cubic-bezier(0, 0, 0.2, 1)" },
    delay: { short: 50 },
    keyframes: {
      "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } },
      "slide-up": { from: { opacity: 0, transform: joinOf(["translateY(", { ref: "layout.spacing.md" }, ")"]) }, to: { opacity: 1, transform: "translateY(0)" } },
    },
    animations: {
      "fade-in": { keyframes: "fade-in" },
      "slide-up": { keyframes: "slide-up", duration: ref("animation.duration.slow"), timingFunction: ref("animation.easing.out"), delay: ref("animation.delay.short"), __m_animation: 1 },
    },
    transitions: {
      fade: { property: "opacity", duration: ref("animation.duration"), timingFunction: ref("animation.easing") },
      rise: [{ property: "opacity", duration: ref("animation.duration"), timingFunction: ref("animation.easing") }, { property: "transform", duration: ref("animation.duration.fast"), timingFunction: ref("animation.easing.out"), delay: ref("animation.delay.short") }],
      still: "none",
    },
  };
  add("animation.delay"), add("animation.delay.short");
  for (const k of ["fade-in", "slide-up"]) add(`animation.keyframes.${k}`), add(`animation.animations.${k}`);
  add("animation.keyframes"), add("animation.animations"), add("animation.transitions");
  for (const k of ["fade", "rise", "still"]) add(`animation.transitions.${k}`);
  add("animation.duration"), add("animation.duration.fast"), add("animation.duration.slow");
  add("animation.easing"), add("animation.easing.out");

  // ---- extra tokens so the token count scales with n (about 300 per 1x over the six domains)
  const extra = (slot, count, value) => {
    for (let i = 0; i < count; i++) {
      slot[`x${i}`] = value(i);
    }
  };
  extra(typography.fontWeight, 6 * n, (i) => 100 + (i % 9) * 100);
  extra(typography.lineHeight, 6 * n, (i) => 1 + (i % 10) / 10);
  extra(layout.spacing, 8 * n, (i) => ({ base: 4 + i }));
  extra(layout.sizes, 8 * n, (i) => 16 + i * 4);
  extra(borders.radius, 6 * n, (i) => 2 + i);
  extra(borders.width, 4 * n, (i) => 1 + (i % 4));
  extra(effects.opacity, 4 * n, (i) => (i % 10) / 10);
  extra(animation.duration, 6 * n, (i) => 50 + i * 25);
  extra(effects.shadow, 4 * n, (i) => ({ offsetX: 0, offsetY: 1 + i, blur: 2 + i, spread: 0, color: ref("colors.shadow") }));
  const slotOf = { typography, layout, borders, effects, animation };
  for (const [dom, slots] of Object.entries(slotOf))
    for (const [slot, toks] of Object.entries(slots)) {
      if (slot === "mixins") continue;
      for (const k of Object.keys(toks)) if (/^x\d+$/.test(k)) add(`${dom}.${slot}.${k}`);
    }

  // ---- components
  const COMPONENTS = 81 * n;
  const MIXINS = 4;
  const roleOf = (k, off = 0) => `role${(k + off) % roles}`;
  const components = { mixins: {} };
  for (let m = 0; m < MIXINS; m++)
    components.mixins[`m${m}`] = { css: { boxSizing: "border-box", borderWidth: ref("borders.width.thin"), borderStyle: "solid", borderColor: ref("colors.line") }, vars: { gap: ref("layout.spacing.xs") } };
  for (let k = 0; k < COMPONENTS; k++) {
    const role = roleOf(k);
    const tone = roleOf(k, 3);
    const nParts = 2 + (k % 3);
    const parts = {};
    parts.root = {
      element: "div",
      use: ["typography.mixins.control", `components.mixins.m${k % MIXINS}`],
      css: {
        display: "inline-flex",
        alignItems: "center",
        gap: ref("layout.spacing.control-x"),
        height: ref("layout.sizes.control"),
        paddingInline: ref("layout.spacing.control-x"),
        paddingBlock: ref("layout.spacing.control-y"),
        borderRadius: ref("borders.radius.control"),
        background: ref(`colors.${role}`),
        color: ref("colors.ink"),
        boxShadow: ref("effects.shadow.sm"),
        cursor: "pointer",
        transitionProperty: "background-color, color, box-shadow",
        transitionDuration: ref("animation.duration.fast"),
        transitionTimingFunction: ref("animation.easing"),
      },
      states: {
        hover: { css: { background: ref(`colors.${role}.hover`) } },
        active: { css: { background: ref(`colors.${role}.pressed`) } },
        focusVisible: { css: { outline: "none", boxShadow: ref("effects.shadow.focus") } },
        disabled: { css: { opacity: ref("effects.opacity.disabled"), cursor: "not-allowed" } },
        pressed: { css: { background: ref(`colors.${role}.subtle`) } },
      },
      at: { md: { css: { paddingInline: ref("layout.spacing.page") } }, lg: { css: { gap: ref("layout.spacing.lg") } } },
    };
    if (k % 3 === 0) {
      // conditions (and(...)), a derived colour (a derivation is written in a token, not in a declaration), a tokens join and a local variable
      parts.root.vars = { pad: "8px" };
      parts.root.css.paddingBlock = joinOf([{ local: "pad" }, " 0"]);
      parts.root.css.marginInlineStart = joinOf(["calc(-1 * ", { ref: "borders.width.thin" }, ")"]);
      parts.root.when = [
        { if: andOf(["state", "hover"], ["axis", { kind: "outline" }]), css: { background: ref(`colors.tint${k % (4 * n)}`) } }, // not kind=soft: the value map writes soft + hover (a duplicate, step 141)
        { if: andOf(["state", "focusVisible"], ["at", "md"]), css: { boxShadow: ref("effects.shadow.focus") } },
      ];
    }
    if (k === 0) {
      // a container part, named after its component (the `containers` setting below declares c0), read by an `at` key on a part inside it
      parts.root.container = true;
      parts.root.css.__m_css = 1;
      parts.root.use.push(call('"/*@use*/"', undefined));
      parts.root.use[parts.root.use.length - 1].__drop = true;
    }
    if (k === COMPONENTS - 1) parts.root.css.__m_csslast = 1;
    for (let p = 1; p < nParts; p++) {
      parts[["label", "icon", "badge"][p - 1]] = {
        element: "span",
        css: { ...(k === 0 && p === 1 ? { __m_value: 1 } : {}), color: ref(`colors.${tone}.text`), fontSize: ref("typography.fontSize.sm"), lineHeight: ref("typography.lineHeight.tight") },
        states: k === 0 && p === 1 ? { active: { css: { color: ref(`colors.${tone}`) } }, __m_states: 1 } : { hover: { css: { color: ref(`colors.${tone}`) } } },
        at: { md: { css: { fontSize: ref("typography.fontSize.md") } } },
      };
    }
    if (k === 0 && parts.label) parts.label.at["@c0/md"] = { css: { fontSize: ref("typography.fontSize.lg") } };
    const kindSoft = {
      css: { background: ref(`colors.${role}.subtle`), color: ref(`colors.${role}.text`) },
      states: { hover: { css: { background: ref(`colors.${role}.hover`) } } },
      parts: { label: { css: { fontWeight: ref("typography.fontWeight.semibold") } } },
    };
    components[`c${k}`] = {
      axes: {
        kind: {
          solid: k === 0 ? { __m_axis: 1 } : {},
          soft: kindSoft,
          outline: { css: { background: "transparent", borderColor: ref(`colors.${role}`) }, parts: { label: { css: { color: ref(`colors.${role}.text`) } } } },
        },
        size: {
          $default: "md",
          sm: { css: { height: ref("layout.sizes.control-sm"), paddingInline: ref("layout.spacing.sm") } },
          md: {},
          lg: { css: { height: ref("layout.sizes.control-lg") }, at: { md: { css: { paddingInline: ref("layout.spacing.xl") } } } },
        },
      },
      parts,
    };
  }

  // ---- brands, utilities, globals, top level
  const brands = {
    b0: { colors: { role0: { palette: "pal1" } }, typography: { fontWeight: { base: 500 }, __m_brand: 1 } },
    b1: { colors: { role0: { palette: "pal2" }, role1: { palette: "pal3" } } },
  };
  const utilities = { colors: { at: true, include: ["colors.role0"], __m_utilities: 1 }, spacing: true, mixins: ["typography.mixins.control"] };
  const globals = {
    reset: "reset",
    themeSurface: { color: ref("colors.ink"), background: ref("colors.surface") },
    elements: { body: { css: { margin: 0, fontFamily: ref("typography.fontFamily"), lineHeight: ref("typography.lineHeight") } } },
  };
  const data = {
    modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } } },
    breakpoints: { sm: 640, md: 768, lg: 1024, xl: 1280 },
    containers: { $sizes: { sm: 280, md: 440, lg: 640 }, c0: {} },
    colors, typography, layout, borders, effects, animation, components, brands, utilities, globals,
  };

  // ---- sources
  const markers = [];
  const head = `// GENERATED by scripts/completion-theme.mjs (${COMPONENTS} components, ${paths.size} token paths, variant ${variant}). Do not edit.\n`;
  let text;
  const OLD_DEFINE = `import type { RawTheme, RawThemeInput, RawThemePartial, RawThemePartialInput } from "@theme-registry/refract";

// the signature the package had until step 80b (no longer exported), kept here so the comparison stays reproducible
type ChildInput = RawThemePartialInput & { extends: NonNullable<RawThemeInput["extends"]> };
function defineTheme<E extends RawThemeInput["extends"] = undefined>(raw: (RawThemeInput | ChildInput) & { extends?: E }): undefined extends E ? RawTheme : RawThemePartial {
  return { format: 2, ...raw } as never;
}
`;
  if (variant === "satisfies-input") {
    text = `${head}import { add, adjust, alpha, and, at, axis, contrast, local, multiply, pow, ref, round, shift, state, tokens } from "@theme-registry/refract";\nimport type { RawThemeInput } from "@theme-registry/refract";\n\nexport default ${emit(data, 0, markers)} satisfies RawThemeInput;\n`;
  } else if (variant === "define") {
    text = `${head}import { add, adjust, alpha, and, at, axis, contrast, local, multiply, pow, ref, round, shift, state, tokens } from "@theme-registry/refract";\n${OLD_DEFINE}\nexport default defineTheme(${emit(data, 0, markers)});\n`;
  } else if (variant === "annotated") {
    text = `${head}import { add, adjust, alpha, and, at, axis, contrast, local, multiply, pow, ref, round, shift, state, tokens } from "@theme-registry/refract";\nimport type { RawTheme } from "@theme-registry/refract";\n\nconst theme: RawTheme = ${emit({ format: 2, ...data }, 0, markers)};\nexport default theme;\n`;
  } else if (variant === "satisfies") {
    text = `${head}import { add, adjust, alpha, and, at, axis, contrast, local, multiply, pow, ref, round, shift, state, tokens } from "@theme-registry/refract";\nimport type { RawTheme } from "@theme-registry/refract";\n\nconst theme = ${emit({ format: 2, ...data }, 0, markers)} satisfies RawTheme;\nexport default theme;\n`;
  } else if (variant === "plain-fn") {
    text = `${head}import { add, adjust, alpha, and, at, axis, contrast, local, multiply, pow, ref, round, shift, state, tokens } from "@theme-registry/refract";\nimport type { RawTheme, RawThemeInput } from "@theme-registry/refract";\n\nfunction define(raw: RawThemeInput): RawTheme {\n  return raw as RawTheme;\n}\n\nexport default define(${emit(data, 0, markers)});\n`;
  } else if (variant === "split") {
    const keys = Object.keys(data).filter((k) => isObj(data[k]) && !["modes", "breakpoints"].includes(k));
    const consts = keys.map((k) => `const ${k}: RawTheme[${JSON.stringify(k)}] = ${emit(data[k], 0, markers)};\n`).join("\n");
    const rest = Object.keys(data).filter((k) => !keys.includes(k));
    const top = [...rest.map((k) => `  ${k}: ${emit(data[k], 1, [])},`), ...keys.map((k) => `  ${k},`)].join("\n");
    text = `${head}import { add, adjust, alpha, and, at, axis, contrast, local, multiply, pow, ref, round, shift, state, tokens } from "@theme-registry/refract";\nimport type { RawTheme, RawThemeInput, RawThemePartial, RawThemePartialInput } from "@theme-registry/refract";\n${OLD_DEFINE.replace(/^import type.*\n/, "")}\n${consts}\nexport default defineTheme({\n${top}\n});\n`;
  } else throw new Error(`unknown variant ${variant}`);
  const tokens = `// GENERATED: the token paths of theme.ts (${paths.size}), as a build writes them (strictTokens on).\nexport {};\ndeclare module "@theme-registry/refract" {\n  interface RefractTokens {\n${[...paths].map((p) => `    ${JSON.stringify(p)}: true;`).join("\n")}\n  }\n}\n`;
  return { data: strip(data), text, tokens, markers, components: COMPONENTS, tokenPaths: paths.size };
}

/** The data without marker keys (what the runtime check reads). */
function strip(v) {
  if (Array.isArray(v)) return v.filter((x) => !(isObj(x) && x.__drop)).map(strip);
  if (!isObj(v)) return v;
  if ("__call" in v) return strip(v.__data);
  return Object.fromEntries(Object.entries(v).filter(([k]) => !k.startsWith("__m_")).map(([k, x]) => [k, strip(x)]));
}

/** TS source of a value: `{ ref }` -> `ref("…")`, a marker key -> a comment line. */
function emit(v, ind, markers) {
  const pad = "  ".repeat(ind), pad1 = "  ".repeat(ind + 1);
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) {
    const items = v.map((x) => emit(x, ind + 1, markers));
    const flat = `[${items.join(", ")}]`;
    return flat.length < 100 && !flat.includes("\n") ? flat : `[\n${items.map((s, i) => pad1 + s + (v[i] && v[i].__drop ? "" : ",")).join("\n")}\n${pad}]`;
  }
  if ("__call" in v) return v.__call;
  const keys = Object.keys(v);
  if (typeof v.ref === "string" && keys.every((k) => k === "ref" || k === "modifiers")) {
    return v.modifiers ? `ref(${JSON.stringify(v.ref)}, { modifiers: ${emit(v.modifiers, ind + 1, markers)} })` : `ref(${JSON.stringify(v.ref)})`;
  }
  if (!keys.length) return "{}";
  const hasMarker = keys.some((k) => k.startsWith("__m_"));
  const lines = keys.map((k) => {
    if (k.startsWith("__m_")) {
      const name = k.slice(4);
      markers.push(name);
      return `${pad1}/*@${name}*/`;
    }
    return `${pad1}${IDENT.test(k) ? k : JSON.stringify(k)}: ${emit(v[k], ind + 1, markers)}`;
  });
  const body = keys.map((k, i) => (k.startsWith("__m_") ? lines[i] : lines[i] + ","));
  if (!hasMarker) {
    const flat = `{ ${lines.map((s) => s.trim()).join(", ")} }`;
    if (flat.length < 100 && !flat.includes("\n")) return flat;
  }
  return `{\n${body.join("\n")}\n${pad}}`;
}

# styled-components: Add it to your app
<!-- template: guide -->

The styled-components adapter prints your theme as modules: a component for every part of your components, `GlobalStyle` for the rest of the theme, and your tokens, breakpoints, modes and states for your own styled components.

Use it when your app is written with styled-components. The styled components carry the same class names and attributes as the [CSS adapter's](../css/start.md) helpers and theme, in the same cascade layers, so markup written for one works with the other. It needs styled-components 6.4.0 or later and React 18 or later. The examples are for an app named `acme-web`, so every name starts with `acme`; the prefix comes from the `name` in your `package.json`.

## Quick start

In the app's folder, a Vite or Next.js app:

```sh
npx @refractkit/core init --adapter styled-components
```

`init` installs `@refractkit/core`, `@refractkit/styled-components`, the plugin for your bundler and `styled-components`, each only if the app has none. It writes `theme.ts` and `refract.config.ts`, builds the theme into `./refract/`, adds the `@refract-theme` alias and puts `GlobalStyle` at your app's root. Read what it prints: it says what it changed and what is left for you to do.

One thing is left in a new Vite or Next.js app. Its starter stylesheet styles `body`, `h1` and other elements outside any cascade layer, so those rules beat the theme. `init` names the files and says what to do with each. Deleting the template rules is enough.

Then give the theme a button. Replace `theme.ts` with this:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" } } },
  breakpoints: { md: 768 },
  colors: {
    brand: "#3b5bdb",
    text: "#1f2937",
    surface: { base: "#ffffff", modes: { theme: { dark: "#111827" } } },
  },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: { base: 16, scale: "major-third" } },
  layout: { spacing: { sm: 8, md: 16 }, columns: 12 },
  globals: {
    reset: true,
    themeSurface: { color: ref("colors.text"), background: ref("colors.surface") },
    elements: { body: { css: { fontFamily: ref("typography.fontFamily") } } },
  },
  components: {
    button: {
      axes: {
        kind: {
          solid: { apply: "bg-brand text-surface" },
          soft: { apply: "bg-surface text-brand" },
        },
      },
      parts: {
        root: { element: "button", apply: "py-sm px-md border-none" },
        icon: {
          element: "span",
          css: { display: "inline-block" },
          when: [{ if: { within: { part: "root", state: "hover" } }, css: { transform: "translateX(2px)" } }],
        },
      },
    },
  },
} satisfies RawThemeInput;
```

[`globals`](../../theme/globals.md) puts the font and the colours on the page itself; without it only your components have them. The headings are sized from the [`scale`](../../reference/values.md#values-typography-fontSize-scale). Each [axis](../../start/glossary.md#rule-glossary-axis) is a choice the component offers. Here `kind` is `solid` (the first value, so the default) or `soft`. [`element`](../../theme/components.md) is the tag a part renders; a part without one is a `div`. `apply` takes the theme's utility names, `css` takes plain declarations. The dark values follow the OS ([`bind`](../../reference/values.md#values-modes-bind)), and the icon moves while its button is [hovered](../../reference/values.md#values-states-as).

Run `npm run dev`. Saving `theme.ts` rebuilds the theme.

## What you get

The build writes a `styled/` folder into `./refract/`. You import all of it from `@refract-theme/styled`:

| Import | What it is |
| --- | --- |
| `Button`, `ButtonIcon` | a styled component for each part, its axes as props |
| `GlobalStyle` | tokens, modes, keyframes, reset, globals, structures and utility classes; render it once |
| `vars`, `theme` | your tokens as `var(--…)`, or as literal values |
| `media`, `container`, `mode`, `state`, `alpha`, `mix` | your theme's conditions and two colour functions, for your own styled components |
| `buttonStyles`, `mixins` | a part's styles, or a text preset, to put on your own styled component |
| `Scope`, `scope` | a brand or a mode for part of a page |

`init` also adds the alias, so `@refract-theme/styled` works in your code and in the type check.

## Global styles, once

`init` renders `<GlobalStyle />` at your app's root. Without it the parts have no tokens.

`GlobalStyle` holds the [utility classes](../../theme/utility-classes.md) your app's files use, and it is in every server response. A page that links a stylesheet, which the browser caches, has a smaller response: on a large real theme with five components on the page, 3 kB (gzip) against 15 kB with `GlobalStyle`.

Choose by what you have:

- **A small theme, or pages that are not rendered on a server:** keep `GlobalStyle`. One import, no CSS file.
- **A large theme on server-rendered pages:** add the CSS adapter and link `theme.css` in place of `<GlobalStyle />`. `init --adapter css,styled-components` sets this up: it loads the stylesheet and renders no `GlobalStyle`.

## A button, three ways

**The component.** Its axes are props:

```tsx
import { Button, ButtonIcon } from "@refract-theme/styled";

export const Toolbar = () => (
  <>
    <Button>Save <ButtonIcon>→</ButtonIcon></Button>
    <Button kind="soft">Cancel</Button>
  </>
);
```

**Your own component on top of it.** `styled(Button)` keeps the axes, and your plain declarations win over the theme's:

```tsx
import { styled } from "styled-components";
import { Button, vars } from "@refract-theme/styled";

const Wide = styled(Button)`
  inline-size: 100%;
  margin-block-start: ${vars.layout.spacing.md};
`;

export const Save = () => <Wide kind="soft">Save</Wide>;
```

**The part's styles on an element of your own.** A fragment is the button's CSS as a string. Give it an axis value and it is built in:

```tsx
import { styled } from "styled-components";
import { buttonStyles } from "@refract-theme/styled";

const LinkButton = styled.a`
  ${buttonStyles.root({ kind: "soft" })}
`;

export const Docs = () => <LinkButton href="/docs">Docs</LinkButton>;
```

## A component of your own

`vars` follows modes and brands. `media.up("md")` is your theme's breakpoint, `mode.theme.dark` your dark mode and `state.hover` your hover, with the same selectors as the theme's own rules:

```tsx
import { styled } from "styled-components";
import { media, mode, state, vars } from "@refract-theme/styled";

const Card = styled.article`
  padding: ${vars.layout.spacing.sm};
  background: ${vars.colors.surface};
  color: ${vars.colors.text};
  border: 1px solid ${vars.colors.brand};
  ${media.up("md")`padding: ${vars.layout.spacing.md};`}
  ${mode.theme.dark`color: #f3f4f6;`}
  ${state.hover`border-width: 2px;`}
`;

export const Note = () => <Card>Saved.</Card>;
```

The same breakpoints are also a prop of the layout components (`<Col md={{ span: 4 }}>`), a key of a responsive axis (`size={{ base: "sm", md: "lg" }}`) and a prefix of a utility class (`acme-md:p-md`, when the theme [lists the family at that width](../../theme/utility-classes.md#switch-the-families-on)).

A server component can use all of it: `vars`, the helpers and the parts.

## Why the styles are static

No prop reads a style: every axis is an attribute on the element, and each part's CSS is one fixed string. So a part's class never changes with its props, styled-components does no work when a prop changes, and a server component can hold the tokens.

## Wire it by hand

Use this if `init` could not edit a file (it prints the lines to paste), or if you set things up yourself.

Install, and add `refract.config.ts` with `adapters: ["styled-components"]` ([Configure adapters](../configure-adapters.md); the other names are [the values `use` takes](../../reference/values.md#values-adapters-use)):

```sh
npm install styled-components
npm install -D @refractkit/core @refractkit/styled-components
```

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  themes: ["./theme.ts"],
  adapters: ["styled-components"],
} satisfies RefractConfig;
```

Point `@refract-theme` at the output in your `tsconfig.json` (in a create-vite app, `tsconfig.app.json`), under `compilerOptions`:

```txt
"paths": {
  "@refract-theme": ["./refract/index"],
  "@refract-theme/*": ["./refract/*"]
}
```

Build the theme before the type check, in your `package.json`. The bundler plugins below build and watch while the dev server and the bundler run, but a `tsc` step in your `build` script runs before them:

```txt
"scripts": {
  "prebuild": "refract build",
  "prepare": "refract build"
}
```

`prepare` runs after an install, so a fresh clone has the types. Add `/refract/` to `.gitignore`: the folder is built, not written.

Without a plugin, run `refract build --watch` beside your dev server ([CLI](../../reference/cli.md)).

### Vite

Vite does not read `paths`, so give it the alias too, and add the plugin (`npm install -D @refractkit/vite`). In `vite.config.ts`, with your React plugin:

```txt
import { fileURLToPath } from "node:url";
import { refract } from "@refractkit/vite";

export default defineConfig({
  resolve: { alias: { "@refract-theme": fileURLToPath(new URL("./refract", import.meta.url)) } },
  plugins: [react(), refract()],
});
```

Then render `GlobalStyle` beside your app, in `src/main.tsx`:

```txt
import { GlobalStyle } from "@refract-theme/styled";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GlobalStyle />
    <App />
  </StrictMode>,
);
```

### Next.js, app router

Next needs styled-components' [style registry](https://styled-components.com/docs/advanced#nextjs), as any app with styled-components does. Put `GlobalStyle` in it, in a client file, `app/refract-registry.tsx`:

```txt
"use client";

import { useServerInsertedHTML } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ServerStyleSheet, StyleSheetManager } from "styled-components";
import { GlobalStyle } from "@refract-theme/styled";

export default function RefractRegistry({ children }: { children: ReactNode }) {
  const [sheet] = useState(() => new ServerStyleSheet());
  useServerInsertedHTML(() => {
    const styles = sheet.getStyleElement();
    sheet.instance.clearTag();
    return <>{styles}</>;
  });
  if (typeof window !== "undefined")
    return (
      <>
        <GlobalStyle />
        {children}
      </>
    );
  return (
    <StyleSheetManager sheet={sheet.instance}>
      <GlobalStyle />
      {children}
    </StyleSheetManager>
  );
}
```

In `app/layout.tsx` wrap everything in `<body>`, `<RefractRegistry>{children}</RefractRegistry>` (a component left outside it gets no styles in the server's HTML), and in `next.config.ts` turn on the compiler option and add the plugin (`npm install -D @refractkit/next`, Next 16 or later):

```txt
import { withRefract } from "@refractkit/next";

export default withRefract({
  compiler: { styledComponents: true },
});
```

In the pages router, render `<GlobalStyle />` in `_app` and collect the server's styles in `_document` with `ServerStyleSheet`, as the [same guide](https://styled-components.com/docs/advanced#nextjs) shows.

A theme with [font faces](../../theme/typography.md#fonts-you-host) also writes `styled/fonts.css`: import `@refract-theme/styled/fonts.css` once, at the root.

## Things that surprise

**Next's webpack build ships every component to every page once a server file imports from `@refract-theme/styled` in a layout.** Turbopack, Next's default, does not. In a webpack app, import components in `"use client"` files, and in server files import from the parts of the module that hold no components:

```tsx
import { Scope } from "@refract-theme/styled/scope";
import { vars } from "@refract-theme/styled/tokens";
import { Col, Row } from "@refract-theme/styled/structures";

export const Page = () => (
  <Scope value={{ theme: "dark" }} style={{ padding: vars.layout.spacing.md }}>
    text
  </Scope>
);
```

`scope()` and the portal helpers are in `@refract-theme` itself. A server page (not a layout) that imports a component ships all of them on that page only.

**Importing `GlobalStyle` in a server layout does the same.** Keep it in a client file, as `init` does in the style registry.

**After a theme edit, Next's dev server can order rules differently until you restart it.** Where a part and a structure class sit on one element (`<Button className="acme-stack-bar">`), the part wins on a fresh start. With Turbopack, after you save the theme the structure's rule can win, and reloading the page does not put it back: restart the dev server before you chase such a difference. Vite and `next dev --webpack` reload the page and keep the order. Production builds are not affected.

**A `mode.*` block beats the plain declarations of its template, wherever it stands.** The template's plain declarations are written first, whatever order you write them in. Put both values in conditions, or neither:

```tsx
import { styled } from "styled-components";
import { Button, mode } from "@refract-theme/styled";

const Save = styled(Button)`
  ${mode.theme.light`color: #1d4ed8;`}
  ${mode.theme.dark`color: #93c5fd;`}
`;
```

**In a server file, write `state.first`, not `&:first-child`.** styled-components puts a `<style>` before each component you define there, and `:first-child`, `:nth-child()` and `+` count it. The theme's states `first`, `last`, `only`, `odd` and `even` don't. With `theme.css` loaded too, `odd` and `even` on a theme part still count it.

**A pseudo-element goes inside the helper.** A condition can't follow `::before`:

```tsx
import { styled } from "styled-components";
import { mode } from "@refract-theme/styled";

const Tag = styled.span`
  &::before { content: "#"; }
  ${mode.theme.dark`&::before { opacity: 0.6; }`}
`;
```

**`attrs` runs too late for axes, `overrides` and `instance`.** Nothing warns: `styled(Button).attrs({ kind: "soft" })` renders the default kind. Wrap the component:

```tsx
import type { ComponentProps } from "react";
import { Button } from "@refract-theme/styled";

export const SoftButton = (props: ComponentProps<typeof Button>) => <Button kind="soft" {...props} />;
```

**To change the element of a `styled(Col)` or another layout component, use `forwardedAs`.** `as` replaces the component itself, and with it the settings:

```tsx
import { styled } from "styled-components";
import { Col } from "@refract-theme/styled";

const Main = styled(Col)``;

export const Content = () => <Main forwardedAs="main" span={{ base: 12, md: 8 }}>text</Main>;
```

**An app with cascade layers of its own has to say where they stand against the theme's,** `refract`. The later name wins: `@layer refract, app;` lets your layer beat the theme, and `@layer app, refract;`, which `init` suggests for a template's leftover rules, lets the theme beat them. Declare the order in an inline `<style>` that is first in `<head>`:

```txt
<style>@layer refract, app;</style>
```

In Next's app router, write `@layer refract, app;` as the first line of your global stylesheet instead: React puts the stylesheet's link above an inline style.

**`theme.css` beside the styled components loads the theme twice.** `init` picks one. If you load both, rules of the same weight in the same layer go by the order of the two sheets, so a fragment on your own element can lose to a structure class that it beats under CSS.

**Plain Node (no bundler) needs the file name,** `import { vars } from "./refract/styled/index.js"`. Node does not import a folder.

**Jest, with a theme shipped as a package,** has to transform it: `transformIgnorePatterns: ["/node_modules/(?!@acme/theme/)"]`. Jest's jsdom 26 also ignores rules inside `@layer`, so `toHaveStyle` sees none of the theme's styles; check classes and attributes there.

## Common mistakes

### A value the axis doesn't have

```txt
error TS2769: No overload matches this call.
```

`<Button kind="ghost">` is a type error: the props are the theme's own axes and values.

### A breakpoint the theme doesn't have

```txt
media.up(): unknown breakpoint "xl": this theme has "md"
```

The helpers throw this in development, and the type check rejects the name before that.

### A helper called like a function

```txt
the helper for (width >= 768px) takes its block in backticks: ${media.up("md")`color: red;`}
```

Write the block after the call in backticks, not in brackets.

## Next steps

- [styled-components reference](reference.md): Every component, helper, option and import path.
- [Components](../../theme/components.md): Declare parts and axes; the components follow them.
- [Modes](../../theme/modes.md): Light and dark, and a mode of your own.

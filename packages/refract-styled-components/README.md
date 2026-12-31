# @refractkit/styled-components

The styled-components output adapter for [`@refractkit/core`](https://refractkit.com). Not released yet: it prints the
frame of the `styled` module (the layer constant and the two entry modules), with no components or tokens.

In `refract.config.ts`:

```ts
export default { adapters: [{ use: "styled-components" }] };
```

In the app, after a build:

```js
import { LAYERS } from "refract/styled";
```

The printed modules need styled-components 6.1.5 or later (an older one is an error when they load) and React 18 or
later. Option: `js` (default `true`); with `js: false` the modules are TypeScript sources.

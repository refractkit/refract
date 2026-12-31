---
"@refractkit/core": patch
---

In an app, the styled-components output prints only the utility classes the project's files use, as the CSS output does. `GlobalStyle` is in every server response, so a theme with many utilities made each page large. A theme you publish still prints them all.

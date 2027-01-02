---
"@refractkit/core": patch
"@refractkit/dtcg": patch
"@refractkit/dtcg-import": patch
---

New: `{ use: "dtcg", for: "figma" }` writes the token files Figma's variables import takes, into `refract/figma/`: a folder for each collection and a complete file for each mode, with lengths in px, times in s and one font name. What Figma has no variable for is named in a note. Also: a mode named `island` with a value of an island's name no longer stops the DTCG export (its file is `island_mode.<value>.tokens.json`).

`refract import` of what Figma's **Export modes** writes: a number Figma keeps in 32 bits (`0.05999999865889549`) is written short (`0.06`), and the mode's name it notes at the root of a file is no warning. Figma is tested in both directions.

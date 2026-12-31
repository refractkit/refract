// Step 206c: the second review's findings on `refract migrate` for 0.1's styled-components. Small files of its own beside the second app: names taken from `props` by a declaration, a renamed theme beside parameters named
// `theme`, a token glued to other CSS text, barrels in a circle, CommonJS, another library's hook, and one large file.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { migrate, node, places, project, read } from "./helpers/styled-app.ts";
import type { Run } from "./helpers/styled-app.ts";

const FILES: Record<string, string> = {
  "src/FromProps.tsx": `import React from "react";
import styled from "styled-components";
export class Panel extends React.Component<any> {
  render() {
    const { theme: { colors, layout } } = this.props;
    return <i style={{ color: colors.accentText, padding: layout.spacingSm }} />;
  }
}
export const Row = (props: any) => {
  const { theme: t, children } = props;
  return <b style={{ color: t.colors.accentText }}>{children}</b>;
};
export const Box = styled.div\`
  margin: \${(props) => { const { theme: { layout } } = props; return layout.spacingSm; }};
\`;
`,
  "src/Renamed.tsx": `import styled, { useTheme } from "styled-components";
import { theme as base } from "../generated/sc/theme";
export const tone = ({ theme }: any) => theme.colors.accentText;
export function gap(theme: any) { return theme.layout.spacingSm; }
export const Hook = () => {
  const theme = useTheme() as any;
  const same = useTheme();
  return <i style={{ color: same.colors.accentText, background: base.colors.ink }} />;
};
`,
  "src/Glued.tsx": `import styled from "styled-components";
import { theme } from "../generated/sc/theme";
export const A = styled.div\`
  background: \${theme.colors.accentText}80;
  margin: -\${theme.layout.spacingMd};
  content: "\${theme.colors.accentText}";
  background-image: url(\${theme.colors.accentText});
  @media (min-width: \${theme.layout.spacingMd}) { color: red; }
  padding: \${theme.layout.spacingMd} \${theme.layout.spacingSm};
  border: 1px solid \${theme.colors.accentText};
  width: calc(100% - \${theme.layout.spacingMd});
  height: \${theme.breakpoints.md};
\`;
`,
  "src/query.js": `import { media } from "../generated/sc/media";
export const wide = () => window.matchMedia(media.md.min.query.replace("@media ", ""));
`,
  "src/circle/a.ts": 'export * from "./b";\nexport { theme } from "../../generated/sc/theme";\n',
  "src/circle/b.ts": 'export * from "./a";\nexport const own = 1;\n',
  "src/circle/use.tsx": 'import { theme } from "./b";\nexport const c = theme.colors.accentText;\n',
  "src/ring/a.ts": 'export * from "./b";\nexport { theme } from "../../generated/sc/theme";\n',
  "src/ring/b.ts": 'export * from "./a";\nexport const own = 1;\n',
  "src/ring/0use.tsx": 'import { theme } from "./b";\nexport const c = theme.colors.accentText;\n',
  "src/common/theme.cjs": 'const { theme, media } = require("../../generated/sc-js/theme");\nmodule.exports = { theme, dark: theme };\n',
  "src/common/use.cjs": 'const { theme, dark } = require("./theme.cjs");\nexports.a = theme.colors.accentText;\nexports.b = dark.colors.accentText;\n',
  "src/Second.jsx": 'import { theme } from "../generated/sc-js/theme";\nimport "../generated/sc-js/global";\nexport const load = () => import("../generated/sc-js/theme");\nexport const c = theme.colors.accentText;\n',
  "src/Emotion.tsx": 'import styled from "styled-components";\nimport { useTheme } from "@emotion/react";\nexport const E = () => { const t = useTheme() as any; return <i style={{ color: useTheme().colors.accentText }} />; };\n',
};

describe("206c. the second review", () => {
  let run: Run;
  beforeAll(() => {
    run = migrate(
      project({
        fixture: "app-styled-206b",
        edit: (dir) => {
          for (const [file, text] of Object.entries(FILES)) {
            mkdirSync(dirname(join(dir, file)), { recursive: true });
            writeFileSync(join(dir, file), text);
          }
        },
      }),
    );
  });
  const at = (file: string): string[] => places(run.items).filter((p) => p.file === file).map((p) => `${p.line} ${p.said}`);
  const line = (file: string, n: number): string => at(file).filter((l) => l.startsWith(`${n} `)).join("\n");

  it("S1: names taken from props by a declaration are followed to the end of its block", () => {
    expect(line("src/FromProps.tsx", 6)).toContain("write `colors.accent.text` in place of `colors.accentText`");
    expect(line("src/FromProps.tsx", 6)).toContain("write `layout.spacing.sm` in place of `layout.spacingSm`");
    expect(line("src/FromProps.tsx", 11)).toContain("write `t.colors.accent.text` in place of `t.colors.accentText`");
    expect(line("src/FromProps.tsx", 14)).toMatch(/spacing\.sm` in place of `layout\.spacingSm`/);
  });

  it("S2: a renamed import of 0.1's theme leaves the parameters named theme followed", () => {
    expect(line("src/Renamed.tsx", 3)).toContain("write `theme.colors.accent.text`");
    expect(line("src/Renamed.tsx", 4)).toContain("write `theme.layout.spacing.sm`");
    expect(line("src/Renamed.tsx", 8)).toContain("write `same.colors.accent.text`");
  });

  it("S3: a token glued to other CSS text, in a string, a url() or a query is the value, not a var()", () => {
    for (const n of [4, 5, 6, 7, 8]) {
      expect(line("src/Glued.tsx", n)).toMatch(/write `theme\./);
      expect(line("src/Glued.tsx", n)).not.toContain("vars.");
    }
    for (const n of [9, 10, 11]) {
      expect(line("src/Glued.tsx", n)).toContain("write `vars.");
      expect(line("src/Glued.tsx", n)).not.toMatch(/write `theme\./);
    }
    expect(line("src/Glued.tsx", 12)).toContain("0.2 has no breakpoint tokens: use media.up(name)");
  });

  it("D1: a method after .query is called on the whole of the string", () => {
    expect(line("src/query.js", 2)).toContain('write `("@media " + media.up("md").query)` in place of `media.md.min.query`');
  });

  it("D2: the general rows of a file name its own instance too", () => {
    expect(at("src/Second.jsx").join("\n")).toContain("@refract-theme/sc-js/styled");
    expect(at("src/Second.jsx").join("\n")).not.toContain("@refract-theme/sc/styled");
  });

  it("D3: barrels in a circle give the same lines whatever the file is called", () => {
    expect(at("src/circle/use.tsx")).toHaveLength(2);
    expect(at("src/circle/use.tsx")).toEqual(at("src/ring/0use.tsx"));
  });

  it("D4: a CommonJS barrel is followed, and the line says what the module is", () => {
    expect(line("src/common/use.cjs", 2)).toContain("write `theme.colors.accent.text`");
    expect(line("src/common/use.cjs", 3)).toContain("write `dark.colors.accent.text`");
    expect(line("src/common/use.cjs", 1)).toContain("0.2's module is an ES module");
  });

  it("another library's useTheme is not styled-components'", () => {
    expect(at("src/Emotion.tsx")).toEqual([]);
  });

  it("D5: one file of 1,600 lines is read in seconds", () => {
    const dir = project({
      fixture: "app-styled-206b",
      edit: (d) =>
        writeFileSync(
          join(d, "src/Large.tsx"),
          `import styled from "styled-components";\nimport { theme } from "../generated/sc/theme";\n${Array.from({ length: 800 }, (_, i) => `export const C${i} = styled.div\`\n  color: \${theme.colors.accentText}; padding: \${(p) => p.theme.layout.spacingSm};\n\`;\n`).join("")}`,
        ),
    });
    const start = Date.now();
    const r = node(dir, "refract-migrate/dist/bin.cjs", "migrate", "theme.config.ts", "--scan", "src/Large.tsx");
    expect(r.status, r.stderr).toBe(0);
    expect(read(dir, "migrate-report.md").split("spacing.sm` in place of").length).toBeGreaterThan(800);
    // 41 s before; a generous limit, for a busy machine
    expect(Date.now() - start).toBeLessThan(20_000);
  }, 60_000);
});

import { layerNames } from "@theme-registry/refract/adapter";
export { layerNames };

/** `@layer a, b, c;` wrapped at 120 columns with the continuation indented under the first name, as the golden is written. */
export function layerStatement(depth = 1, min = false): string {
  if (min) return `@layer ${layerNames(depth).join(",")};`;
  const lines: string[] = [];
  let line = "@layer";
  for (const [i, n] of layerNames(depth).entries()) {
    const word = ` ${n}${i === layerNames(depth).length - 1 ? ";" : ","}`;
    if (line.length + word.length > 120) {
      lines.push(line);
      line = "      ";
    }
    line += word;
  }
  lines.push(line);
  return lines.join("\n");
}

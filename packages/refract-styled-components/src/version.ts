// The check at the top of `styled/components`: which styled-components the module really got.

/**
 * The first version on which `GlobalStyle` can unmount and mount again: before 6.3 it came back after the components, whose ties it then won, and 6.3.0 to 6.3.8 dropped it. (Before 6.1.5 a bare `&` inside `@media`
 * was not the component's class either.) `peers` and the package's own peer range say the same.
 */
const NEEDS = "6.4.0";
const [MAJOR, MINOR, PATCH] = NEEDS.split(".").map(Number) as [number, number, number];

/** For the TypeScript sources: the one thing of `process` they read, with no need of Node's types; a constant of the module, so it meets no global one. */
export const PROCESS = "declare const process: { env: { NODE_ENV?: string } };\n";

// styled-components 6.x has no `exports` map, so plain Node ESM hands over its CommonJS `module.exports` as the default: a namespace import with the default interop works there and in a bundler.
// The version is checked in the printed module, where the copy it really imports is known: the build may not reach the app's `node_modules`.
export const versionCheck = (ts: boolean, note: (text: string) => string): string => `${ts ? `${note("// the two module systems type the namespace differently, so it is read through the shape both have at run time\n")}const ns = sc as unknown as { version?: string; default: { version?: string; default?: unknown } };
` : "const ns = sc;\n"}const version = ns.version ?? ns.default.version;
const [major = 0, minor = 0, patch = 0] = (version ?? "0").split(".").map((n) => parseInt(n, 10));
if (major < ${MAJOR} || (major === ${MAJOR} && (minor < ${MINOR} || (minor === ${MINOR} && patch < ${PATCH}))))
  throw new Error(\`refract: this module needs styled-components ${NEEDS} or later, and \${version ?? "one that doesn't say its version"} is installed: npm install styled-components@${MAJOR}\`);
`;

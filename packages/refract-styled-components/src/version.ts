// The check at the top of `styled/components`: which styled-components the module really got.

/** The first version that keeps a bare `&` inside `@media` and `@container` as the component's own class; `peers` and the package's own peer range say the same. */
const NEEDS = "6.1.5";
const [MAJOR, MINOR, PATCH] = NEEDS.split(".").map(Number) as [number, number, number];

// styled-components 6.x has no `exports` map, so plain Node ESM hands over its CommonJS `module.exports` as the default: a namespace import with the default interop works there and in a bundler.
// The version is checked in the printed module, where the copy it really imports is known: the build may not reach the app's `node_modules`.
export const versionCheck = (ts: boolean, note: (text: string) => string): string => `${ts ? `${note("// the two module systems type the namespace differently, so it is read through the shape both have at run time\n")}const ns = sc as unknown as { version?: string; default: { version?: string; default?: unknown } };
` : "const ns = sc;\n"}const version = ns.version ?? ns.default.version;
const [major = 0, minor = 0, patch = 0] = (version ?? "0").split(".").map((n) => parseInt(n, 10));
if (major < ${MAJOR} || (major === ${MAJOR} && (minor < ${MINOR} || (minor === ${MINOR} && patch < ${PATCH}))))
  throw new Error(\`refract: this module needs styled-components ${NEEDS} or later, and \${version ?? "one that doesn't say its version"} is installed: npm install styled-components@${MAJOR}\`);
`;

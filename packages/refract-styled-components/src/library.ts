// A part whose `element` names a library's component (`{ import: "@radix-ui/react-dialog", export: "Content" }`, ADR 0012 decision 3): how the printed module imports it, and the package it needs.
type Dict = Readonly<Record<string, unknown>>;
const dict = (v: unknown): Dict => (v !== null && typeof v === "object" ? (v as Dict) : {});

export interface Library {
  /** The module to import from (`@radix-ui/react-dialog`, or a subpath of a package). */
  from: string;
  /** The package's own name, for `peers`. */
  package: string;
  /** The name the module exports, and the members after it (`Dialog.Content`). */
  export: string;
  members: string;
  /** What the type's message calls it: `component`, else the export, and the module. */
  shown: string;
}

const PACKAGE = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-][a-z0-9-._~]*(?=\/|$)/;
const EXPORT = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/;

/** The library component an `element` names; a string says why it can't be imported; undefined for a tag name or none. */
export function libraryOf(element: unknown): Library | string | undefined {
  if (element === undefined || typeof element === "string") return undefined;
  const { import: from, export: name, component } = dict(element) as Record<string, string>;
  const own = PACKAGE.exec(from!)?.[0];
  // the printed module lies in its own package, where an app's path or alias means nothing
  if (own === undefined || /\/\.{0,2}(?:\/|$)/.test(from!)) return `${JSON.stringify(from)} is not a package, and the printed module can import nothing else`;
  if (!EXPORT.test(name!)) return `${JSON.stringify(name)} is not a name a module can export`;
  const [first, ...members] = name!.split(".");
  return { from: from!, package: own, export: first!, members: members.map((m) => `.${m}`).join(""), shown: `${component ?? (name === "default" ? "the default export" : name!)} of ${from!}` };
}

/** Every library package the theme's parts name, with the range its preset gives, else any version: the build reads none of the app's, so one theme prints the same on every machine. */
export function libraryPeers(raw: unknown): Record<string, string> {
  const ranges = Object.assign({}, ...Object.values(dict(dict(raw)["presets"])).map((p) => dict(dict(p)["library"]))) as Record<string, string>;
  const out: Record<string, string> = {};
  for (const [name, c] of Object.entries(dict(dict(raw)["components"]))) {
    if (name === "mixins") continue;
    const parts = dict(c)["parts"];
    for (const p of parts === undefined ? [c] : Object.values(dict(parts))) {
      // an instance part is a class on another component: nothing imports its element
      const lib = dict(p)["instance"] === undefined ? libraryOf(dict(p)["element"]) : undefined;
      if (typeof lib === "object") out[lib.package] = ranges[lib.package] ?? "*";
    }
  }
  return out;
}

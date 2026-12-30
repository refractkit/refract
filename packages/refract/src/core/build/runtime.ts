// `_runtime.js`, the runtime the helper modules share (ADR 0005 decisions 4 and 5): printed once per build into the class side writer's folder (Q261). A template string, so the build needs no file read; without utilities it is the golden `_runtime.js`
// byte for byte (a test asserts it), `createHelpers(manifestData)` included; a theme that lists `utilities` gets the parts that read a helper's overrides too (`utilities`, M2.5.T3.S1). It imports nothing and computes no style. Each dev warning sits behind its own `process.env.NODE_ENV` check inside a `try`, so a bundler that defines
// it as "production" drops the warning and its text (the helper JS budget, M1.T6.S25, Q1007); with no `process` (a script tag) the helpers stay quiet (Q1035).
import type { OverrideFamily } from "./overrides.js";

type Setters = Readonly<Record<string, readonly string[]>>;
/** The warning for a property no listed family sets. `families`: what each utility family sets. */
const unlisted = (families: Setters): string => `          const families = ${JSON.stringify(Object.fromEntries(Object.entries(families).map(([f, ps]) => [f, ps.join(" ")])))};
          const found = Object.keys(families).filter((name) => families[name].split(" ").includes(property));
          warn(\`\${who[0]}.\${who[1]}: no class sets "\${property}"; \${found.length ? \`list "\${found.join('" or "')}" in the theme's utilities, with this property\` : "no utility family has it"}\`);`;
/** What `family` takes for the property, and the warning for what it doesn't. */
const CHECK = `          const sets = family.values.filter((set) => set.properties.includes(property));
          const held = sets.filter((set) => typeof value !== "object" && set.values.includes(String(value)));
          const [got, known] = held.length ? [when, ["base", ...held.flatMap((set) => set.conditions)]] : [value, sets.flatMap((set) => set.values)];
          const near = String(got).replace(/[A-Z]/g, (c) => \`-\${c.toLowerCase()}\`).replaceAll(".", "-");`;
const UNKNOWN = `          if (!known.includes(String(got)) || typeof got === "object") warn(\`\${who[0]}.\${who[1]}: \${property} takes no \${JSON.stringify(got)}; write \${known.includes(near) ? \`"\${near}"\` : \`one of \${known.join(", ")}\`}\`);`;
/** One entry of `overrides` as its conditions and values. */
const VALUES = 'const [when, value] of Object.entries(typeof given === "object" && !Array.isArray(given) ? given : { base: given })';
/** A class after the theme's prefix, joined from its family's table. */
const NAME = `(when === "base" ? "" : \`\${own(exceptions, \`\${when}:\`) ?? when}:\`) + (own(exceptions, \`\${property} \${value}\`) ?? sign + [properties[property], own(exceptions, name) ?? name.replaceAll(".", "-")].filter(Boolean).join("-"))`;
const OWN = "const own = (map, key) => (Object.hasOwn(map, key) ? map[key] : undefined);";
/** After `UNKNOWN`: the warning for a value the property takes and this build has nothing for. `printed`: the classes that have a rule. */
const missing = (what: string, printed?: readonly string[]): string => `
          else {
            const [, sign, name] = /(-?)(.*)/.exec(value);
            const bare = ${NAME};
            ${printed ? `if (!${JSON.stringify(printed)}.includes(bare)) ` : ""}warn(\`\${who[0]}.\${who[1]}: this build has no ${what} for \${property}: \${JSON.stringify(value)}, since no file it read shows it; if that stays, add "\${bare}" to utilities.keep, or the file to content\`);
          }`;
/** The warning for an override this build has no code for: a declaration called from an expression, and first in the file, because a minifier then leaves the production code byte for byte that of a theme without utilities (a test compares the two). `left`: the listed families the scan found no override of; only a development build reads their tables here. */
const leftSource = (families: Setters, left: readonly OverrideFamily[]): string =>
  left.length === 0
    ? ""
    : `
function noCode(who, property, given) {
  const id = property + JSON.stringify(given);
  if (noCode[id] === (noCode[id] = 1)) return;
  ${OWN}
  const family = ${JSON.stringify(left)}.find((u) => Object.hasOwn(u.properties, property));
  if (!family) {
${unlisted(families)}
    return;
  }
  const { properties, exceptions } = family;
  for (${VALUES}) {
    if (value == null) continue;
${CHECK}
${UNKNOWN}${missing("code")}
  }
}`;
/** The part of the runtime that reads overrides. `families`: what each utility family sets, for the warning that names an unlisted one; `some`: this build leaves a listed one out; `printed`: the classes with a rule, where the scan chose them. */
const overridesSource = (families: Setters, some: boolean, printed?: readonly string[]): string => `
${OWN}
/** The utility classes of a part's overrides (\`who\`: the component, the part and the props, for a warning), in the order written: a value, or \`{ base, hover, md, ... }\`. */
const overrideClasses = (who, utilities, overrides) => {
  const out = [];
  for (const [property, given] of Object.entries(overrides ?? {})) {
    if (property === "instance" || given == null) continue;
    const family = utilities.find((u) => Object.hasOwn(u.properties, property));
    if (!family) {
      try {
        if (process.env.NODE_ENV !== "production") {
${some ? "          noCode(who, property, given);" : unlisted(families)}
        }
      } catch {}
      continue;
    }
    const { prefix, properties, exceptions } = family;
    for (${VALUES}) {
      if (value == null) continue;
      try {
        if (process.env.NODE_ENV !== "production") {
${CHECK}
          if (when === "base" && typeof value !== "object") warnLost(who, utilities, overrides, property);
${UNKNOWN}${printed ? missing("class", printed) : ""}
        }
      } catch {}
      if (!/^(string|number)$/.test(typeof value) || !/^\\S+$/.test(value) || /\\s/.test(when)) continue; // no class name
      const [, sign, name] = /(-?)(.*)/.exec(value);
      out.push(prefix + ${NAME});
    }
  }
  return out;
};
/** Development only: component -> what its parts vary, from its module. */
export const varied = /*#__PURE__*/ new Map();
const said = /*#__PURE__*/ new Set();
/** Says what an override with no condition loses, once per part, property and loss; what the call states itself (a condition, an axis as a prop) is meant. */
const warnLost = ([component, part, props], utilities, overrides, property) => {
  const given = (name) => (typeof overrides[name] === "object" ? overrides[name] : { base: overrides[name] });
  const classes = (name, when) => utilities.flatMap((u) => u.values.filter((set) => set.properties.includes(name) && ["base", ...set.conditions].includes(when)));
  const has = (name, when) => classes(name, when).some((set) => set.values.includes(String(given(name)?.[when])));
  if (!has(property, "base")) return;
  const at = {};
  const axes = {};
  for (const [name, own] of Object.entries(varied.get(component) ?? {}))
    for (const { to = {}, loses } of camel(name) === part ? Object.values(own) : [])
      for (const { condition, axis, variable } of to[property] ? loses : []) {
        const kept = Object.keys(overrides).flatMap((other) => (to[other] && has(other, condition) ? to[other] : []));
        if (axis) props?.[axis] ?? (axes[axis] = 1);
        else if (!to[property].every((side) => kept.includes(side))) at[condition] = condition + (variable ? \` (it comes through \${variable})\` : "");
      }
  const names = Object.keys(at);
  const every = Object.keys(axes).join(" and ");
  const id = [component, part, property, names, every].join();
  if (id.endsWith(",,") || said.has(id)) return;
  said.add(id);
  const can = names.filter((when) => classes(property, when).length);
  const cannot = names.filter((when) => !can.includes(when)).join(", ");
  const text = [];
  if (names.length) text.push(\`also replaces the part's own at \${Object.values(at).join(", ")}\`);
  if (can.length) text.push(\`to keep it, write \${property}: { \${[...Object.entries(given(property)).map(([when, value]) => \`"\${when}": \${JSON.stringify(value)}\`), ...can.map((when) => \`"\${when}": ...\`)].join(", ")} }\`);
  if (cannot) text.push(\`\${can.length ? \`for \${cannot}, \` : ""}change it in the theme instead\`);
  if (every) text.push(\`\${names.length ? "it " : ""}now shows for every \${every}\`, \`to use it again, add a value to \${every} in the theme\`);
  warn(\`\${component}.\${part}: \${property} \${JSON.stringify(given(property).base)} \${text.join("; ")}\`);
};
`;
/**
 * `_runtime.js`. `families` (what each utility family sets): given when the theme lists utilities. `left`: the listed families whose code this build leaves out, with `none` all of them: a part helper then reads no
 * override, and in development says so. `printed`: the utility classes that have a rule, where the scan chose them.
 */
export const runtimeSource = (families?: Setters, left: readonly OverrideFamily[] = [], none = false, printed?: readonly string[]): string => {
  const on = (text: string): string => (families && !none ? text : "");
  return `// The runtime the helper modules share. It computes no style and imports no package. Each dev warning sits behind its own process.env.NODE_ENV check, so a bundler that defines it as "production" drops the warning and its text; with no process (a script tag) the helpers stay quiet unless the page sets globalThis.process = { env: { NODE_ENV: "development" } } first.${families ? leftSource(families, left) : ""}
const ATTRIBUTES = Symbol.for("refract.attributes");
const AXES = Symbol.for("refract.axes");${on(`
const OVERRIDES = Symbol.for("refract.overrides");`)}
const warn = (message) => console.warn(\`[refract] \${message}\`);
const known = (map) => Object.keys(map).join(", ");

export const lookup = (map, name) => {
  if (Object.hasOwn(map, name)) return map[name];
  try { if (process.env.NODE_ENV !== "production") warn(\`unknown name "\${name}" (known: \${known(map)})\`); } catch {}
};

/** The one markup helper: \`scope({ brand?, <mode>? })\` writes a brand and registry modes as attributes; \`scope("blue")\` is \`scope({ brand: "blue" })\`. A mode value is always written. */
export const makeScope = (scopes, registry) => (input) => {
  const out = {};
  for (const [name, value] of Object.entries(typeof input === "string" ? { brand: input } : input ?? {})) {
    if (value === undefined) continue;
    if (name === "brand") {
      const entry = Object.hasOwn(scopes, value) ? scopes[value] : undefined;
      if (entry) Object.assign(out, entry.attributes, entry.class ? { className: entry.class } : {});
      else try { if (process.env.NODE_ENV !== "production") warn(\`scope: unknown brand "\${value}" (known: \${known(scopes)})\`); } catch {}
      continue;
    }
    const mode = Object.hasOwn(registry, name) ? registry[name] : undefined;
    const given = typeof value === "number" ? String(value) : value;
    if (mode?.values.includes(given)) out[mode.attribute] = given === true ? "" : String(given); // on/off: true writes "", false "false"
    else try { if (process.env.NODE_ENV !== "production") warn(mode ? \`scope: "\${value}" is not a value of mode "\${name}" (\${mode.values.join(", ")})\` : \`scope: unknown mode "\${name}" (known: brand, \${known(registry)})\`); } catch {}
  }
  return out;
};

/** \`portalHost({ scope?, modes? })\`: the attributes for a portal's host element. */
export const makePortalHost = (scope) => ({ scope: name, modes } = {}) => ({ ...(name ? scope(name) : {}), ...scope(modes) });

/** \`portalProps(trigger)\`: the nearest scope and mode values of a portal's trigger. */
export const makePortalProps = (scopes, registry) => (trigger) => {
  const out = {};
  for (const attribute of [...Object.values(registry).map((mode) => mode.attribute), ...Object.values(scopes).flatMap((s) => Object.keys(s.attributes))]) {
    const host = trigger?.closest?.(\`[\${attribute}]\`);
    if (host) out[attribute] = host.getAttribute(attribute);
  }
  return out;
};

const onOff = (axis) => axis.values.every((v) => typeof v === "boolean");
/** \`selector(part, props?)\`: a part's CSS selector for scripts, the class and the attributes of the props' \`base\` values. */
export const selector = (helper, props) => {
  const part = helper?.root ?? helper; // a component is its root part
  const axes = part?.[AXES];
  if (!axes) {
    try { if (process.env.NODE_ENV !== "production") warn(\`selector: not a part helper (a component without a root part takes one of its parts: selector(component.<part>, props))\`); } catch {}
    return "";
  }
  let result = [""];
  for (const [name, given] of Object.entries(props ?? {})) {
    const axis = axes[name];
    const value = given !== null && typeof given === "object" ? given.base : given;
    if (!axis || value == null) continue;
    const at = axis.attribute;
    const forms = onOff(axis) ? [value ? \`[\${at}]:not([\${at}="false"])\` : \`:not([\${at}])\`] : value === axis.default ? [\`:not([\${at}])\`, \`[\${at}="\${value}"]\`] : [\`[\${at}="\${value}"]\`];
    result = result.flatMap((prefix) => forms.map((form) => prefix + form));
  }
  return result.map((tail) => \`.\${part.className}\${tail}\`).join(", ");
};
${families && !none ? overridesSource(families, left.length > 0, printed) : ""}
/** One part's helper: \`(props?, overrides?) => { className, ...attributes }\`. A \`className\` prop is added after the part's class; a responsive axis takes a value or \`{ base, md, ... }\`. */
export const makePart = ({ component, part, anchor, className, axes, modes, attributes${on(", utilities = []")} }) => {
  const helper = (props, overrides) => {
    const out = { className };
    for (const [name, value] of Object.entries(props ?? {})) {
      if (value == null) continue;
      if (name === "className") { if (value) out.className += \` \${value}\`; continue; } // added, never replacing the part's class
      const axis = axes[name];
      if (!axis) {
        try { if (process.env.NODE_ENV !== "production") warn(modes[name] ? \`\${component}.\${part}: "\${name}" is a mode; set it through scope({ \${name}: ... })\` : \`\${component}.\${part}: unknown prop "\${name}"\`); } catch {}
        continue;
      }
      for (const [at, v] of Object.entries(typeof value === "object" ? value : { base: value })) {
        const attribute = at === "base" ? axis.attribute : axis.responsive?.[at];
        if (v == null) continue;
        if (!attribute) try { if (process.env.NODE_ENV !== "production") warn(\`\${component}.\${part}: "\${at}" is not a breakpoint of "\${name}"\`); } catch {}
        else if (typeof v === "boolean" && onOff(axis)) { if (at !== "base") out[attribute] = String(v); else if (v) out[attribute] = ""; }
        else if (!axis.values.includes(String(v))) try { if (process.env.NODE_ENV !== "production") warn(\`\${component}.\${part}: "\${v}" is not a value of axis "\${name}" (\${axis.values.join(", ")})\`); } catch {}
        else if (at !== "base" || String(v) !== axis.default) out[attribute] = String(v);
      }
    }
    const instance = overrides?.instance;
    if (instance) out.className += \` \${typeof instance === "string" ? instance : instance.className}\`;${on(`
    const classes = overrideClasses([component, part, props], utilities, overrides);
    for (const name of classes) out.className += \` \${name}\`;
    Object.defineProperty(out, OVERRIDES, { value: [anchor, classes] });`)}${families && none ? `
    try { process.env.NODE_ENV !== "production" && Object.entries(overrides ?? {}).forEach(([property, given]) => property === "instance" || given == null || noCode([component, part], property, given)); } catch {}` : ""}
    Object.defineProperty(out, ATTRIBUTES, { value: attributes });
    return out;
  };
  return Object.assign(helper, { anchor, className, attributes, [AXES]: axes });
};

const camel = (name) => name.replace(/-+([a-zA-Z])/g, (_, c) => c.toUpperCase()).replace(/-+(?=[0-9])/g, "_").replace(/^[0-9]/, "_$&");

/** A component's default export from its data: a helper per part (camelCase keys), callable as its root part, with \`$axes\`, \`$modes\` (each registry mode it reacts to, by its values) and \`$part\` (the theme's part name). The modules and \`createHelpers\` build it alike; \`varies\` is the modules' (the override warning's input). */
export const component = (name, { axes = {}, modes = {}, parts, varies${on(", utilities")} }) => {
  const made = {};
  const named = {};
  for (const [part, def] of Object.entries(parts)) {
    const own = {};
    for (const [key, axis] of Object.entries(axes)) if (axis.parts.includes(part)) own[key] = axis;
    const id = def.id ?? part;
    const helper = (named[part] = made[id] = makePart({ component: name, part: id, anchor: def.anchor ?? def.className, className: def.className, axes: own, modes, attributes: def.attributes${on(", utilities")} }));
    if (varies) helper.varies = Object.hasOwn(varies, part) ? varies[part] : {};
  }
  const data = { ...made, $axes: axes, $modes: modes, $part: (part) => lookup(named, part) };
  return made.root ? Object.defineProperties((...args) => made.root(...args), Object.getOwnPropertyDescriptors(data)) : data;
};

/** \`{ class, ...attributes }\` for Vue, Svelte, Lit, Angular and attribute builders. */
export const toAttrs = ({ className, ...attributes }) => (className === undefined ? attributes : { class: className, ...attributes });

const escape = (text) => String(text).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
/** An escaped attribute string for templates and SSR. */
export const toHtml = (result) => Object.entries(toAttrs(result)).map(([name, value]) => (value === "" ? name : \`\${name}="\${escape(value)}"\`)).join(" ");

${on(`const applied = /*#__PURE__*/ new WeakMap();
`)}/** Add the classes, set the attributes, remove the part's attributes that are off${on(" and the override classes an earlier call of the same part added")}; other classes stay. */
export const apply = (element, result) => {
  const { class: classes, ...attributes } = toAttrs(result);${on(`
  if (result[OVERRIDES]) {
    const [part, names] = result[OVERRIDES];
    const parts = applied.get(element) ?? new Map(); // part -> the override classes that apply added
    applied.set(element, parts);
    const before = parts.get(part) ?? [];
    parts.delete(part);
    const others = [...parts.values()].flat();
    for (const name of before) if (!others.includes(name)) element.classList.remove(name);
    parts.set(part, names.filter((name) => others.includes(name) || !element.classList.contains(name)));
  }`)}
  for (const name of (classes ?? "").split(/\\s+/).filter(Boolean)) element.classList.add(name);
  for (const name of result[ATTRIBUTES] ?? []) if (!(name in attributes)) element.removeAttribute(name);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
};

const STUB = () => ({});
/** A map that warns on an unknown key (in dev) and answers with \`fallback\` instead of throwing. */
const open = (target, label, fallback) => new Proxy(target, {
  get: (t, key) => {
    if (typeof key !== "string" || key in t || key === "then") return t[key];
    try { if (process.env.NODE_ENV !== "production") warn(\`unknown \${label} "\${key}" (known: \${Object.keys(t).filter((k) => k[0] !== "$").join(", ")})\`); } catch {}
    return fallback(key);
  },
});

/** The same helpers from data, camelCase as the modules have them. */
export const createHelpers = (manifest) => {
  if (manifest === null || typeof manifest !== "object" || manifest.manifest !== 1) {
    let got = ""; // thrown in every build (a script tag too); what was given only in development
    try { if (process.env.NODE_ENV !== "production") got = \`, got \${manifest === null ? "null" : typeof manifest === "object" ? \`manifest: \${manifest.manifest}\` : typeof manifest}\`; } catch {}
    throw new TypeError(\`createHelpers needs the data of manifest.json (manifest: 1)\${got}\`);
  }
${families ? "" : `  try { if (process.env.NODE_ENV !== "production") { if (Object.values(manifest.utilities ?? {}).some((u) => u.properties)) warn("createHelpers: this theme's helpers take no overrides, and the manifest lists utilities; import createHelpers from a theme that lists utilities"); } } catch {}
`}  const registry = {};
  for (const [name, mode] of Object.entries(manifest.modes ?? {})) registry[camel(name)] = { attribute: mode.attribute, values: mode.values, default: mode.default };
  const scopes = {};
  for (const [name, entry] of Object.entries(manifest.scopes ?? {})) scopes[name] = { route: entry.route, attributes: entry.attributes, ...(entry.class ? { class: entry.class } : {}) };
${on(`  const prefix = manifest.theme?.prefix ? \`\${manifest.theme.prefix}-\` : "";
  const utilities = Object.values(manifest.utilities ?? {}).filter((family) => family.properties).map((family) => ({ ...family, prefix }));
`)}  const components = {};
  for (const [name, entry] of Object.entries(manifest.components ?? {})) {
    const modes = {};
    for (const mode of Object.keys(entry.modes ?? {})) if (registry[camel(mode)]) modes[camel(mode)] = registry[camel(mode)].values;
    const axes = {};
    for (const [key, axis] of Object.entries(entry.axes ?? {})) axes[camel(key)] = axis;
    const parts = {};
    for (const [part, def] of Object.entries(entry.parts ?? {})) parts[part] = { ...def, id: camel(part) };
    components[camel(name)] = open(component(camel(name), { axes, modes, parts${on(", utilities")} }), \`part of \${name}\`, () => STUB);
  }
  const scope = makeScope(scopes, registry);
  return {
    components: open(components, "component", (name) => open({}, \`part of \${name}\`, () => STUB)),
    scope,
    portalHost: makePortalHost(scope),
    portalProps: makePortalProps(scopes, registry),
    lookup,
    selector,
    toAttrs,
    toHtml,
    apply,
  };
};
`;
};

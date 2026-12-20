// `_runtime.js`, the runtime the helper modules share (ADR 0005 decisions 4 and 5): printed once per build into the class side writer's folder (Q261). A template string, so the build needs no file read; it is the golden `_runtime.js`
// byte for byte (a test asserts it), `createHelpers(manifestData)` included. It imports nothing and computes no style. Dev is `process.env.NODE_ENV !== "production"` in a try, so a bundler folds it and a script tag stays dev.
export const RUNTIME_SOURCE = `// The runtime the helper modules share (ADR 0005 decision 4). It computes no style and imports no package. Dev warns; a bundler that defines process.env.NODE_ENV as "production" silences it; with no process (a script tag) it stays dev.
const ATTRIBUTES = Symbol.for("refract.attributes");
let DEV = true;
try { DEV = process.env.NODE_ENV !== "production"; } catch {}
const warn = (message) => { if (DEV) console.warn(\`[refract] \${message}\`); };

export const lookup = (map, name) => {
  if (!Object.prototype.hasOwnProperty.call(map, name)) { warn(\`unknown name "\${name}" (known: \${Object.keys(map).join(", ")})\`); return undefined; }
  return map[name];
};

/** The one markup helper (Q345): \`scope({ brand?, <mode>? })\` writes a brand and registry modes as attributes; \`scope("blue")\` is \`scope({ brand: "blue" })\`. A mode value is always written. */
export const scopeAttributes = (scopes, registry, input, owner = "scope") => {
  const out = {};
  const props = typeof input === "string" ? { brand: input } : input ?? {};
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined) continue;
    if (name === "brand") {
      const entry = Object.prototype.hasOwnProperty.call(scopes, value) ? scopes[value] : undefined;
      if (entry) Object.assign(out, entry.attributes, entry.class ? { className: entry.class } : {});
      else warn(\`\${owner}: unknown brand "\${value}" (known: \${Object.keys(scopes).join(", ")})\`);
      continue;
    }
    const mode = registry[name];
    if (!mode) { warn(\`\${owner}: unknown mode "\${name}" (known: brand, \${Object.keys(registry).join(", ")})\`); continue; }
    const given = typeof value === "number" ? String(value) : value;
    if (!mode.values.includes(given)) { warn(\`\${owner}: "\${value}" is not a value of mode "\${name}" (\${mode.values.join(", ")})\`); continue; }
    out[mode.attribute] = given === true ? "" : String(given); // on/off: true writes "", false "false"
  }
  return out;
};

/** The nearest scope and mode values of a portal's trigger. */
export const portalAttributes = (names, trigger) => {
  const out = {};
  for (const attribute of names) {
    const host = trigger?.closest?.(\`[\${attribute}]\`);
    if (host) out[attribute] = host.getAttribute(attribute);
  }
  return out;
};

/** \`scope\`, \`portalHost\`, \`portalProps\`: \`index.js\` and \`createHelpers\` share them. */
export const scopeHelpers = (scopes, registry) => {
  const scope = (input) => scopeAttributes(scopes, registry, input);
  return {
    scope,
    portalHost: ({ scope: name, modes: given } = {}) => ({ ...(name ? scope(name) : {}), ...scope(given) }),
    portalProps: (trigger) => portalAttributes([...Object.values(registry).map((mode) => mode.attribute), ...Object.values(scopes).flatMap((s) => Object.keys(s.attributes))], trigger),
  };
};

const isOnOff = (axis) => axis.values.every((v) => typeof v === "boolean");
const alternatives = (def, props) => {
  let result = [""];
  for (const [name, value0] of Object.entries(props ?? {})) {
    const axis = def.axes[name];
    const value = value0 !== null && typeof value0 === "object" ? value0.base : value0;
    if (!axis || value == null) continue;
    const at = axis.attribute;
    const forms = isOnOff(axis) ? (value ? [\`[\${at}]:not([\${at}="false"])\`] : [\`:not([\${at}])\`]) : value === axis.default ? [\`:not([\${at}])\`, \`[\${at}="\${value}"]\`] : [\`[\${at}="\${value}"]\`];
    result = result.flatMap((prefix) => forms.map((form) => prefix + form));
  }
  return result.map((tail) => \`.\${def.className}\${tail}\`).join(", ");
};

/** One part's helper: \`(props?, overrides?) => { className, ...attributes }\`. A \`className\` prop is added after the part's class; a responsive axis takes a value or \`{ base, md, ... }\` (Q979). */
export const makePart = (def) => {
  const { component, part, className, axes, modes, attributes } = def;
  const helper = (props, overrides) => {
    const out = { className };
    for (const [name, value] of Object.entries(props ?? {})) {
      if (value == null) continue;
      if (name === "className") { if (value) out.className += \` \${value}\`; continue; } // added, never replacing the part's class
      const axis = axes[name];
      if (axis) {
        for (const [at, v] of Object.entries(value !== null && typeof value === "object" ? value : { base: value })) {
          const attribute = at === "base" ? axis.attribute : axis.responsive?.[at];
          if (v == null) continue;
          if (!attribute) warn(\`\${component}.\${part}: "\${at}" is not a breakpoint of "\${name}"\`);
          else if (typeof v === "boolean" && axis.values.every((x) => typeof x === "boolean")) { if (at !== "base") out[attribute] = String(v); else if (v) out[attribute] = ""; }
          else if (!axis.values.includes(String(v))) warn(\`\${component}.\${part}: "\${v}" is not a value of axis "\${name}" (\${axis.values.join(", ")})\`);
          else if (at !== "base" || String(v) !== axis.default) out[attribute] = String(v);
        }
      } else if (modes[name]) warn(\`\${component}.\${part}: "\${name}" is a mode; set it through scope({ \${name}: ... })\`);
      else warn(\`\${component}.\${part}: unknown prop "\${name}"\`);
    }
    const instance = overrides?.instance;
    if (instance) out.className += \` \${typeof instance === "string" ? instance : instance.className}\`;
    Object.defineProperty(out, ATTRIBUTES, { value: attributes });
    return out;
  };
  helper.anchor = def.anchor;
  helper.className = className;
  helper.attributes = attributes;
  helper.selector = (props) => alternatives(def, props);
  return helper;
};

/** A component's default export: callable as its root part (Q285). */
export const callable = (root, data) => (root === undefined ? data : Object.defineProperties((...args) => root(...args), Object.getOwnPropertyDescriptors(data)));

/** \`{ class, ...attributes }\` for Vue, Svelte, Lit, Angular and attribute builders. */
export const toAttrs = ({ className, ...attributes }) => (className === undefined ? attributes : { class: className, ...attributes });

const escape = (text) => String(text).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
/** An escaped attribute string for templates and SSR. */
export const toHtml = (result) => Object.entries(toAttrs(result)).map(([name, value]) => (value === "" ? name : \`\${name}="\${escape(value)}"\`)).join(" ");

/** Add the classes, set the attributes, remove the part's attributes that are off; other classes stay. */
export const apply = (element, result) => {
  const { class: classes, ...attributes } = toAttrs(result);
  for (const name of (classes ?? "").split(/\\s+/).filter(Boolean)) element.classList.add(name);
  for (const name of result[ATTRIBUTES] ?? []) if (!(name in attributes)) element.removeAttribute(name);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
};

const STUB = () => ({});
const camel = (name) => name.replace(/-+([a-zA-Z])/g, (_, c) => c.toUpperCase()).replace(/-+(?=[0-9])/g, "_").replace(/^[0-9]/, "_$&");
/** A map that warns on an unknown key (in dev) and answers with \`fallback\` instead of throwing. */
const open = (target, label, fallback) => new Proxy(target, { get: (t, key) => (typeof key !== "string" || key in t || key === "then" ? t[key] : (warn(\`unknown \${label} "\${key}" (known: \${Object.keys(t).filter((k) => k[0] !== "$").join(", ")})\`), fallback(key))) });

/** The same helpers from data (ADR 0005 decision 5), camelCase as the modules have them. */
export const createHelpers = (manifest) => {
  if (manifest === null || typeof manifest !== "object" || manifest.manifest !== 1) {
    if (DEV) throw new TypeError(\`createHelpers needs the data of manifest.json (manifest: 1), got \${manifest === null ? "null" : typeof manifest === "object" ? \`manifest: \${manifest.manifest}\` : typeof manifest}\`);
    manifest = {};
  }
  const registry = {};
  for (const [name, mode] of Object.entries(manifest.modes ?? {})) registry[camel(name)] = { attribute: mode.attribute, values: mode.values, default: mode.default };
  const scopes = {};
  for (const [name, entry] of Object.entries(manifest.scopes ?? {})) scopes[name] = { route: entry.route, attributes: entry.attributes, ...(entry.class ? { class: entry.class } : {}) };
  const components = {};
  for (const [component, entry] of Object.entries(manifest.components ?? {})) {
    const modes = {};
    for (const name of Object.keys(entry.modes ?? {})) if (registry[camel(name)]) modes[camel(name)] = registry[camel(name)];
    const axes = {};
    for (const [name, axis] of Object.entries(entry.axes ?? {})) axes[camel(name)] = axis;
    const parts = {};
    const named = {}; // by the theme's name, for \`$part\`
    for (const [part, def] of Object.entries(entry.parts ?? {})) {
      const mine = {};
      for (const [name, axis] of Object.entries(axes)) if (axis.parts.includes(part)) mine[name] = axis;
      parts[camel(part)] = named[part] = makePart({ component: camel(component), part: camel(part), anchor: def.anchor, className: def.className, axes: mine, modes, attributes: def.attributes });
    }
    components[camel(component)] = open(callable(parts["root"], { ...parts, $axes: axes, $modes: Object.fromEntries(Object.entries(modes).map(([k, m]) => [k, m.values])), $part: (name) => lookup(named, name) }), \`part of \${component}\`, () => STUB);
  }
  return {
    components: open(components, "component", (name) => open({}, \`part of \${name}\`, () => STUB)),
    ...scopeHelpers(scopes, registry),
    lookup,
    selector: (helper, props) => helper.selector(props),
    toAttrs,
    toHtml,
    apply,
  };
};
`;

// `_runtime.js`, the runtime the helper modules share (ADR 0005 decisions 4 and 5): printed once per build into the class side writer's folder (Q261). A template string, so the build needs no file read; it is the golden `_runtime.js`
// byte for byte (a test asserts it), `createHelpers(manifestData)` included. It imports nothing and computes no style. Dev is `process.env.NODE_ENV !== "production"` in a try, so a bundler folds it and a script tag stays dev.
export const RUNTIME_SOURCE = `// The runtime the helper modules share (ADR 0005 decision 4): lookup, selector, toAttrs, toHtml, apply, dev warnings.
// It computes no style and imports no package. Dev warns; a bundler that defines process.env.NODE_ENV as "production" folds the guard and the warnings go silent; with no process (a script tag) it stays dev.
const ATTRIBUTES = Symbol.for("refract.attributes");
let DEV = true;
try { DEV = process.env.NODE_ENV !== "production"; } catch {}
const warn = (message) => { if (DEV) console.warn(\`[refract] \${message}\`); };

export const lookup = (map, name) => {
  if (!Object.prototype.hasOwnProperty.call(map, name)) { warn(\`unknown name "\${name}" (known: \${Object.keys(map).join(", ")})\`); return undefined; }
  return map[name];
};

/** The one markup helper (ADR 0005 decision 4, Q345): \`scope({ brand?, <mode>? })\` writes a brand's markup form and
 *  registry modes as attributes; \`scope("blue")\` is \`scope({ brand: "blue" })\`. A mode value is always written, the default included. */
export const scopeAttributes = (scopes, registry, input, owner = "scope") => {
  const out = {};
  const props = typeof input === "string" ? { brand: input } : input ?? {};
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined) continue;
    if (name === "brand") {
      const entry = lookup(scopes, value);
      if (entry) Object.assign(out, entry.attributes, entry.class ? { className: entry.class } : {});
      continue;
    }
    const mode = registry[name];
    if (!mode) { warn(\`\${owner}: unknown mode "\${name}" (known: brand, \${Object.keys(registry).join(", ")})\`); continue; }
    if (!mode.values.includes(value)) { warn(\`\${owner}: "\${value}" is not a value of mode "\${name}" (\${mode.values.join(", ")})\`); continue; }
    out[mode.attribute] = value === true ? "" : String(value); // an on/off mode: true writes "", false writes "false" (it turns the mode off under an ancestor that turned it on)
  }
  return out;
};

/** What a portalled element needs from its trigger: the nearest scope and the nearest value of every mode. */
export const portalAttributes = (names, trigger) => {
  const out = {};
  for (const attribute of names) {
    const host = trigger?.closest?.(\`[\${attribute}]\`);
    if (host) out[attribute] = host.getAttribute(attribute);
  }
  return out;
};

const isOnOff = (axis) => axis.values.every((v) => typeof v === "boolean");
const alternatives = (def, props) => {
  let result = [""];
  for (const [name, value] of Object.entries(props ?? {})) {
    const axis = def.axes[name];
    if (!axis || value === undefined) continue;
    const at = axis.attribute;
    const forms = isOnOff(axis) ? (value ? [\`[\${at}]:not([\${at}="false"])\`] : [\`:not([\${at}])\`]) : value === axis.default ? [\`:not([\${at}])\`, \`[\${at}="\${value}"]\`] : [\`[\${at}="\${value}"]\`];
    result = result.flatMap((prefix) => forms.map((form) => prefix + form));
  }
  return result.map((tail) => \`.\${def.className}\${tail}\`).join(", ");
};

/** One part's helper: \`(props?, overrides?) => { className, ...attributes }\`, with its data on the function. A \`className\`
 *  prop is added after the part's class (\`button({ className: "mt-2" })\`), as cva and tailwind-variants merge. */
export const makePart = (def) => {
  const { component, part, className, axes, modes, attributes } = def;
  const helper = (props = {}, overrides = {}) => {
    const out = { className };
    for (const [name, value] of Object.entries(props)) {
      if (value === undefined) continue;
      if (name === "className") { if (value) out.className += \` \${value}\`; continue; } // added, never replacing the part's class
      const axis = axes[name];
      if (axis) {
        if (value !== null && typeof value === "object") warn(\`\${component}.\${part}: "\${name}" is a responsive object; the responsive form of an axis prop is not supported yet\`);
        else if (!axis.values.includes(value)) warn(\`\${component}.\${part}: "\${value}" is not a value of axis "\${name}" (\${axis.values.join(", ")})\`);
        else if (value === true) out[axis.attribute] = ""; // an on/off axis: true writes "", false writes nothing
        else if (value !== axis.default && value !== false) out[axis.attribute] = value;
      } else if (modes[name]) warn(\`\${component}.\${part}: "\${name}" is a mode; set it through scope({ \${name}: ... })\`);
      else warn(\`\${component}.\${part}: unknown prop "\${name}"\`);
    }
    const instance = overrides.instance; // a class string, or the result of an instance part's helper (\`{ instance: rail.item() }\`)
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

/** The same helpers from data (ADR 0005 decision 5): \`createHelpers(manifest)\` for script-tag builds, several unscoped themes in one bundle and
 *  micro-frontends. \`components.<component>.<part>\` is the part's helper and \`$axes\`, \`$modes\`, \`$part\` its data, as the component modules have them;
 *  names are camelCase. \`scope\`, \`portalHost\`, \`portalProps\` are the markup helpers. It computes no style. */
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
    for (const [part, def] of Object.entries(entry.parts ?? {})) {
      const mine = {};
      for (const [name, axis] of Object.entries(axes)) if (axis.parts.includes(part)) mine[name] = axis;
      parts[camel(part)] = makePart({ component: camel(component), part: camel(part), anchor: def.anchor, className: def.className, axes: mine, modes, attributes: def.attributes });
    }
    components[camel(component)] = open({ ...parts, $axes: axes, $modes: Object.fromEntries(Object.entries(modes).map(([k, m]) => [k, m.values])), $part: (name) => lookup(parts, name) }, \`part of \${component}\`, () => STUB);
  }
  const scope = (input) => scopeAttributes(scopes, registry, input);
  return {
    components: open(components, "component", (name) => open({}, \`part of \${name}\`, () => STUB)),
    scope,
    portalHost: ({ scope: name, modes: given } = {}) => ({ ...(name ? scope(name) : {}), ...scope(given) }),
    portalProps: (trigger) => portalAttributes([...Object.values(registry).map((mode) => mode.attribute), ...Object.values(scopes).flatMap((s) => Object.keys(s.attributes))], trigger),
    lookup,
    selector: (helper, props) => helper.selector(props),
    toAttrs,
    toHtml,
    apply,
  };
};
`;

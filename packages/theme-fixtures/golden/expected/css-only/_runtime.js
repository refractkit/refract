// The runtime the helper modules share (ADR 0005 decision 4): lookup, selector, toAttrs, toHtml, apply, dev warnings.
// It computes no style and imports no package.
const ATTRIBUTES = Symbol.for("refract.attributes");
const dev = () => typeof process === "undefined" || process.env?.NODE_ENV !== "production";
const warn = (message) => { if (dev()) console.warn(`[refract] ${message}`); };

export const lookup = (map, name) => {
  if (!Object.prototype.hasOwnProperty.call(map, name)) { warn(`unknown name "${name}" (known: ${Object.keys(map).join(", ")})`); return undefined; }
  return map[name];
};

/** Write registry modes (`{ theme: "dark" }`) as attributes; a value is always written, the default included. */
export const modeAttributes = (registry, props, owner) => {
  const out = {};
  for (const [name, value] of Object.entries(props ?? {})) {
    if (value === undefined) continue;
    if (name === "brand") { warn(`${owner}: "brand" is not a mode; use scope(name)`); continue; }
    const mode = registry[name];
    if (!mode) { warn(`${owner}: unknown mode "${name}" (known: ${Object.keys(registry).join(", ")})`); continue; }
    if (!mode.values.includes(value)) { warn(`${owner}: "${value}" is not a value of mode "${name}" (${mode.values.join(", ")})`); continue; }
    out[mode.attribute] = value;
  }
  return out;
};

/** The element's markup form for a scope (`scope("blue")`), the same for either route. */
export const scopeAttributes = (scopes, name) => {
  const entry = lookup(scopes, name);
  return entry ? { ...entry.attributes, ...(entry.class ? { className: entry.class } : {}) } : {};
};

/** What a portalled element needs from its trigger: the nearest scope and the nearest value of every mode. */
export const portalAttributes = (names, trigger) => {
  const out = {};
  for (const attribute of names) {
    const host = trigger?.closest?.(`[${attribute}]`);
    if (host) out[attribute] = host.getAttribute(attribute);
  }
  return out;
};

const alternatives = (def, props) => {
  let result = [""];
  for (const [name, value] of Object.entries(props ?? {})) {
    const axis = def.axes[name];
    if (!axis || value === undefined) continue;
    const forms = value === axis.default ? [`:not([${axis.attribute}])`, `[${axis.attribute}="${value}"]`] : [`[${axis.attribute}="${value}"]`];
    result = result.flatMap((prefix) => forms.map((form) => prefix + form));
  }
  return result.map((tail) => `.${def.className}${tail}`).join(", ");
};

/** One part's helper: `(props?, overrides?) => { className, ...attributes }`, with its data on the function. */
export const makePart = (def) => {
  const { component, part, className, axes, modes, attributes } = def;
  const helper = (props = {}, overrides = {}) => {
    const out = { className };
    for (const [name, value] of Object.entries(props)) {
      if (value === undefined) continue;
      const axis = axes[name];
      if (axis) {
        if (!axis.values.includes(value)) warn(`${component}.${part}: "${value}" is not a value of axis "${name}" (${axis.values.join(", ")})`);
        else if (value !== axis.default) out[axis.attribute] = value;
      } else if (modes[name]) Object.assign(out, modeAttributes(modes, { [name]: value }, `${component}.${part}`));
      else warn(`${component}.${part}: unknown prop "${name}"`);
    }
    if (overrides.instance) out.className += ` ${overrides.instance}`;
    Object.defineProperty(out, ATTRIBUTES, { value: attributes });
    return out;
  };
  helper.anchor = def.anchor;
  helper.className = className;
  helper.attributes = attributes;
  helper.selector = (props) => alternatives(def, props);
  return helper;
};

/** `{ class, ...attributes }` for Vue, Svelte, Lit, Angular and attribute builders. */
export const toAttrs = ({ className, ...attributes }) => ({ class: className, ...attributes });

const escape = (text) => String(text).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
/** An escaped attribute string for templates and SSR. */
export const toHtml = (result) => Object.entries(toAttrs(result)).map(([name, value]) => (value === "" ? name : `${name}="${escape(value)}"`)).join(" ");

/** Add the classes, set the attributes, remove the part's attributes that are off; other classes stay. */
export const apply = (element, result) => {
  const { class: classes, ...attributes } = toAttrs(result);
  for (const name of classes.split(/\s+/).filter(Boolean)) element.classList.add(name);
  for (const name of result[ATTRIBUTES] ?? []) if (!(name in attributes)) element.removeAttribute(name);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
};

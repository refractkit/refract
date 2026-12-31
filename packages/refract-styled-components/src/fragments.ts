// `styled/styles`: the theme's styles for an app's own styled component (ADR 0010 decision 3, "Fragments"), the twin of the SCSS part mixins: a function for each part, taking the axes to fix, and one for the typography
// presets. A fragment is the CSS as a plain string, so the module imports nothing of styled-components. Every selector is the shared printer's: where an axis is fixed, the one it prints for the condition without it.
import { className } from "@refractkit/core/adapter";
import type { Core, PrintContext, ThemeModel } from "@refractkit/core/adapter";
import { axesAsked, declarationLine, nameFormOf, piecesOfPart, seedUnitOf, selectorOnRule, typographyPresets, withoutRootAxes } from "@refractkit/css-print";
import type { RulePiece } from "@refractkit/css-print";
import { cutByStylis, safeSelector } from "./stylis.js";
import { PROCESS } from "./version.js";

const HEAD = `// The theme's styles for your own styled components: \`styled.a\`\${buttonStyles.root({ kind: "soft" })}\`\`. Each call gives CSS as a string. No directive, and no import of styled-components.\n`;
const OPTIONS_DOC = "/** `unlayered: true` prints the rules outside the theme's layers: they then beat every layered rule, also the theme's disabled and forced-colors ones, and your own plain declarations beside the fragment: put those after it in `& { … }`. */\n";

// In `text`, the axes a call fixes pick the rule's selector (`fixed`, a bit each), and a rule of another value is left out.
const runtime = (ts: boolean): string => {
  const t = (type: string): string => (ts ? type : "");
  return `${t(`${PROCESS}type Rule = readonly [layer: string, at: readonly string[], axes: readonly (readonly [axis: string, value: string])[], on: readonly string[], css: string];
type Given = Readonly<Record<string, string | boolean | null | undefined>> | null;
`)}const unknown = (fn${t(": string")}, what${t(": string")}, name${t(": unknown")}, known${t(": readonly string[]")})${t(": void")} => {
  let dev = false;
  try { dev = process.env.NODE_ENV !== "production"; } catch {}
  if (dev && !known.includes(String(name))) throw new Error(\`\${fn}: unknown \${what} "\${name}": this theme has \${known.map((k) => \`"\${k}"\`).join(", ") || "none here"}\`);
};
const own = (of${t(": object")}, name${t(": string")})${t(": boolean")} => Object.prototype.hasOwnProperty.call(of, name);
const text = (rules${t(": readonly Rule[]")}, given${t(": NonNullable<Given>")}, options${t("?: StyleFragmentOptions | null")})${t(": string")} => {
  const unlayered = options?.unlayered === true;
  let css = "";
  let open${t(": readonly string[]")} = [];
  for (const [layer, at, axes, on, lines] of rules) {
    let fixed = 0;
    if (axes.some(([axis, value], i) => own(given, axis) && given[axis] != null && ((fixed |= 1 << i), String(given[axis]) !== value))) continue;
    const under = unlayered ? at : [\`@layer \${layer}\`, ...at];
    let same = 0;
    while (same < open.length && open[same] === under[same]) same++;
    css += "}".repeat(open.length - same) + under.slice(same).map((w) => \`\${w}{\`).join("") + \`\${on[fixed]}{\${lines}}\`;
    open = under;
  }
  return css === "" ? "" : \`\${unlayered ? "" : LAYERS}\${css}\${"}".repeat(open.length)}\`;
};
`;
};
const partOf = (ts: boolean): string => {
  const t = (type: string): string => (ts ? type : "");
  return `const part = ${t("<Axes extends object>")}(fn${t(": string")}, axes${t(": Readonly<Record<string, readonly string[]>>")}, rules${t(": readonly Rule[]")})${t(": StyleFragment<Axes>")} => (props, options) => {
  const given = (props ?? {})${t(" as NonNullable<Given>")};
  for (const [axis, value] of Object.entries(given)) {
    unknown(fn, "axis", axis, Object.keys(axes));
    if (value != null) unknown(fn, \`value of "\${axis}"\`, value, axes[axis] ?? []);
  }
  return text(rules, given, options);
};
`;
};
const presetOf = (ts: boolean): string => {
  const t = (type: string): string => (ts ? type : "");
  return `const presets = ${t("<Name extends string>")}(fn${t(": string")}, all${t(": Readonly<Record<string, string>>")})${t(": ((name: Name, options?: StyleFragmentOptions | null) => string)")} => (name, options) => {
  unknown(fn, "preset", name, Object.keys(all));
  return own(all, name) ? text([["refract.base.parts", [], [], ["&"], all[name]${t("!")}]], {}, options) : "";
};
`;
};
const OPTIONS = `export interface StyleFragmentOptions {\n  unlayered?: boolean | undefined;\n}\n`;
const FRAGMENT_DOC = `/** A part's styles as CSS. An axis you give is fixed to that value; one you leave out follows the element's attribute, as on the class. */\n`;
const FRAGMENT = `export type StyleFragment<Axes extends object> = (axes?: Axes | null, options?: StyleFragmentOptions | null) => string;\n`;

/** The module's text, and its declarations. `parts` are the qualified names of the theme's parts, instance parts too. */
export function fragmentsModule(model: ThemeModel, core: Core, ctx: PrintContext, ts: boolean, pieces: readonly RulePiece[], parts: readonly string[]): { module: string; dts: string } {
  const { prefix } = ctx;
  const { context } = model;
  const min = ctx.minify === true;
  const note = (text: string): string => (min ? "" : text);
  const json = (x: unknown): string => JSON.stringify(x);

  const one = (qualified: string): { key: string; call: string; type: string; doc: string } => {
    const component = qualified.slice(0, qualified.indexOf("."));
    const part = qualified.slice(component.length + 1);
    const info = context.axes[`components.${component}`] ?? {};
    // they come in the order of the layers, so the runtime opens each layer once
    const mine = piecesOfPart(pieces, component, part);
    // every part takes every axis of its component, so a child is given what its root is; one its rules don't ask for changes nothing
    const axes = Object.keys(info);
    const valuesOf = (a: string): string[] => (info[a]!.values.length === 1 && info[a]!.values[0] === true ? ["true", "false"] : info[a]!.values.map(String));
    const rules = mine.map(({ piece, part: p }) => {
      const own = axesAsked(p);
      // a selector for each set of axes a call can fix, by its bits
      const on = Array.from({ length: 1 << own.length }, (_, bits) => {
        const fixed = own.filter((_x, i) => (bits & (1 << i)) !== 0).map(([a]) => a);
        const selector = selectorOnRule(piece, withoutRootAxes(p, fixed), fixed, context, prefix);
        if (selector === undefined) throw new Error(`styled-components: the rule ${piece.source} has no selector under ${piece.wrappers.join(" ")} in the fragment of ${qualified}`);
        return selector.map((s) => `&${safeSelector(s.slice(1))}`).join(",");
      });
      return json([piece.layer, piece.wrappers, own, on, piece.declarations.map((d) => declarationLine({ property: d.property, value: d.value, ...(d.important === true && { important: true }) })).join("")]);
    });
    const cls = (q: string): string => `\`${className(q.slice(0, q.indexOf(".")), { prefix, part: q.slice(q.indexOf(".") + 1) })}\``;
    const list = (names: readonly string[]): string => [...new Set(names)].map(cls).join(", ");
    const others = list(mine.flatMap((m) => m.part.otherParts));
    const followers = list(pieces.flatMap((x) => x.sharedBy?.map((y) => y.part) ?? (x.part === undefined ? [] : [x.part])).filter((p) => p.otherParts.includes(qualified)).map((p) => `${p.component}.${p.part}`));
    const modes = [...new Set(model.rules.filter((r) => r.owner.path === `components.${component}` && r.owner.kind === "part" && (r.part ?? "root") === part).flatMap((r) => Object.entries(r.sets ?? {}).map(([m, v]) => `\`${core.modeAttributeName(m, { prefix })}="${typeof v === "string" ? core.kebab(v) : String(v)}"\``)))];
    const doc = [
      `The styles of ${cls(qualified)}.${mine.length === 0 ? " This part has no rules of its own." : ""}`,
      ...(axes.length === 0 ? [] : [`Axes: ${axes.map((a) => `${a}${info[a]!.default === undefined ? "" : ` (default ${String(info[a]!.default)})`}`).join(", ")}.${part === "root" ? "" : ` Give what you gave the root's fragment, a default you rely on too: a rule for an axis left out looks for the root's class.`}`]),
      ...(others === "" ? [] : [`Some rules look at another element, which needs its class: ${others}.`]),
      ...(followers === "" ? [] : [`${followers} look${followers.includes(",") ? "" : "s"} at this part by its class: keep ${cls(qualified)} on your element there.`]),
      ...(modes.length === 0 ? [] : [`The class also sets a mode for what is inside; a fragment can't, so write the attribute: ${modes.join(", ")}.`]),
    ].join(" ");
    const type = axes.length === 0 ? "StyleFragment<Record<string, never>>" : `StyleFragment<{ ${axes.map((a) => `${json(a)}?: ${valuesOf(a).map((v) => (info[a]!.values.length === 1 && info[a]!.values[0] === true ? v : json(v))).join(" | ")} | null | undefined`).join("; ")} }>`;
    const name = `${core.camel(component)}Styles.${core.camel(part)}()`;
    return { key: core.camel(part), type, doc, call: `/*#__PURE__*/ part${ts ? `<${type.slice("StyleFragment<".length, -1)}>` : ""}(${json(name)}, ${json(Object.fromEntries(axes.map((a) => [a, valuesOf(a)])))}, [${rules.map((r) => (min ? r : `\n    ${r}`)).join(",")}${min || rules.length === 0 ? "" : ",\n  "}])` };
  };
  const components = [...new Set(parts.map((p) => p.slice(0, p.indexOf("."))))].map((c) => ({ name: `${core.camel(c)}Styles`, parts: parts.filter((p) => p.startsWith(`${c}.`)).map(one) }));

  const names = { core, prefix, rootSize: ctx.rootSize, seedUnit: (p: string) => seedUnitOf(model, core, p), nameForm: nameFormOf(core.values(model)), ...(context.external !== undefined && { externalPrefix: context.external.prefix }) };
  const presets = [...typographyPresets(model, core, names as never)].map(([name, lines]) => {
    const kept = [...lines].map(([property, value]) => `${property}: ${value};`).filter((line) => {
      if (!cutByStylis(line)) return true;
      ctx.report({ code: "styled-components.no-form", path: `typography.mixins.${name}`, problem: `styled-components reads the // in \`${line}\` as a comment, which would cut the styles after it, so it is left out of styled/styles`, fix: "put the value in quotes or in url(…), or remove it to silence this" });
      return false;
    });
    return [name, kept.join("")] as const;
  });
  const typed = presets.map(([n]) => json(n)).join(" | ");
  const PRESET_DOC = "/** The theme's typography presets as CSS, in the parts' base layer. What a preset has under a state, a mode or a width is not in it. */\n";

  const some = components.length > 0;
  const interfaces = `${note(OPTIONS_DOC)}${OPTIONS}${some ? `${note(FRAGMENT_DOC)}${FRAGMENT}` : ""}`;
  const module = [
    note(HEAD),
    some || presets.length > 0 ? `import { LAYERS } from "./_layers.js";\n\n${ts ? interfaces : ""}${runtime(ts)}` : "export {};\n",
    some ? partOf(ts) : "",
    presets.length > 0 ? presetOf(ts) : "",
    ...components.map((c) => `\nexport const ${c.name} = {\n${c.parts.map((p) => `${ts ? note(`  /** ${p.doc} */\n`) : ""}  ${p.key}: ${p.call},\n`).join("")}};\n`),
    presets.length > 0 ? `\nexport const mixins = {\n${ts ? note(`  ${PRESET_DOC}`) : ""}  typography: /*#__PURE__*/ presets${ts ? `<${typed}>` : ""}("mixins.typography()", ${json(Object.fromEntries(presets))}),\n};\n` : "",
  ].join("");
  const dts = [
    some || presets.length > 0 ? interfaces : "export {};\n",
    ...components.map((c) => `\nexport declare const ${c.name}: {\n${c.parts.map((p) => `${note(`  /** ${p.doc} */\n`)}  ${p.key}: ${p.type};\n`).join("")}};\n`),
    presets.length > 0 ? `\nexport declare const mixins: {\n${note(`  ${PRESET_DOC}`)}  typography: (name: ${typed}, options?: StyleFragmentOptions | null) => string;\n};\n` : "",
  ].join("");
  return { module, dts };
}

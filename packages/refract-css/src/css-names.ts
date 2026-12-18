// CSS-only spelling helpers (Q724): they moved here from core's adapter-kit, which is gone. A property as the theme wrote it (camelCase) becomes CSS's,. A number's unit comes from the value
// itself (a length carries its unit, a time is ms): the printer adds none by property.

/** `backgroundColor` -> `background-color`; `WebkitMask` -> `-webkit-mask`; `msTransform` -> `-ms-transform`. */
export function cssPropertyName(camel: string): string {
  const dashed = camel.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  return /^(Webkit|Moz|O)[A-Z]/.test(camel) || /^ms[A-Z]/.test(camel) ? `-${dashed.replace(/^-/, "")}` : dashed;
}

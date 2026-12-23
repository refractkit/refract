const style = { color: "var(--dt-colors-brand)", gap: "var(--dt-layout-spacing-sm)" };
const dyn = (x: string) => `var(--dt-colors-${x})`;
export const V = () => <div style={style} data-x={dyn("ink")} />;

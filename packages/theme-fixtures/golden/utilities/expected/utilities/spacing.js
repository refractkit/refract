// what each property takes, and under which conditions: the overrides' warnings read it, so filled in development only
const values = /*#__PURE__*/ (() => {
  try {
    if (process.env.NODE_ENV !== "production") return [
      { properties: ["marginTop"], values: ["auto", "md", "-md", "lg", "-lg"], conditions: ["rtl", "md", "lg", "@card/md"] },
      { properties: ["padding", "paddingInline"], values: ["md", "lg"], conditions: ["rtl", "md", "lg", "@card/md"] },
    ];
  } catch {}
})();

export default {
  prefix: "df-",
  properties: { marginTop: "mt", padding: "p", paddingInline: "px" },
  conditions: {},
  exceptions: {},
  values,
};

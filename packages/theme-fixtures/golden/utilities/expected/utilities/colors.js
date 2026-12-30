// what each property takes, and under which conditions: the overrides' warnings read it, so filled in development only
const values = /*#__PURE__*/ (() => {
  try {
    if (process.env.NODE_ENV !== "production") return [
      { properties: ["backgroundColor"], values: ["current", "inherit", "transparent", "ink"], conditions: ["hover", "disabled", "data-state=open", "aria-busy", "group-hover", "dark", "size=md"] },
    ];
  } catch {}
})();

export default {
  prefix: "df-",
  properties: { backgroundColor: "bg" },
  conditions: {},
  exceptions: {},
  values,
};

// what each property takes, and under which conditions: the overrides' warnings read it, so filled in development only
const values = /*#__PURE__*/ (() => {
  try {
    if (process.env.NODE_ENV !== "production") return [
      { properties: ["borderRadius"], values: ["full", "none", "md"], conditions: [] },
    ];
  } catch {}
})();

export default {
  prefix: "df-",
  properties: { borderRadius: "rounded" },
  conditions: {},
  exceptions: {},
  values,
};

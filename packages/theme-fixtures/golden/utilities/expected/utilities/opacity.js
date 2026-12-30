// what each property takes, and under which conditions: the overrides' warnings read it, so filled in development only
const values = /*#__PURE__*/ (() => {
  try {
    if (process.env.NODE_ENV !== "production") return [
      { properties: ["opacity"], values: ["faint"], conditions: ["reduced-motion"] },
    ];
  } catch {}
})();

export default {
  prefix: "df-",
  properties: { opacity: "opacity" },
  conditions: {},
  exceptions: {},
  values,
};

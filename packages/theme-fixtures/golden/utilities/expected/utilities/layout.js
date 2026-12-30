// what each property takes, and under which conditions: the overrides' warnings read it, so filled in development only
const values = /*#__PURE__*/ (() => {
  try {
    if (process.env.NODE_ENV !== "production") return [
      { properties: ["display"], values: ["block", "contents", "flex", "grid", "hidden", "inline", "inline-block", "inline-flex", "inline-grid"], conditions: [] },
    ];
  } catch {}
})();

export default {
  prefix: "df-",
  properties: { display: "" },
  conditions: {},
  exceptions: {},
  values,
};

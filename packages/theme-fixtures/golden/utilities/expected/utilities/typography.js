// what each property takes: the overrides' warnings read it, so filled in development only
const values = /*#__PURE__*/ (() => {
  try {
    if (process.env.NODE_ENV !== "production") return [
      { properties: ["fontSize"], values: ["lg"], conditions: ["print"] },
    ];
  } catch {}
})();

export default {
  prefix: "df-",
  properties: { fontSize: "text" },
  exceptions: {},
  values,
};

// Step 236b (M1.T7.S18b): `--draft-axes` drafts sibling recipes `<part>-<axis>-<value>` as grouped modifiers (rule 4a, Q1339, Q1340).
import { describe, expect, it } from "vitest";
import { checkAxes, draftAxes } from "../src/index.ts";

const css = (o: Record<string, unknown>): { css: Record<string, unknown> } => ({ css: o });
const th = (recipes: Record<string, unknown>): Record<string, unknown> => ({ components: { recipes } });
const draftOf = (recipes: Record<string, unknown>) => {
  const t = th(recipes);
  const d = draftAxes(t);
  return { ...d, errors: checkAxes(d.map, t) };
};

describe("rule 4a: sibling recipes are the values of one axis", () => {
  it("a delta of a part is a value of the axis in its name; two or more values get a default; one is on/off", () => {
    const d = draftOf({
      link: {
        root: css({ display: "inline-flex", gap: "4px" }),
        label: css({ color: "black", fontSize: "1rem" }),
        "label-type-nav": css({ color: "blue" }),
        "label-type-footer": css({ color: "grey" }),
        "root-position-first": css({ gap: "0" }),
        "root-position-last": css({ gap: "1px" }),
        "root-position-only": css({ gap: "2px" }),
      },
      box: { box: css({ width: "1px", height: "1px", color: "red" }), "box-size-small": css({ width: "2px" }) },
    });
    expect(d.map["link"]).toEqual({
      root: "root",
      modifiers: {
        "label-type-nav": { part: "label", axis: "type" },
        "label-type-footer": { part: "label", axis: "type" },
        "root-position-first": { part: "root", axis: "position" },
        "root-position-last": { part: "root", axis: "position" },
        "root-position-only": { part: "root", axis: "position" },
      },
      defaults: { type: "plain", position: "plain" },
    });
    expect(d.map["box"]).toEqual({ root: "box", modifiers: { "box-size-small": { part: "box", axis: "size" } } });
    expect(d.errors).toEqual([]);
    const guess = d.items.filter((i) => i.what.startsWith("rule 4a"));
    expect(guess).toHaveLength(3);
    expect(guess[0]!.what).toContain('"label-type-nav", "label-type-footer"');
    expect(guess[0]!.what).toContain("values nav, footer");
    expect(guess[0]!.fix).toContain("edit axes.json");
  });

  it("a group over several parts is one axis; a reserved axis name becomes <axis>-variant, with the value written", () => {
    const d = draftOf({
      hero: {
        root: css({ display: "flex", gap: "4px" }),
        title: css({ color: "black", fontSize: "2rem" }),
        "root-style-centered": css({ gap: "0" }),
        "title-style-centered": css({ color: "grey" }),
      },
    });
    expect(d.map["hero"]!.modifiers).toEqual({
      "root-style-centered": { part: "root", axis: "style-variant", value: "centered" },
      "title-style-centered": { part: "title", axis: "style-variant", value: "centered" },
    });
    expect(d.map["hero"]!.defaults).toBeUndefined();
    expect(d.errors).toEqual([]);
  });

  it("an axis name no other key uses stays as written", () => {
    const d = draftOf({
      chip: {
        root: css({ display: "flex", gap: "4px" }),
        "root-kind-big": css({ gap: "1px" }),
        "root-kind-small": css({ gap: "2px" }),
        a: css({ color: "red", width: "1px" }),
        b: css({ color: "red", width: "2px" }),
      },
    });
    // root is named: no rootAxis, so `kind` stays
    expect(Object.values(d.map["chip"]!.modifiers!).every((m) => m.axis === "kind")).toBe(true);
  });

  it("a child part is no delta: no evidence, or a part with children", () => {
    const d = draftOf({
      field: {
        root: css({ display: "flex", gap: "4px" }),
        error: css({ display: "flex", color: "red", alignSelf: "stretch" }),
        "error-error-icon": css({ width: "14px", height: "14px", color: "red" }),
        "error-error-text": css({ flex: "1", color: "red" }),
      },
    });
    expect(d.map["field"]!.modifiers).toBeUndefined();
    const note = d.items.filter((i) => i.what.startsWith("rule 4a (not drafted)"));
    expect(note).toHaveLength(1);
    expect(note[0]!.what).toContain('"error-error-icon" (no evidence');
  });

  it("only the part check stops a recipe that is a property subset: it has children, and rule 4 leaves it alone", () => {
    const recipes = {
      x: {
        root: css({ margin: "1px", padding: "1px" }),
        a: css({ color: "1", gap: "1px" }),
        "a-state-on": css({ color: "2" }),
        "a-state-on-icon": css({ width: "1px", opacity: "1" }),
      },
    };
    const d = draftOf(recipes);
    expect(d.map["x"]!.modifiers).toBeUndefined();
    expect(d.items.find((i) => i.what.startsWith("rule 4a (not drafted)"))!.what).toContain('"a-state-on" (has children');
  });

  it("a repeated word is no reason: state-dot-state-online and -away are one axis", () => {
    const d = draftOf({
      status: {
        root: css({ display: "flex" }),
        "state-dot": css({ background: "a", width: "1px" }),
        "state-dot-state-online": css({ background: "g" }),
        "state-dot-state-away": css({ background: "y" }),
      },
    });
    expect(d.map["status"]!.modifiers).toEqual({
      "state-dot-state-online": { part: "state-dot", axis: "state" },
      "state-dot-state-away": { part: "state-dot", axis: "state" },
    });
  });

  it("the same axis and value on a recipe that qualifies backs one that does not, in either source order", () => {
    const order = (first: string, second: string) => {
      const all: Record<string, unknown> = {
        root: css({ display: "flex" }),
        a: css({ color: "1", gap: "1px" }),
        b: css({ color: "1", margin: "1px" }),
        "a-state-on": css({ color: "2" }),
        "b-state-on": css({ opacity: "1" }),
      };
      return draftOf({ x: { root: all["root"], a: all["a"], b: all["b"], [first]: all[first], [second]: all[second] } });
    };
    const one = order("a-state-on", "b-state-on");
    const two = order("b-state-on", "a-state-on");
    const mods = { "a-state-on": { part: "a", axis: "state" }, "b-state-on": { part: "b", axis: "state" } };
    expect(one.map["x"]!.modifiers).toEqual(mods);
    expect(two.map["x"]!.modifiers).toEqual(mods);
    expect(one.items.find((i) => i.what.startsWith("rule 4a (sibling"))!.what).toContain('"b-state-on" backed by "a-state-on"');
  });

  it("a root delta that sets a typography or a display is a child named after the root (BEM)", () => {
    const d = draftOf({
      card: {
        card: css({ display: "block", padding: "1px" }),
        "card-header": css({ padding: "2px" }),
        "card-body-text": { typography: "t", css: { color: "a" } },
        "card-footer-actions": css({ display: "flex", gap: "1px" }),
      },
    });
    expect(Object.values(d.map["card"]!.modifiers ?? {}).filter((m) => m.axis !== undefined)).toEqual([]);
  });

  it("a taken axis name gets -variant", () => {
    const d = draftOf({
      btn: {
        solid: css({ color: "a", background: "b", border: "c" }),
        soft: css({ color: "a", background: "d", border: "c" }),
        label: css({ color: "a", gap: "1px" }),
        "label-kind-big": css({ color: "z" }),
        "label-kind-small": css({ color: "y" }),
      },
    });
    expect(d.map["btn"]!.modifiers).toEqual({
      "label-kind-big": { part: "label", axis: "kind-variant", value: "big" },
      "label-kind-small": { part: "label", axis: "kind-variant", value: "small" },
    });
    expect(d.errors).toEqual([]);
  });

  it("a named delta of a root alternative is not grouped; `<rest>` without a dash is not a delta", () => {
    const d = draftOf({
      buttons: {
        solid: css({ color: "a", background: "b", border: "c" }),
        soft: css({ color: "a", background: "d", border: "c" }),
        "solid-size-big": css({ color: "z" }),
      },
      row: { root: css({ gap: "1px", color: "red" }), "root-active": css({ color: "blue" }) },
    });
    expect(d.map["buttons"]!.rootAxis).toEqual({ kind: ["solid", "soft"] });
    expect(d.items.some((i) => i.what.startsWith("rule 4a") && i.path.includes("buttons"))).toBe(false);
    expect(d.map["row"]!.modifiers).toEqual({ "root-active": { part: "root" } });
  });
});

describe("rule 4 narrowed", () => {
  it("never drafts a recipe 4a took, nor a text part inside another text part", () => {
    const d = draftOf({
      card: {
        root: css({ display: "flex", margin: "1px" }),
        text: { typography: "t", css: { color: "red", opacity: "1" } },
        title: { typography: "t", css: { color: "red" } },
        step: css({ display: "flex", gap: "1px", width: "1px" }),
        "step-vertical": css({ gap: "1px" }),
        label: css({ color: "a", opacity: "1", padding: "2px" }),
        "label-tone-warm": css({ color: "b" }),
        "label-tone-cool": css({ color: "c" }),
      },
    });
    const m = d.map["card"]!.modifiers!;
    expect(m["step-vertical"]).toEqual({ part: "step" });
    expect(m["title"]).toBeUndefined();
    expect(m["label-tone-warm"]).toEqual({ part: "label", axis: "tone" });
    // one entry each: rule 4 did not draft it a second time as an on/off axis
    expect(Object.keys(m).filter((k) => k === "label-tone-warm")).toHaveLength(1);
  });

  it("a colour-only modifier on a text part is drafted", () => {
    const d = draftOf({
      link: { root: { typography: "t", css: { color: "a", textDecoration: "none" } }, active: css({ color: "b" }) },
      chip: { root: css({ display: "flex" }), label: { typography: "t", css: { color: "a", textDecoration: "none" } }, muted: css({ color: "b" }) },
    });
    expect(d.map["link"]!.modifiers).toEqual({ active: { part: "root" } });
    expect(d.map["chip"]!.modifiers).toEqual({ muted: { part: "label" } });
  });
});

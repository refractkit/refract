// Why a value could not be read, in words about the value itself: `fromDTCGValue` names only the type and the member that is invalid.
import { type Json, isObj } from "./util.js";

const shown = (v: unknown): string => {
  const t = JSON.stringify(v) ?? "nothing";
  return t.length > 60 ? `${t.slice(0, 57)}…` : t;
};
const SPACES = ["srgb", "srgb-linear", "hsl", "hwb", "lab", "lch", "oklab", "oklch", "display-p3", "a98-rgb", "prophoto-rgb", "rec2020", "xyz-d65", "xyz-d50", "xyz"];
const NOUN: Readonly<Record<string, string>> = { color: "colour", dimension: "dimension", duration: "duration", number: "number", fontWeight: "font weight", fontFamily: "font family", cubicBezier: "curve of four numbers, x in 0 to 1", strokeStyle: "stroke style", shadow: "shadow", gradient: "gradient", transition: "transition", typography: "typography", border: "border" };
/** The DTCG type each member of a composite holds. */
const MEMBER_TYPE: Readonly<Record<string, string>> = { color: "color", width: "dimension", style: "strokeStyle", fontFamily: "fontFamily", fontSize: "dimension", fontWeight: "fontWeight", lineHeight: "number", letterSpacing: "dimension", offsetX: "dimension", offsetY: "dimension", blur: "dimension", spread: "dimension", duration: "duration", delay: "duration", timingFunction: "cubicBezier", position: "number", inset: "boolean" };

const value = (type: string, v: unknown): string => {
  if (type === "dimension" || type === "duration") {
    const units = type === "dimension" ? ["px", "rem"] : ["ms", "s"];
    const need = units.join(" or ");
    const text = typeof v === "string" ? /^-?(?:\d+\.?\d*|\.\d+)\s*([a-z%]+)$/i.exec(v.trim())?.[1] : undefined;
    if (text !== undefined && !units.includes(text)) return `${String(v).trim()} has no ${need}`;
    if (isObj(v) && typeof v["unit"] === "string" && !units.includes(v["unit"])) return `${String(v["value"])}${v["unit"]} has no ${need}`;
    if (typeof v === "number") return `${v} has no unit: write { "value": ${v}, "unit": "${units[0]}" }`;
  }
  if (type === "color" && isObj(v)) {
    const space = v["colorSpace"];
    if (typeof space !== "string" || !SPACES.includes(space)) return `${shown(space)} is no colour space of DTCG's colour module`;
    const c = v["components"];
    if (!Array.isArray(c) || c.length !== 3 || !c.every((x) => typeof x === "number" || x === "none")) return `its components ${shown(c)} are not three numbers or "none"`;
    return `${space} ${shown(c)}${typeof v["alpha"] === "number" ? `, alpha ${v["alpha"]},` : ""} is outside what the space or oklch() can say`;
  }
  // `rgba(…)`, `0 1px 2px #000`: CSS may read it, DTCG does not
  if (typeof v === "string" && /\(|\dpx /.test(v)) return `${shown(v)} is CSS text, not a DTCG ${NOUN[type] ?? type} object`;
  return `${shown(v)} is no ${NOUN[type] ?? type}`;
};

/** `reason` (`invalid typography.fontSize`) as words about what the token file holds: `fontSize: 1em has no px or rem`. Any other reason is said as it is. */
export const why = (type: string, written: unknown, reason: string): string => {
  const m = /^invalid ([A-Za-z]+)((?:\.[A-Za-z]+(?:\[\d+\])?)*)$/.exec(reason);
  if (m === null) return reason;
  const path = m[2]!.split(".").slice(1);
  if (path.length === 0) return value(type, written);
  let v: unknown = written;
  let last = "";
  const named: string[] = [];
  for (const step of path) {
    const [, key, index] = /^([A-Za-z]+)(?:\[(\d+)\])?$/.exec(step)!;
    // a gradient's `stops` are the value itself, and a shadow's layers have no name of their own: the first layer that has the member wrong
    if (!(type === "gradient" && key === "stops")) {
      v = Array.isArray(v) ? v.map((x) => (isObj(x) ? (x as Json)[key!] : undefined)).find((x) => x !== undefined && value(MEMBER_TYPE[key!] ?? type, x) !== "") : isObj(v) ? v[key!] : undefined;
      last = key!;
      named.push(key!);
    }
    if (index !== undefined) v = Array.isArray(v) ? v[Number(index)] : undefined;
  }
  if (v === undefined) return `${path.join(".")} is missing or not valid`;
  return `${named.join(".")}: ${value(MEMBER_TYPE[last] ?? type, v)}`;
};

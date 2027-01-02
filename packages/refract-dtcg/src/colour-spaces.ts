// The colour spaces of DTCG 2025.10's colour module that core's colour syntax has no form for, as OKLCH. The matrices and transfer functions are CSS Color 4's
// sample code (`css-color-4/conversions.js`); nothing is mapped or clipped: a colour outside sRGB keeps its chroma, and the build maps it as it maps any other.

type Vec = readonly [number, number, number];
type Matrix = readonly [Vec, Vec, Vec];
const mul = (m: Matrix, v: Vec): Vec => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
const each = (v: Vec, f: (x: number) => number): Vec => [f(v[0]), f(v[1]), f(v[2])];
/** `x ^ p` on the reflected axis, as CSS's extended transfer functions do. */
const pow = (x: number, p: number): number => Math.sign(x) * Math.pow(Math.abs(x), p);
const RAD = Math.PI / 180;

const srgbLinear = (x: number): number => (Math.abs(x) <= 0.04045 ? x / 12.92 : Math.sign(x) * Math.pow((Math.abs(x) + 0.055) / 1.055, 2.4));

const SRGB: Matrix = [[506752 / 1228815, 87881 / 245763, 12673 / 70218], [87098 / 409605, 175762 / 245763, 12673 / 175545], [7918 / 409605, 87881 / 737289, 1001167 / 1053270]];
const P3: Matrix = [[608311 / 1250200, 189793 / 714400, 198249 / 1000160], [35783 / 156275, 247089 / 357200, 198249 / 2500400], [0, 32229 / 714400, 5220557 / 5000800]];
const A98: Matrix = [[573536 / 994567, 263643 / 1420810, 187206 / 994567], [591459 / 1989134, 6239551 / 9945670, 374412 / 4972835], [53769 / 1989134, 351524 / 4972835, 4929758 / 4972835]];
const REC2020: Matrix = [[63426534 / 99577255, 20160776 / 139408157, 47086771 / 278816314], [26158966 / 99577255, 472592308 / 697040785, 8267143 / 139408157], [0, 19567812 / 697040785, 295819943 / 278816314]];
const PROPHOTO: Matrix = [[0.7977666449006423, 0.13518129740053308, 0.0313477341283922], [0.2880748288194013, 0.711835234241873, 0.00008993693872564], [0, 0, 0.8251046025104602]];
/** Bradford adaptation from the D50 white to D65. */
const D50_TO_D65: Matrix = [[0.955473421488075, -0.02309845494876471, 0.06325924320057072], [-0.0283697093338637, 1.0099953980813041, 0.021041441191917323], [0.012314014864481998, -0.020507649298898964, 1.330365926242124]];
const XYZ_TO_LMS: Matrix = [[0.819022437996703, 0.3619062600528904, -0.1288737815209879], [0.0329836539323885, 0.9292868615863434, 0.0361446663506424], [0.0481771893596242, 0.2642395317527308, 0.6335478284694309]];
const LMS_TO_OKLAB: Matrix = [[0.210454268309314, 0.7936177747023054, -0.0040720430116193], [1.9779985324311684, -2.4285922420485799, 0.450593709617411], [0.0259040424655478, 0.7827717124575296, -0.8086757549230774]];

const D50_WHITE: Vec = [0.3457 / 0.3585, 1, (1 - 0.3457 - 0.3585) / 0.3585];
/** CIE Lab (D50) to XYZ (D50). */
const labToXyz = ([l, a, b]: Vec): Vec => {
  const k = 24389 / 27;
  const e = 216 / 24389;
  const fy = (l + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const cube = (f: number): number => (f ** 3 > e ? f ** 3 : (116 * f - 16) / k);
  return [cube(fx) * D50_WHITE[0], (l > k * e ? fy ** 3 : l / k) * D50_WHITE[1], cube(fz) * D50_WHITE[2]];
};
/** HWB (hue in degrees, whiteness and blackness 0 to 100) to gamma-encoded sRGB. */
const hwbToSrgb = ([h, white, black]: Vec): Vec => {
  const w = white / 100;
  const bl = black / 100;
  if (w + bl >= 1) return [w / (w + bl), w / (w + bl), w / (w + bl)];
  const pure = (n: number): number => {
    const k = (n + h / 30) % 12;
    return 0.5 - 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return each([pure(0), pure(8), pure(4)], (x) => x * (1 - w - bl) + w);
};
const polar = (l: number, c: number, h: number): Vec => [l, c * Math.cos(h * RAD), c * Math.sin(h * RAD)];

const d65 = (xyz: Vec): Vec => mul(D50_TO_D65, xyz);
/** Each space core has no syntax for, to XYZ with the D65 white (`oklab` is not here: it is OKLCH's own space). */
const TO_XYZ: Readonly<Record<string, (v: Vec) => Vec>> = {
  "srgb-linear": (v) => mul(SRGB, v),
  "display-p3": (v) => mul(P3, each(v, srgbLinear)),
  "a98-rgb": (v) => mul(A98, each(v, (x) => pow(x, 563 / 256))),
  rec2020: (v) => mul(REC2020, each(v, (x) => pow(x, 2.4))),
  "prophoto-rgb": (v) => d65(mul(PROPHOTO, each(v, (x) => (Math.abs(x) <= 16 / 512 ? x / 16 : pow(x, 1.8))))),
  hwb: (v) => mul(SRGB, each(hwbToSrgb(v), srgbLinear)),
  lab: (v) => d65(labToXyz(v)),
  lch: ([l, c, h]) => d65(labToXyz(polar(l, c, h))),
  xyz: (v) => v,
  "xyz-d65": (v) => v,
  "xyz-d50": (v) => d65(v),
};

export const converts = (space: string): boolean => space === "oklab" || Object.prototype.hasOwnProperty.call(TO_XYZ, space);

const round = (n: number, places: number): number => Math.round(n * 10 ** places) / 10 ** places;
/** A lightness this far past 0 or 1 is rounding; further is a colour `oklch()` cannot say. */
const SLACK = 0.0005;

/** `oklch(L C H` (the caller closes it, with the alpha) for a colour of one of those spaces, or why it has none. A `none` component is 0, as CSS converts it. */
export const toOklch = (space: string, components: readonly (number | "none")[]): { text: string } | { why: string } => {
  const v = components.map((c) => (c === "none" ? 0 : c)) as unknown as Vec;
  const [l, a, b] = space === "oklab" ? v : mul(LMS_TO_OKLAB, each(mul(XYZ_TO_LMS, TO_XYZ[space]!(v)), Math.cbrt));
  if (![l, a, b].every(Number.isFinite)) return { why: "its components are too large to convert" };
  if (l < -SLACK || l > 1 + SLACK) return { why: `its OKLCH lightness is ${round(l, 3)}, outside 0 to 1` };
  const c = Math.hypot(a, b);
  const h = (Math.atan2(b, a) / RAD + 360) % 360;
  const chroma = round(c, 5);
  return { text: `oklch(${round(Math.min(1, Math.max(0, l)), 5)} ${chroma} ${chroma === 0 ? 0 : round(h, 3)}` };
};

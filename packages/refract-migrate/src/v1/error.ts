// The error 0.1's profile reader threw (`RefractError` with the code `REFRACT_E_PROFILE`, or `REFRACT_E_CYCLE` for a circular alias): 0.1's package name is 0.2 core's, so the port has its own small class.
export class V1Error extends Error {
  readonly code: "REFRACT_E_PROFILE" | "REFRACT_E_CYCLE";
  /** The lines of a value error's list (0.1 passed them as the error's `details`). */
  readonly details: readonly string[];
  constructor(code: V1Error["code"], message: string, details: readonly string[] = []) {
    super(message);
    this.name = "V1Error";
    this.code = code;
    this.details = details;
  }
}

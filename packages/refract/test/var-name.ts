// A token's variable name as the build spells it (ADR 0010 decision 6, Q1013): the namespace table of the six subsystems, for tests that spell a name from a path.
import { variableName } from "../src/core/names/index";
import { namespaceTable } from "../src/core/subsystem";
import { SUBSYSTEMS } from "../src/subsystems/index";

export const NAMESPACES = namespaceTable(SUBSYSTEMS);
/** `--<prefix>-<namespace>-<rest>` of a token path. */
export const varName = (path: string, prefix = ""): string => variableName(path, { prefix, namespaces: NAMESPACES });

import type { Extension } from "../core/index.js";
import novelbin from "./novelbin/index.js";
import wetriedtls from "./wetriedtls/index.js";

/** Built-in extensions. To add a source: create src/sources/<id>/index.ts and list it here
 *  (or drop a compiled folder into an extensions dir and use registry.loadFromDirectory). */
export const builtinExtensions: Extension[] = [novelbin, wetriedtls];

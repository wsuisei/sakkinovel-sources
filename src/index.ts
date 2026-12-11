import { SourceRegistry, type RegistryOptions } from "./core/index.js";
import { builtinExtensions } from "./sources/index.js";

export * from "./core/index.js";
export { builtinExtensions } from "./sources/index.js";

export function createRegistry(opts?: RegistryOptions): SourceRegistry {
  const r = new SourceRegistry(opts);
  builtinExtensions.forEach((e) => r.register(e));
  return r;
}

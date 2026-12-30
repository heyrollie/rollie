/**
 * Lets the tests find the two curve packages in another package's
 * node_modules, when this one's is not installed. Set ROLLIE_CLI_DEPS to that
 * package's package.json. When it is unset, or names no file, this does
 * nothing and the packages are found here as usual.
 */
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

const from = process.env.ROLLIE_CLI_DEPS;
if (from !== undefined && existsSync(from)) {
  const parent = pathToFileURL(from).href;
  registerHooks({
    resolve: (name, context, next) =>
      name.startsWith("@noble/")
        ? next(name, { ...context, parentURL: parent })
        : next(name, context),
  });
}

// Lets Node run the pipeline's TypeScript directly: the game's modules
// import each other without file extensions, which Node will not resolve.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\.\w+$/.test(specifier)) {
      const url = new URL(specifier + ".ts", context.parentURL);
      if (existsSync(fileURLToPath(url)))
        return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
});

import core from "./core.ts";
import features from "./features.ts";
import developerCommands from "./developerCommands.ts";

/** Complete catalog for the server, tests and audits. The browser loads its parts through `lib/i18n.ts`. */
export default { ...core, ...features, ...developerCommands } as const;

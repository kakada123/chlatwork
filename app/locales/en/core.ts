/** Copy for the site shell and homepage: the only part every visit downloads. */
import shared from "./shared.ts";
import catalogs from "./catalogs.ts";
import ui from "./ui.ts";

export default { ...ui, ...shared, ...catalogs } as const;

/** Copy for tools, products and guides, downloaded before their pages open. */
import products from "./products.ts";
import tools from "./tools.ts";
import guides from "./guides.ts";
import native from "./native.ts";
import prephub from "./prephub.ts";
import tasks from "./tasks.ts";

export default { ...tasks, ...prephub, ...products, ...tools, ...guides, ...native } as const;

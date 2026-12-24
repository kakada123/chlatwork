import { CREATOR_TOOLS } from "./creator-tools.ts";
import { STARTER_GUIDES } from "./guides.ts";
import { INDEXABLE_PAGE_PATHS } from "./site-routes.ts";
import { hasChlatScene } from "../lib/chlat/registry.ts";

/** Public pages that search engines skip but people still pass around. */
const SHARED_PAGE_PATHS = [
  "/tools/developer-tools", "/tools/security-encoding", "/tools/khmer-tools", "/tools/scanners", "/tools/generators", "/tools/file-conversion",
  "/moments/create", "/dont-get-mad", "/cockroach",
];

/** Every page with a preview image of its own. A new indexable page or tool joins without being listed here. */
export const SOCIAL_PAGE_PATHS = [...new Set([...INDEXABLE_PAGE_PATHS, ...SHARED_PAGE_PATHS])];

/** Pages that are not one tool borrow the Chlat that explains them best. */
const ROBOTS: Record<string, string> = {
  "/": "welcome", "/about": "arrive", "/contact": "create-post", "/buy-me-coffee": "coffee", "/editorial-policy": "khmer-rewrite",
  "/privacy-policy": "password-generator", "/terms": "text-to-pdf", "/cookies": "hash-generator", "/disclaimer": "json-formatter",
  "/link": "chlatwork-link", "/jekluy": "jekluy", "/food": "food", "/creator": "creator", "/portfolio": "studio",
  "/pricing": "invoice-to-pdf", "/services/invoice-generator": "invoice-to-pdf",
  "/developer-commands": "regex-tester", "/developer-guides": "studio", "/guides": "prep", "/posts": "script-generator",
  "/tools": "toolbox", "/tools/pdf": "merge-pdf", "/tools/image": "image-compress", "/tools/qr-barcode": "qr", "/tools/date-time": "stopwatch",
  "/tools/calculators": "calculator", "/tools/productivity": "tasks", "/tools/developer-tools": "json-formatter",
  "/tools/security-encoding": "password-generator", "/tools/khmer-tools": "khmer-unicode-fixer", "/tools/scanners": "scan-qr",
  "/tools/generators": "uuid-generator", "/tools/file-conversion": "image-to-pdf",
  "/developer-guides/production-ubuntu-server": "cron-explainer", "/developer-guides/deploy-nestjs-pm2-nginx-ssl": "jwt-decoder",
  "/developer-guides/deploy-nestjs-docker-compose": "merge-pdf", "/developer-guides/deploy-nestjs-aws-ec2": "url-encoder",
  "/developer-guides/secure-postgresql-redis": "password-generator",
  "/moments/create": "moment", "/m": "moment",
  "/dont-get-mad": "stopwatch", "/cockroach": "lucky-draw",
};

export function socialRobot(path: string): string {
  if (ROBOTS[path]) return ROBOTS[path];
  const creatorTool = CREATOR_TOOLS.find((tool) => tool.route === path);
  if (creatorTool) return creatorTool.id;
  const guide = STARTER_GUIDES.find((entry) => path === `/guides/${entry.slug}`);
  if (guide) return socialRobot(guide.primaryTool.path);
  if (path.startsWith("/posts/")) return "script-generator";
  const key = path.replace(/^\/tools\//, "");
  return hasChlatScene(key) ? key : "welcome";
}

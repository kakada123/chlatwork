import { SOCIAL_IMAGES } from "../data/social-images.ts";
import { normalizePublisherPath } from "../data/site-routes.ts";

export type SocialLanguage = "en" | "km";
export const SOCIAL_IMAGE = { width: 1200, height: 630, type: "image/jpeg" } as const;
export const SOCIAL_FALLBACK = "*";

/** Links people are given on purpose. Their card may say what kind of page it is, never what is inside. */
const GUEST_LINKS = /^\/(?:i|prephub\/shared)\//;
/** Account workspaces and personal pages: a card must look the same whoever's page it is. */
const PRIVATE_PAGES = /^\/(?:account|admin|bot|personal|tasks|prephub|our-story|moments\/[^/]+\/edit|creator\/(?:history|admin|credits))(?:\/|$)/;
/** These pages already publish a picture of their own: a profile card, an article image, a couple's photo. */
const OWN_IMAGE = /^\/(?:u|posts)\/.|^\/love-probation$|^\/merry-christmas\/o-neth$/;
/** One date's page is chosen by its query as well as its path, so it names its own address. */
const OWN_ADDRESS = /^\/tools\/khmer-calendar\/date\//;

export function socialPolicy(path: string) {
  const page = normalizePublisherPath(path);
  return {
    /** Page titles here can hold a guest's name or private work, so the card uses the site's own words. */
    generic: GUEST_LINKS.test(page) || PRIVATE_PAGES.test(page),
    ownImage: OWN_IMAGE.test(page),
    ownAddress: OWN_ADDRESS.test(page),
  };
}

/** The generated image that stands for a page; pages made from data share the image of their section. */
export function socialImageKey(path: string): string {
  const page = normalizePublisherPath(path);
  if (Object.hasOwn(SOCIAL_IMAGES, page)) return page;
  if (/^\/(?:m|moment|i)\//.test(page)) return "/m";
  if (page.startsWith("/tools/khmer-calendar/")) return "/tools/khmer-calendar";
  if (page.startsWith("/u/")) return "/link";
  if (page.startsWith("/creator/")) return "/creator";
  return SOCIAL_FALLBACK;
}

export function socialImageFile(key: string, language: SocialLanguage) {
  const name = key === SOCIAL_FALLBACK ? "fallback" : key === "/" ? "home" : key.slice(1).replaceAll("/", "--");
  return `/og/${language}/${name}.jpg`;
}

/** The version changes with the picture, so chat apps fetch it again only when it is really new. */
export function socialImageUrl(path: string, language: SocialLanguage, origin: string) {
  const key = socialImageKey(path);
  const version = SOCIAL_IMAGES[key]?.[language];
  return new URL(`${socialImageFile(key, language)}${version ? `?v=${version}` : ""}`, origin).href;
}

/** English pages carry their language in the address, because a crawler has no language cookie. */
export function withSocialLanguage(address: string, language: SocialLanguage) {
  const url = new URL(address);
  if (language === "en") url.searchParams.set("lang", "en");
  return url.href;
}

/** Previews are only fetched over HTTPS; a local origin stays as it is for development. */
export function publicAddress(address: string) {
  return /^http:\/\/(?:localhost|127\.0\.0\.1|[a-z0-9-]+\.localhost)(?::|\/|$)/.test(address) ? address : address.replace(/^http:/, "https:");
}

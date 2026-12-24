import { injectHead } from "@unhead/vue";
import { isIndexableRoute } from "~/data/site-routes";
import { translateMessage } from "~/lib/i18n";
import { publicAddress, SOCIAL_IMAGE, socialImageUrl, socialPolicy, withSocialLanguage } from "~/lib/social-preview";

/**
 * Chat apps read the first HTML response and never run scripts, so the whole card is settled on the server.
 * Pages keep naming their own title and description; this completes the set once, after every page and layout
 * has spoken, which leaves no missing, repeated or contradicting tags.
 */
export default defineNuxtPlugin({
  name: "social-preview",
  dependsOn: ["nuxt:head"],
  setup() {
    const head = injectHead();
    const { config, canonical, sourcePath } = useProductDomain();
    const { locale } = useLanguage();

    head.use({
      key: "social-preview",
      hooks: {
        "tags:afterResolve"(context) {
          const meta = (name: string) => context.tags.find((tag) => tag.tag === "meta" && (tag.props.property ?? tag.props.name) === name)?.props.content;
          const link = context.tags.find((tag) => tag.tag === "link" && tag.props.rel === "canonical")?.props.href;
          const language = locale.value === "en" ? "en" : "km";
          const path = sourcePath.value;
          const policy = socialPolicy(path);
          const site = {
            title: translateMessage(language, "catalog.shell.meta_title"),
            description: translateMessage(language, "catalog.shell.meta_description"),
          };
          const pageTitle = context.tags.find((tag) => tag.tag === "title")?.textContent;
          const title = policy.generic ? site.title : meta("og:title") || String(pageTitle || site.title);
          const description = policy.generic ? site.description : meta("og:description") || meta("description") || site.description;
          const ownImage = policy.ownImage && !policy.generic ? meta("og:image") : undefined;
          const image = publicAddress(ownImage || socialImageUrl(path, language, config.mainOrigin));
          const alt = (ownImage && meta("og:image:alt")) || `${title} — ${description}`;
          const address = publicAddress(withSocialLanguage(policy.ownAddress && link ? link : canonical.value, language));

          const card: Record<string, string> = {
            "og:title": title,
            "og:description": description,
            "og:type": (!policy.generic && meta("og:type")) || "website",
            "og:site_name": meta("og:site_name") || "ChlatWork",
            "og:locale": language === "km" ? "km_KH" : "en_US",
            "og:locale:alternate": language === "km" ? "en_US" : "km_KH",
            "og:image": image,
            "og:image:secure_url": image,
            "og:image:type": /\.webp(?:\?|$)/.test(image) ? "image/webp" : /\.png(?:\?|$)/.test(image) ? "image/png" : SOCIAL_IMAGE.type,
            "og:image:width": String((ownImage && meta("og:image:width")) || SOCIAL_IMAGE.width),
            "og:image:height": String((ownImage && meta("og:image:height")) || SOCIAL_IMAGE.height),
            "og:image:alt": alt,
            "twitter:card": "summary_large_image",
            "twitter:title": title,
            "twitter:description": description,
            "twitter:image": image,
            "twitter:image:alt": alt,
          };
          // A private address is not repeated: the app that fetched it already has it, and naming another page here
          // would send people who tap the card to the wrong place.
          if (!policy.generic) card["og:url"] = address;
          // Article dates and similar extras stay; everything the card decides is replaced.
          context.tags = context.tags.filter((tag) => {
            const name = tag.tag === "meta" ? String(tag.props.property ?? tag.props.name ?? "") : "";
            return !(name in card) && name !== "og:url" && !name.startsWith("og:image") && !(tag.tag === "link" && (tag.props.rel === "canonical" || tag.props.hreflang));
          });
          const add = (tag: "meta" | "link", props: Record<string, string>) => context.tags.push({ tag, props } as (typeof context.tags)[number]);
          for (const [name, content] of Object.entries(card)) add("meta", { [name.startsWith("twitter:") ? "name" : "property"]: name, content });
          if (!policy.generic) add("link", { rel: "canonical", href: address });
          if (isIndexableRoute(path)) {
            const khmer = publicAddress(canonical.value);
            add("link", { rel: "alternate", hreflang: "km", href: khmer });
            add("link", { rel: "alternate", hreflang: "en", href: withSocialLanguage(khmer, "en") });
            add("link", { rel: "alternate", hreflang: "x-default", href: khmer });
          }
        },
      },
    });
  },
});

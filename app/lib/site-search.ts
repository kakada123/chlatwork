import { CREATOR_TOOLS, type CreatorToolId } from "~/data/creator-tools";
import { DEVELOPER_GUIDES } from "~/data/developer-guides";
import { localizeDeveloperGuide } from "~/data/developer-guides-km";
import { STARTER_GUIDES } from "~/data/guides";
import { POSTS } from "~/data/posts";
import { localizePost } from "~/data/posts-km";
import { getStarterGuideKm } from "~/data/starter-guides-km";
import { TOOL_DIRECTORY_CATEGORIES, getToolsForDirectoryCategory, type ToolDirectoryCategory } from "~/data/tool-categories";
import { searchTextMatches } from "~/lib/tool-search";

/*
 * Guides, posts, policies and Creator features. This text is large, so the search window imports this file
 * only once someone types.
 */
export type SitePageResult = { key: string; title: string; description: string; path: string; label: string };
type SitePage = SitePageResult & { searchText: string };

export type SiteSearchContext = {
  locale: "en" | "km";
  t: (key: string) => string;
  productText: (text: string) => string;
  localizeDirectoryCategory: (category: ToolDirectoryCategory) => ToolDirectoryCategory;
  websiteEnabled: (key: string) => boolean;
  creatorEnabled: (id: CreatorToolId) => boolean;
};

function sitePages(t: SiteSearchContext["t"]): SitePage[] {
  return [
    {
      key: "page-home",
      title: t("shared.components_layout_mobile_bottom_nav.home"),
      description: t("shared.site_search.page_home_description"),
      path: "/",
      label: t("shared.site_search.label_page"),
      searchText: "home ChlatWork online tools popular tools categories",
    },
    {
      key: "page-tools",
      title: t("shared.site_search.page_tools_title"),
      description: t("shared.site_search.page_tools_description"),
      path: "/tools",
      label: t("shared.site_search.label_page"),
      searchText: "all tools directory utilities pdf developer tools",
    },
    {
      key: "page-developer-commands",
      title: t("shared.site_search.page_developer_commands_title"),
      description: t("shared.site_search.page_developer_commands_description"),
      path: "/developer-commands",
      label: t("shared.home.developer"),
      searchText: "commands docker git nestjs npm pnpm yarn bun postgres redis linux nginx ssh network laravel vite typeorm pm2 github cli",
    },
    {
      key: "page-developer-guides",
      title: t("shared.layouts_default.developer_guides"),
      description: t("shared.site_search.page_developer_guides_description"),
      path: "/developer-guides",
      label: t("shared.home.developer"),
      searchText: "deployment guides production ubuntu nestjs pm2 nginx ssl docker compose aws ec2 postgresql redis security",
    },
    {
      key: "page-guides",
      title: t("shared.layouts_default.guides"),
      description: t("shared.site_search.page_guides_description"),
      path: "/guides",
      label: t("shared.site_search.label_page"),
      searchText: "guides tutorials help how to instructions",
    },
    {
      key: "page-posts",
      title: t("shared.pages_posts_index.posts"),
      description: t("shared.site_search.page_posts_description"),
      path: "/posts",
      label: t("shared.site_search.label_page"),
      searchText: "posts news daily briefing AI technology business Cambodia markets",
    },
    {
      key: "page-about",
      title: t("shared.pages_about.about_chlat_work"),
      description: t("shared.site_search.page_about_description"),
      path: "/about",
      label: t("shared.site_search.label_page"),
      searchText: "about ChlatWork company website mission",
    },
    {
      key: "page-contact",
      title: t("shared.common.contact"),
      description: t("shared.site_search.page_contact_description"),
      path: "/contact",
      label: t("shared.site_search.label_page"),
      searchText: "contact support message Telegram email help",
    },
    {
      key: "page-editorial-policy",
      title: t("shared.layouts_default.editorial_policy"),
      description: t("shared.site_search.page_editorial_policy_description"),
      path: "/editorial-policy",
      label: t("shared.site_search.label_policy"),
      searchText: "editorial policy content standards review",
    },
    {
      key: "page-privacy",
      title: t("shared.layouts_default.privacy_policy"),
      description: t("shared.site_search.page_privacy_description"),
      path: "/privacy-policy",
      label: t("shared.site_search.label_policy"),
      searchText: "privacy policy data processing personal information",
    },
    {
      key: "page-terms",
      title: t("shared.components_layout_product_navigation.terms"),
      description: t("shared.site_search.page_terms_description"),
      path: "/terms",
      label: t("shared.site_search.label_policy"),
      searchText: "terms conditions legal use",
    },
    {
      key: "page-cookies",
      title: t("shared.layouts_default.cookie_policy"),
      description: t("shared.site_search.page_cookies_description"),
      path: "/cookies",
      label: t("shared.site_search.label_policy"),
      searchText: "cookies cookie settings local storage analytics",
    },
    {
      key: "page-disclaimer",
      title: t("shared.layouts_default.disclaimer"),
      description: t("shared.site_search.page_disclaimer_description"),
      path: "/disclaimer",
      label: t("shared.site_search.label_policy"),
      searchText: "disclaimer limitations legal information",
    },
    {
      key: "page-buy-me-coffee",
      title: t("shared.site_search.page_buy_me_coffee_title"),
      description: t("shared.site_search.page_buy_me_coffee_description"),
      path: "/buy-me-coffee",
      label: t("shared.site_search.label_page"),
      searchText: "support donate donation coffee",
    },
  ];
}

export function searchSitePages(query: string, context: SiteSearchContext, limit = 8): SitePageResult[] {
  const { locale, t, productText, localizeDirectoryCategory, websiteEnabled, creatorEnabled } = context;
  const khmer = locale === "km";

  const pages: SitePage[] = [
    ...TOOL_DIRECTORY_CATEGORIES.map(localizeDirectoryCategory).flatMap((category) => {
      const tools = getToolsForDirectoryCategory(category).filter((tool) => websiteEnabled(tool.key));
      return tools.length ? [{
        key: `category-${category.key}`,
        title: category.title,
        description: category.description,
        path: category.path,
        label: t("shared.layouts_default.category"),
        searchText: [category.name, category.intro, ...tools.map((tool) => tool.key)].join(" "),
      }] : [];
    }),
    ...CREATOR_TOOLS.filter((tool) => creatorEnabled(tool.id)).map((tool) => ({
      key: `creator-${tool.id}`,
      title: productText(tool.title),
      description: productText(tool.description),
      path: tool.route,
      label: t("shared.site_search.label_creator"),
      searchText: [tool.title, tool.shortTitle, productText(tool.shortTitle), tool.description, tool.category, tool.route].join(" "),
    })),
    ...sitePages(t).filter((page) => page.path !== "/developer-commands" || websiteEnabled("developer-commands")),
    ...STARTER_GUIDES.map((guide) => {
      const translated = getStarterGuideKm(guide.slug);
      return {
        key: `starter-guide-${guide.slug}`,
        title: khmer ? translated?.title ?? guide.title : guide.title,
        description: khmer ? translated?.metaDescription ?? guide.metaDescription : guide.metaDescription,
        path: guide.path,
        label: t("shared.layouts_default.guide"),
        searchText: [
          translated?.title, translated?.summary, guide.title, guide.summary, guide.primaryTool.label,
          ...guide.relatedTools.map((tool) => tool.label), ...guide.keywords,
        ].join(" "),
      };
    }),
    ...DEVELOPER_GUIDES.map((guide) => localizeDeveloperGuide(guide, locale)).map((guide) => ({
      key: `developer-guide-${guide.slug}`,
      title: guide.title,
      description: guide.summary,
      path: guide.path,
      label: t("shared.layouts_default.developer_guide"),
      searchText: [guide.metaDescription, ...guide.topics].join(" "),
    })),
    ...POSTS.map((post) => localizePost(post, locale)).map((post) => ({
      key: `post-${post.slug}`,
      title: post.title,
      description: post.description,
      path: post.path,
      label: t("shared.layouts_default.post"),
      searchText: [post.dek, ...post.sections.flatMap((section) => [section.category, section.title, ...section.paragraphs])].join(" "),
    })),
  ];

  // A title match is what people usually mean; body text comes after it.
  const inTitle = pages.filter((page) => searchTextMatches(page.title, query));
  const inText = pages.filter((page) => !inTitle.includes(page)
    && searchTextMatches([page.title, page.description, page.path, page.searchText].join(" "), query));
  return [...inTitle, ...inText].slice(0, limit)
    .map(({ key, title, description, path, label }) => ({ key, title, description, path, label }));
}

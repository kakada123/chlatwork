import { translateMessage } from "./i18n.ts";
export type DesktopAccountSection =
  | "overview"
  | "expenses"
  | "moments"
  | "payback"
  | "activity"
  | "favorite-tools"
  | "favorite-commands"
  | "settings"
  | "information";

export const DESKTOP_ACCOUNT_SECTIONS: ReadonlyArray<{
  key: DesktopAccountSection;
  title: string;
  titleKey: string;
  titleKm?: string;
  feature?: string;
}> = [
  { key: "overview", titleKey: "shared.components_admin_activity_dashboard.overview", get title() { return translateMessage("en", "shared.components_admin_activity_dashboard.overview"); }, get titleKm() { return translateMessage("km", "shared.components_admin_activity_dashboard.overview"); } },
  { key: "expenses", titleKey: "shared.pages_account.expense_tracker", get title() { return translateMessage("en", "shared.pages_account.expense_tracker"); }, get titleKm() { return translateMessage("km", "shared.pages_account.expense_tracker"); } },
  { key: "moments", titleKey: "shared.pages_account.your_moments", get title() { return translateMessage("en", "shared.pages_account.your_moments"); }, get titleKm() { return translateMessage("km", "shared.pages_account.your_moments"); } },
  { key: "payback", titleKey: "shared.pages_account.pay_back_history", get title() { return translateMessage("en", "shared.pages_account.pay_back_history"); }, get titleKm() { return translateMessage("km", "shared.pages_account.pay_back_history"); } },
  { key: "activity", titleKey: "shared.pages_account.tool_activity", get title() { return translateMessage("en", "shared.pages_account.tool_activity"); }, get titleKm() { return translateMessage("km", "shared.pages_account.tool_activity"); } },
  { key: "favorite-tools", titleKey: "shared.pages_account.favorite_tools", get title() { return translateMessage("en", "shared.pages_account.favorite_tools"); }, get titleKm() { return translateMessage("km", "shared.pages_account.favorite_tools"); } },
  { key: "favorite-commands", titleKey: "shared.pages_account.favorite_commands", get title() { return translateMessage("en", "shared.pages_account.favorite_commands"); }, get titleKm() { return translateMessage("km", "shared.pages_account.favorite_commands"); }, feature: "developer-commands" },
  { key: "settings", titleKey: "shared.account_sections.settings", get title() { return translateMessage("en", "shared.account_sections.settings"); }, get titleKm() { return translateMessage("km", "shared.account_sections.settings"); } },
  { key: "information", titleKey: "shared.account_sections.information", get title() { return translateMessage("en", "shared.account_sections.information"); }, get titleKm() { return translateMessage("km", "shared.account_sections.information"); } },
];

/**
 * Sections that are switched off for now. The code and data stay; flip a flag to true to bring a section back.
 * - market: the Marketplace (السوق) — nav tab, home tiles and lists, and every /market page.
 * - notices: the "من الإدارة" announcements box on Important numbers and its banner on the community home.
 * - campaigns: donation and help campaigns — the Events tab, the "start a campaign" choice and campaign pages.
 */
export const FEATURES = {
  market: false,
  campaigns: false,
  notices: false,
} as const;

/**
 * Sections that are switched off for now. The code and data stay; flip a flag to true to bring a section back.
 * - market: the Marketplace (السوق) — nav tab, home tiles and lists, and every /market page.
 * - notices: the "من الإدارة" announcements box on Important numbers and its banner on the community home.
 * - emergencyBox: the red "طوارئ" box on Important numbers (pinned numbers + national emergency numbers).
 *   Pinned and emergency numbers then show in their own sections.
 * - events: events (فعاليات) — the Events tab, home tiles and lists, admin approvals, event notifications and every /events page.
 * - campaigns: donation and help campaigns — the Events tab, the "start a campaign" choice and campaign pages.
 * - offers: vendor offers (عروض) — the community tile, /offers and the offers dashboard. Vendor links (/v/...) keep working.
 */
export const FEATURES = {
  market: false,
  events: true,
  campaigns: false,
  notices: false,
  emergencyBox: false,
  offers: false,
} as const;

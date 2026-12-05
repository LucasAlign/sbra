import type { ReactNode } from "react";
import type { ViewKey } from "@/lib/types";
import { toolIcon } from "../tools/tools-hub";

/** Where a ring option leads: a section, plus an optional tab inside it or a tool. */
export type LaunchTarget = { view: ViewKey; sub?: string; tool?: string };
export type LaunchOption = { id: string; label: string; blurb: string; accent: string; icon: ReactNode; target: LaunchTarget };

const RED = "#ff3b41";
const BLUE = "#2f8fdc";
const YELLOW = "#f7d744";
const s = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const icons = {
  feed: <svg {...s}><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M8 9h8M8 12.5h8M8 16h5" /></svg>,
  win: <svg {...s}><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7" /></svg>,
  pitch: <svg {...s}><path d="M4 10v4h3l6 4V6L7 10z" /><path d="M16.5 9a4 4 0 0 1 0 6" /></svg>,
  question: <svg {...s}><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.5M12 17h.01" /></svg>,
  announce: <svg {...s}><path d="M6 8a6 6 0 0 1 12 0c0 6 2.5 8 2.5 8h-17S6 14 6 8z" /><path d="M10 20a2.2 2.2 0 0 0 4 0" /></svg>,
  calendar: <svg {...s}><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>,
  rsvp: <svg {...s}><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4" /></svg>,
  members: <svg {...s}><circle cx="9" cy="8" r="3.2" /><path d="M3 19a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 14a5.5 5.5 0 0 1 3 5" /></svg>,
  referrals: <svg {...s}><path d="M7 7h11l-3-3M17 17H6l3 3" /></svg>,
  given: <svg {...s}><path d="M5 12h12M13 7l5 5-5 5" /><path d="M4 5v14" /></svg>,
  received: <svg {...s}><path d="M19 12H7M11 7l-5 5 5 5" /><path d="M20 5v14" /></svg>,
  offer: <svg {...s}><path d="M3.5 12.5V4.5h8l9 9-8 8z" /><circle cx="8" cy="9" r="1.4" /></svg>,
  perk: <svg {...s}><path d="M12 3.5l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.4 6.9 19.1l1-5.6-4.1-4 5.7-.8z" /></svg>,
  shield: <svg {...s}><path d="M12 3.5 19 6v5.5c0 4.3-3 7.6-7 9-4-1.4-7-4.7-7-9V6z" /><path d="M9 12l2 2 4-4" /></svg>,
  podcast: <svg {...s}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6" /></svg>,
  article: <svg {...s}><path d="M6.5 3.5h7l4 4v13h-11z" /><path d="M13.5 3.5v4h4M9 12h6M9 15.5h6" /></svg>,
  video: <svg {...s}><rect x="3.5" y="6" width="12" height="12" rx="2.5" /><path d="m15.5 10.5 5-3v9l-5-3" /></svg>,
  shelf: <svg {...s}><path d="M4 20V4.5M8 20V4.5M4 4.5h4M11 20V6.5h3.6V20zM16.4 7.4l3.3-.9 3 12.6-3.3.9zM2.5 20h19" /></svg>,
  help: <svg {...s}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.5" /><path d="m6 6 3.5 3.5M18 6l-3.5 3.5M6 18l3.5-3.5M18 18l-3.5-3.5" /></svg>
};

const TOOLS: [id: string, label: string, blurb: string][] = [
  ["networking-crm", "CRM", "Customers, follow-ups & notes"],
  ["referral-roi", "Referrals", "Points from the connections you make"],
  ["invoice-quote", "Invoices", "Quotes & invoices in a minute"],
  ["pricing-margin", "Pricing", "Price right & protect your margin"],
  ["marketing-content", "Marketing", "Posts, emails & a content plan"],
  ["loan-cashflow", "Loans", "Payments & cash-flow runway"],
  ["breakeven-onepager", "Break-even", "What you need to sell to profit"],
  ["goal-kpi", "Goals", "Targets & the numbers that matter"],
  ["health-scorecard", "Scorecard", "A quick business health check"],
  ["tax-calendar", "Tax dates", "Deadlines for your business type"],
  ["grant-finder", "Grants", "Local funding & free help"],
  ["doc-templates", "Templates", "Contracts, letters & forms"]
];
const rotate = [BLUE, RED, YELLOW];

/** The options that fan out around each wheel section, keyed by the section's key. */
export const launchOptions: Record<string, LaunchOption[]> = {
  live: [
    { id: "feed", label: "Feed", blurb: "Everything from your community", accent: RED, icon: icons.feed, target: { view: "community" } },
    { id: "wins", label: "Wins", blurb: "Celebrate members' good news", accent: YELLOW, icon: icons.win, target: { view: "community", sub: "Win" } },
    { id: "pitch", label: "The Pitch", blurb: "Members pitching what they do", accent: BLUE, icon: icons.pitch, target: { view: "community", sub: "The Pitch" } },
    { id: "questions", label: "Questions", blurb: "Ask the community, help others", accent: RED, icon: icons.question, target: { view: "community", sub: "Question" } },
    { id: "announcements", label: "News", blurb: "Announcements from SBRA", accent: YELLOW, icon: icons.announce, target: { view: "community", sub: "Announcement" } },
    { id: "events", label: "Events", blurb: "Mingles, workshops & meetups", accent: BLUE, icon: icons.calendar, target: { view: "events" } },
    { id: "rsvps", label: "My RSVPs", blurb: "Events you're going to", accent: RED, icon: icons.rsvp, target: { view: "events", sub: "mine" } }
  ],
  directory: [
    { id: "members", label: "Members", blurb: "Find members & businesses", accent: BLUE, icon: icons.members, target: { view: "directory" } },
    { id: "referrals", label: "Referrals", blurb: "Every referral you're part of", accent: RED, icon: icons.referrals, target: { view: "referrals" } },
    { id: "given", label: "Given", blurb: "Referrals you've sent", accent: YELLOW, icon: icons.given, target: { view: "referrals", sub: "sent" } },
    { id: "received", label: "Received", blurb: "Referrals sent to you", accent: BLUE, icon: icons.received, target: { view: "referrals", sub: "received" } }
  ],
  savings: [
    { id: "offers", label: "Offers", blurb: "Deals from local members", accent: YELLOW, icon: icons.offer, target: { view: "opportunities", sub: "offers" } },
    { id: "perks", label: "Perks", blurb: "Nationwide member perks", accent: BLUE, icon: icons.perk, target: { view: "opportunities", sub: "perks" } },
    { id: "insurance", label: "Insurance", blurb: "Member insurance programs", accent: RED, icon: icons.shield, target: { view: "opportunities", sub: "insurance" } }
  ],
  library: [
    { id: "podcasts", label: "Podcasts", blurb: "Episodes from SBRA", accent: RED, icon: icons.podcast, target: { view: "learn", sub: "podcast" } },
    { id: "articles", label: "Articles", blurb: "Guides & how-tos", accent: BLUE, icon: icons.article, target: { view: "learn", sub: "article" } },
    { id: "videos", label: "Videos", blurb: "Recordings & walkthroughs", accent: YELLOW, icon: icons.video, target: { view: "learn", sub: "video" } },
    { id: "everything", label: "Everything", blurb: "The whole library", accent: RED, icon: icons.shelf, target: { view: "learn", sub: "all" } },
    { id: "help", label: "Help", blurb: "Programs & support", accent: BLUE, icon: icons.help, target: { view: "support" } }
  ],
  tools: TOOLS.map(([id, label, blurb], index) => ({
    id,
    label,
    blurb,
    accent: rotate[index % 3],
    icon: toolIcon(id),
    target: { view: "tools", tool: id }
  }))
};

/** The app hash for a target, e.g. `view=tools&tool=invoice-quote`. */
export function targetHash(target: LaunchTarget): string {
  const params = new URLSearchParams({ view: target.view });
  if (target.sub) params.set("sub", target.sub);
  if (target.tool) params.set("tool", target.tool);
  return params.toString();
}

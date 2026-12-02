import type Anthropic from "@anthropic-ai/sdk";

/**
 * Ask Gary's tools. "Server" tools run in the API route; "client" tools are
 * actions carried out in the member's browser (navigation, opening drafts),
 * because the app's state lives there. Shared by the route and the chat UI.
 */

export const GARY_VIEWS = {
  home: "The SBRA home screen (the category wheel)",
  community: "SBRA Live: community feed, announcements and wins",
  events: "Events & Mingles: Breakfast Referral Club, Mingles, workshops, RSVPs",
  directory: "Member directory: businesses, services, referrals wanted",
  opportunities: "Instant Savings: member-only offers and deals",
  referrals: "Connections & referrals: send, track, mark Won / Not Won, points",
  learn: "Library: SBRA podcast, articles, videos, learning modules",
  tools: "Business tools: calculators, invoices, CRM, templates",
  support: "Support center: contact the SBRA team",
  profile: "The member's own profile"
} as const;

export type GaryView = keyof typeof GARY_VIEWS;

export const GARY_TOOL_IDS = {
  "referral-roi": "Referral Points",
  "invoice-quote": "Invoice & Quote Generator",
  "pricing-margin": "Pricing & Margin Calculator",
  "loan-cashflow": "Loan & Cash-Flow Estimator",
  "marketing-content": "Marketing Content Generator",
  "networking-crm": "Networking CRM",
  "health-scorecard": "Business Health Scorecard",
  "goal-kpi": "Goal & KPI Tracker",
  "doc-templates": "Document Template Library",
  "breakeven-onepager": "Break-even & Margin One-Pagers",
  "tax-calendar": "Tax & Compliance Calendar",
  "grant-finder": "Grant & Local Resource Finder"
} as const;

export const SERVER_TOOLS = new Set(["search_gary_library"]);

const obj = (properties: Record<string, unknown>, required: string[]) => ({
  type: "object" as const,
  properties,
  required,
  additionalProperties: false
});

export const garyTools: Anthropic.Beta.BetaTool[] = [
  {
    name: "search_gary_library",
    description:
      "Search Gary Seibert's articles plus the SBRA podcast and article catalog. Use before giving business advice so answers reflect what Gary has actually written or said. Returns excerpts with titles and links.",
    input_schema: obj({ query: { type: "string", description: "Topic or question to look up, e.g. 'engaging employees' or 'pricing services'" } }, ["query"]),
    strict: true
  },
  {
    name: "navigate",
    description: `Take the member to a section of the app. Sections: ${Object.entries(GARY_VIEWS).map(([k, v]) => `${k} (${v})`).join("; ")}.`,
    input_schema: obj({ view: { type: "string", enum: Object.keys(GARY_VIEWS) } }, ["view"]),
    strict: true
  },
  {
    name: "search_directory",
    description: "Search the member directory by business name, category, service or referral need. Returns matching businesses with ids, services, what referrals they want and any member offer.",
    input_schema: obj({ query: { type: "string" } }, ["query"]),
    strict: true
  },
  {
    name: "open_business",
    description: "Open a member business's profile card. Get the id from search_directory first.",
    input_schema: obj({ business_id: { type: "string" } }, ["business_id"]),
    strict: true
  },
  {
    name: "start_referral",
    description:
      "Open the referral form for the member to send a referral, optionally addressed to a business (id from search_directory). This only opens a draft: the member reviews and sends it themselves.",
    input_schema: obj({ business_id: { type: ["string", "null"], description: "Business to refer to, or null for a blank form" } }, ["business_id"]),
    strict: true
  },
  {
    name: "draft_post",
    description:
      "Open the community post composer pre-filled with text the member asked you to write. This only opens a draft: the member edits and posts it themselves.",
    input_schema: obj(
      {
        text: { type: "string" },
        category: { type: "string", enum: ["Win", "Announcement", "The Pitch", "Question", "Podcast", "General"] }
      },
      ["text", "category"]
    ),
    strict: true
  },
  {
    name: "rsvp_event",
    description: "RSVP the member to an event (ids are in app_context.upcomingEvents). Only do this when the member asks to RSVP.",
    input_schema: obj(
      {
        event_id: { type: "string" },
        status: { type: "string", enum: ["going", "maybe", "declined"] }
      },
      ["event_id", "status"]
    ),
    strict: true
  },
  {
    name: "open_tool",
    description: `Open one of the business tools. Tools: ${Object.entries(GARY_TOOL_IDS).map(([k, v]) => `${k} (${v})`).join("; ")}.`,
    input_schema: obj({ tool_id: { type: "string", enum: Object.keys(GARY_TOOL_IDS) } }, ["tool_id"]),
    strict: true
  }
];

/** What the browser sends back after carrying out client tools. */
export type GaryToolResult = { tool_use_id: string; content: string; is_error?: boolean };

/** A client tool the browser must carry out before the conversation continues. */
export type GaryAction = { id: string; name: string; input: Record<string, unknown> };

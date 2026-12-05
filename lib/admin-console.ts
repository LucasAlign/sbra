import type {
  Business,
  CommunityEvent,
  CommunityPost,
  Referral,
  ReferralStatus,
  SupportStatus
} from "./types";

export type ModerationFilter = "all" | "visible" | "hidden";

export function canonicalSupportStatus(status: string): SupportStatus {
  if (/resolved|closed/i.test(status)) return "Resolved";
  if (/assigned|waiting|progress/i.test(status)) return "In progress";
  return "Open";
}

export function isStaleReferral(referral: Referral, now: number, days = 7): boolean {
  return referral.status === "sent" && now - referral.createdAt >= days * 86_400_000;
}

export function filterModerationPosts(
  posts: CommunityPost[],
  filter: ModerationFilter,
  query: string
): CommunityPost[] {
  const normalizedQuery = query.trim().toLowerCase();
  return posts.filter((post) => {
    const matchesVisibility =
      filter === "all" || (filter === "hidden" ? Boolean(post.hidden) : !post.hidden);
    const haystack = `${post.author} ${post.businessName} ${post.category} ${post.body}`.toLowerCase();
    return matchesVisibility && (!normalizedQuery || haystack.includes(normalizedQuery));
  });
}

export function buildCsv(rows: (string | number)[][]): string {
  const escape = (cell: string | number) => {
    const text = String(cell);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return rows.map((row) => row.map(escape).join(",")).join("\n");
}

export function validateEventTiming(startsAt: number, endsAt?: number): string | null {
  if (!Number.isFinite(startsAt)) return "A valid start time is required.";
  if (endsAt !== undefined && (!Number.isFinite(endsAt) || endsAt <= startsAt)) {
    return "End time must be after the start time.";
  }
  return null;
}

export function validateEventCapacity(capacity: number | undefined, going = 0): string | null {
  if (capacity === undefined) return null;
  if (!Number.isSafeInteger(capacity) || capacity < 1) return "Capacity must be a positive whole number, or leave it blank for no limit.";
  if (capacity < going) return `Capacity cannot be lower than the ${going} people already going. Existing RSVPs are kept.`;
  return null;
}

export function duplicateEvent(event: CommunityEvent, id: string, startsAt: number): CommunityEvent {
  const duration = event.endsAt === undefined ? undefined : event.endsAt - event.startsAt;
  return {
    ...event,
    id,
    title: `${event.title} (copy)`,
    startsAt,
    endsAt: duration === undefined ? undefined : startsAt + duration,
    status: "scheduled"
  };
}

export function correctReferralStatus(
  referral: Referral,
  toStatus: ReferralStatus,
  actor: string,
  at: number,
  note: string
): Referral {
  const trimmedNote = note.trim();
  if (!trimmedNote) throw new Error("A correction reason is required.");
  return {
    ...referral,
    status: toStatus,
    closedAt: toStatus === "sent" ? undefined : at,
    adminAudit: [
      ...(referral.adminAudit ?? []),
      { at, actor, fromStatus: referral.status, toStatus, note: trimmedNote }
    ]
  };
}

type BusinessProfilePatch = Pick<
  Business,
  "name" | "category" | "description" | "servicesOffered" | "referralsWanted" | "website" | "address" | "city"
>;

export function updateBusinessProfile(business: Business, patch: BusinessProfilePatch): Business {
  return {
    ...business,
    name: patch.name.trim(),
    category: patch.category.trim(),
    description: patch.description.trim(),
    servicesOffered: patch.servicesOffered.trim(),
    referralsWanted: patch.referralsWanted.trim(),
    website: patch.website.trim(),
    address: patch.address.trim(),
    city: patch.city.trim()
  };
}

export function recordModerationAction(
  post: CommunityPost,
  action: "hidden" | "restored",
  reason: string,
  actor: string,
  at: number
): CommunityPost {
  const trimmedReason = reason.trim();
  if (!trimmedReason) throw new Error("A moderation reason is required.");
  return {
    ...post,
    hidden: action === "hidden",
    moderationReason: action === "hidden" ? trimmedReason : undefined,
    moderationHistory: [
      ...(post.moderationHistory ?? []),
      { at, actor, action, reason: trimmedReason }
    ]
  };
}

// ---------------------------------------------------------------------------
// Admin overview helpers
// ---------------------------------------------------------------------------

export const DAY_MS = 86_400_000;

// The directory has many free-text categories, so roll them up into sectors.
const SECTORS: [string, RegExp][] = [
  ["Real estate & property", /real estate|realtor|property|mortgage|title|apartment/i],
  ["Finance & insurance", /account|bookkeep|tax|financ|insur|loan|funding|wealth|credit|bank|payroll|invest/i],
  ["Marketing & media", /market|media|advertis|design|brand|print|photo|video|web|seo|sign|promot/i],
  ["Health & wellness", /health|medical|dental|chiro|therap|wellness|fitness|care|hearing|derma|pharm|nutrition|massage|counsel/i],
  ["Home & trades", /construct|contract|roof|plumb|electric|hvac|landscap|clean|remodel|paint|floor|pest|restor|garage|window|lawn/i],
  ["Food & hospitality", /restaurant|cater|food|hospitality|hotel|cafe|coffee|bakery|brew|wine|event|venue|banquet/i],
  ["Technology", /\bit\b|tech|software|computer|managed service|cyber|telecom|network/i],
  ["Legal & consulting", /legal|law|attorney|consult|coach|\bhr\b|staffing|training|notary/i],
  ["Retail & auto", /retail|shop|store|auto|\bcar\b|apparel|boutique|dealer|jewel/i],
  ["Nonprofit & community", /non-?profit|community|chamber|church|education|school|foundation|youth/i]
];

export function sectorFor(category: string): string {
  for (const [name, pattern] of SECTORS) if (pattern.test(category)) return name;
  return "Other services";
}

export function countBy<T>(items: T[], key: (item: T) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return counts;
}

export const pct = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * 100));

/** "just now", "3 hours ago", "2 days ago", or a short date past a month. */
export function timeAgo(ts: number | undefined, now: number): string {
  if (!ts) return "";
  const mins = Math.floor((now - ts) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export type AttentionKind = "approval" | "support" | "referral" | "event";
export type AttentionItem = { kind: AttentionKind; id: string; title: string; detail: string; at?: number };

/** Everything an admin should look at today, most urgent first. */
export function attentionItems(input: {
  members: { id: string; name: string; title: string; businessId: string; pending?: boolean }[];
  businessName: (id: string) => string | undefined;
  memberName: (id: string) => string | undefined;
  requests: SupportRequestLike[];
  referrals: Referral[];
  events: CommunityEvent[];
  going: (eventId: string) => number;
  now: number;
}): AttentionItem[] {
  const { now } = input;
  const approvals: AttentionItem[] = input.members
    .filter((m) => m.pending)
    .map((m) => ({ kind: "approval", id: m.id, title: `${m.name} wants to join`, detail: [m.title, input.businessName(m.businessId)].filter(Boolean).join(" · ") }));
  const support: AttentionItem[] = input.requests
    .filter((r) => canonicalSupportStatus(r.status) === "Open")
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))
    .map((r) => ({ kind: "support", id: r.id, title: r.title, detail: [r.category, r.authorId ? input.memberName(r.authorId) : undefined, timeAgo(r.createdAt, now)].filter(Boolean).join(" · "), at: r.createdAt }));
  const referrals: AttentionItem[] = input.referrals
    .filter((r) => isStaleReferral(r, now))
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((r) => ({
      kind: "referral",
      id: r.id,
      title: `${input.memberName(r.giverId) ?? "A member"} → ${input.memberName(r.receiverId) ?? "a member"}`,
      detail: `No answer for ${Math.floor((now - r.createdAt) / DAY_MS)} days`,
      at: r.createdAt
    }));
  const events: AttentionItem[] = input.events
    .filter((e) => e.status !== "canceled" && e.startsAt >= now && e.startsAt - now <= 7 * DAY_MS)
    .sort((a, b) => a.startsAt - b.startsAt)
    .map((e) => {
      const going = input.going(e.id);
      const when = new Date(e.startsAt).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
      return { kind: "event", id: e.id, title: e.title, detail: `${when} · ${going} going${e.capacity ? ` of ${e.capacity}` : ""}`, at: e.startsAt };
    });
  return [...approvals, ...support, ...referrals, ...events];
}

type SupportRequestLike = { id: string; title: string; category: string; status: string; createdAt?: number; authorId?: string };

export const QUICK_REPLIES = [
  "Thanks for reaching out! We're on it and will follow up shortly.",
  "Could you share a bit more detail so we can help?",
  "We've connected you with a member who can help. Watch for their message.",
  "This is all set. Let us know if anything else comes up."
];

export const MODERATION_REASONS = ["Spam or self-promotion", "Off-topic", "Duplicate post", "Not respectful", "Posted by mistake"];

export const ANNOUNCEMENT_TEMPLATES: { label: string; body: string }[] = [
  { label: "Event reminder", body: "Reminder: [EVENT] is this [DAY] at [TIME], [PLACE]. RSVP in the app so we can plan. Bring a friend who'd be a great fit for the club!" },
  { label: "Welcome new members", body: "Please welcome our newest members: [NAMES]. Say hello, and think about who you could introduce them to this week." },
  { label: "Program update", body: "Update: [WHAT'S NEW]. Here's what it means for you: [WHY IT MATTERS]. Questions? Reply here or send a support request." },
  { label: "Deadline", body: "Heads up: [WHAT] is due [DATE]. [HOW TO DO IT]. We're happy to help if you get stuck." }
];

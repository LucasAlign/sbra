// Document Template Library: starter templates with [BLANKS] that are found,
// pre-filled from the member's profile, and filled in from a form.

export type DocTemplate = { id: string; name: string; category: string; summary: string; body: string };
/** body is the finished text; source and values reopen it in the fill-in form. */
export type SavedDoc = { id: string; name: string; body: string; date: string; source?: string; values?: Record<string, string> };

export const DOC_TEMPLATES: DocTemplate[] = [
  {
    id: "nda",
    name: "Mutual NDA",
    category: "Agreements",
    summary: "Both sides keep shared information private while you explore working together.",
    body:
      "MUTUAL NON-DISCLOSURE AGREEMENT\n\nThis Agreement is made on [DATE] between [YOUR BUSINESS] and [OTHER PARTY].\n\n1. Purpose. The parties wish to explore [PURPOSE] and may share confidential information.\n2. Confidential Information. Any non-public business, technical, or financial information shared by either party.\n3. Obligations. Each party will keep the other's confidential information secret and use it only for the Purpose.\n4. Term. These obligations last for [NUMBER OF YEARS] years from the date above.\n\nSigned:\n[YOUR BUSINESS] ______________   [OTHER PARTY] ______________"
  },
  {
    id: "service-agreement",
    name: "Simple Service Agreement",
    category: "Agreements",
    summary: "What you'll do, what it costs, when it's done, and how either side can cancel.",
    body:
      "SERVICE AGREEMENT\n\nBetween [YOUR BUSINESS] (\"Provider\") and [CLIENT] (\"Client\"), dated [DATE].\n\n1. Services. Provider will deliver: [DESCRIBE SERVICES].\n2. Fees. Client will pay [AMOUNT], due [PAYMENT TERMS].\n3. Timeline. Work begins [START DATE] and is expected to finish by [END DATE].\n4. Cancellation. Either party may cancel with [NOTICE DAYS] days' written notice.\n\nSigned:\nProvider ______________   Client ______________"
  },
  {
    id: "proposal",
    name: "Project Proposal",
    category: "Sales",
    summary: "A one-page pitch: the goal, scope, price, timeline and next step.",
    body:
      "PROJECT PROPOSAL\n\nPrepared for [CLIENT] by [YOUR BUSINESS] on [DATE].\n\nOverview\n[CLIENT GOAL AND HOW YOU'LL HELP]\n\nScope of Work\n- [DELIVERABLE 1]\n- [DELIVERABLE 2]\n- [DELIVERABLE 3]\n\nInvestment\n[AMOUNT], [PAYMENT TERMS].\n\nTimeline\n[START DATE] to [END DATE].\n\nNext Steps\nReply to approve and we'll send an agreement to get started.\n\n[YOUR NAME]\n[YOUR EMAIL] · [YOUR PHONE]"
  },
  {
    id: "payment-reminder",
    name: "Friendly Payment Reminder",
    category: "Sales",
    summary: "A polite nudge about an unpaid invoice.",
    body:
      "Hi [CLIENT],\n\nI hope all is well. This is a friendly reminder that invoice [INVOICE NUMBER] for [AMOUNT] was due on [DUE DATE].\n\nIf it's already on its way, thank you, and please ignore this note. If anything about the invoice is unclear, just reply and I'll sort it out.\n\nThanks again for your business.\n\n[YOUR NAME]\n[YOUR BUSINESS] · [YOUR PHONE]"
  },
  {
    id: "onboarding",
    name: "Client Welcome Letter",
    category: "Clients",
    summary: "Welcome a new client and tell them what happens next.",
    body:
      "Dear [CLIENT],\n\nWelcome to [YOUR BUSINESS]. We're glad to be working with you!\n\nHere's what happens next:\n1. [FIRST STEP]\n2. [SECOND STEP]\n3. [THIRD STEP]\n\nYour main point of contact is [YOUR NAME] at [YOUR EMAIL] or [YOUR PHONE]. Please send over [WHAT YOU NEED FROM THEM] when you can.\n\nThanks again for choosing us.\n\nWarmly,\n[YOUR NAME], [YOUR BUSINESS]"
  },
  {
    id: "review-request",
    name: "Review Request",
    category: "Clients",
    summary: "Ask a happy customer for a short online review.",
    body:
      "Hi [CLIENT],\n\nThank you for choosing [YOUR BUSINESS]. It was a pleasure working with you on [PROJECT].\n\nIf you were happy with the work, would you mind leaving a short review? It takes about a minute and helps other local customers find us:\n[REVIEW LINK]\n\nThank you!\n[YOUR NAME]"
  },
  {
    id: "referral-thankyou",
    name: "Referral Thank-You",
    category: "Clients",
    summary: "Thank someone who sent business your way.",
    body:
      "Hi [NAME],\n\nThank you so much for referring [WHO THEY REFERRED] to [YOUR BUSINESS]. Referrals from people I respect mean everything, and I'll take great care of them.\n\nIf there's ever anyone I can introduce you to in our community network, just say the word. I'm always happy to return the favor.\n\nGratefully,\n[YOUR NAME]"
  }
];

const BLANK = /\[([A-Z0-9][A-Z0-9 '’,./&-]*)\]/g;

/** The distinct [BLANKS] in a body, in the order they first appear. */
export function findBlanks(body: string) {
  const seen: string[] = [];
  for (const m of body.matchAll(BLANK)) if (!seen.includes(m[1])) seen.push(m[1]);
  return seen;
}

/** Replace each filled blank; unfilled ones stay as [BLANK]. */
export function fillBlanks(body: string, values: Record<string, string>) {
  return body.replace(BLANK, (whole, key: string) => (values[key]?.trim() ? values[key].trim() : whole));
}

export type ProfileContext = { business?: string; name?: string; email?: string; phone?: string; today?: string };

/** Fill the blanks that the member's profile already answers. */
export function prefill(blanks: string[], ctx: ProfileContext) {
  const out: Record<string, string> = {};
  const date = ctx.today ? new Date(`${ctx.today}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "";
  const map: Record<string, string | undefined> = { "YOUR BUSINESS": ctx.business, "YOUR NAME": ctx.name, "YOUR EMAIL": ctx.email, "YOUR PHONE": ctx.phone, DATE: date };
  for (const b of blanks) if (map[b]) out[b] = map[b]!;
  return out;
}

/** Field label for a blank: "YOUR BUSINESS" → "Your business". */
export const blankLabel = (b: string) => b.charAt(0) + b.slice(1).toLowerCase();

export function searchTemplates(list: DocTemplate[], query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((t) => {
    const hay = `${t.name} ${t.category} ${t.summary} ${t.body}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** Text split into plain parts and still-empty [BLANKS], for highlighting. */
export function splitBlanks(text: string): Array<{ text: string; blank: boolean }> {
  const out: Array<{ text: string; blank: boolean }> = [];
  let last = 0;
  for (const m of text.matchAll(BLANK)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index), blank: false });
    out.push({ text: m[0], blank: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), blank: false });
  return out;
}

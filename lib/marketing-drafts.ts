// Ready-to-edit marketing copy from a few inputs. Template-based: no network calls, works offline.

export type ContentKind = "social" | "email" | "promo" | "event" | "referral" | "review";
export type ContentTone = "friendly" | "professional" | "bold";
export type ContentAction = "call" | "message" | "website" | "book" | "visit";

export const contentKinds: { key: ContentKind; label: string; hint: string }[] = [
  { key: "social", label: "Social post", hint: "Facebook, Instagram or LinkedIn" },
  { key: "email", label: "Email", hint: "A short note to customers" },
  { key: "promo", label: "Offer", hint: "A sale, discount or deal" },
  { key: "event", label: "Event invite", hint: "Open house, workshop, mingle" },
  { key: "referral", label: "Referral ask", hint: "Ask your network for intros" },
  { key: "review", label: "Review request", hint: "Ask a happy customer for a review" }
];

export const contentTones: { key: ContentTone; label: string }[] = [
  { key: "friendly", label: "Friendly" },
  { key: "professional", label: "Professional" },
  { key: "bold", label: "Bold" }
];

export const contentActions: { key: ContentAction; label: string }[] = [
  { key: "call", label: "Call us" },
  { key: "message", label: "Message us" },
  { key: "website", label: "Visit our website" },
  { key: "book", label: "Book online" },
  { key: "visit", label: "Stop by" }
];

export type DraftInput = {
  kind: ContentKind;
  tone: ContentTone;
  business: string;
  topic: string;
  details?: string;
  action?: ContentAction;
  phone?: string;
  website?: string;
  city?: string;
};

const clean = (s?: string) => (s ?? "").trim().replace(/\s+/g, " ");
const sentence = (s: string) => (s && !/[.!?]$/.test(s) ? `${s}.` : s);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "Hearing Aids" reads as "hearing aids" mid-sentence; acronyms and names like "QuickBooks" stay as typed. */
export const sentenceCase = (s: string) => s.replace(/\b([A-Z])([a-z]+)\b/g, (_, a: string, b: string) => a.toLowerCase() + b);

/** The call to action, with the phone number or website when there is one. */
export function callToAction(action: ContentAction | undefined, tone: ContentTone, phone?: string, website?: string) {
  const p = clean(phone);
  const w = clean(website).replace(/^https?:\/\//, "").replace(/\/$/, "");
  const lines: Record<ContentAction, Record<ContentTone, string>> = {
    call: { friendly: `Give us a call${p ? ` at ${p}` : ""}, we'd love to help.`, professional: `Call${p ? ` ${p}` : " us"} to get started.`, bold: `Call${p ? ` ${p}` : " us"} today.` },
    message: { friendly: "Send us a message, we're happy to help.", professional: "Send us a message to learn more.", bold: "Message us now." },
    website: { friendly: `Take a look at ${w || "our website"} and say hello.`, professional: `Learn more at ${w || "our website"}.`, bold: `Go to ${w || "our website"} now.` },
    book: { friendly: `Book a time${w ? ` at ${w}` : " online"}, it only takes a minute.`, professional: `Book an appointment${w ? ` at ${w}` : " online"}.`, bold: `Book${w ? ` at ${w}` : " online"} before spots fill up.` },
    visit: { friendly: "Stop by and see us, we'd love to meet you.", professional: "Visit us during business hours.", bold: "Come see us this week." }
  };
  return lines[action ?? "message"][tone];
}

/** Two or three local hashtags from the topic and town. */
export function hashtags(topic: string, city?: string) {
  const tag = (s: string) => s.replace(/[^a-z0-9 ]/gi, " ").trim().split(/\s+/).filter(Boolean).slice(0, 3).map(cap).join("");
  const out = [tag(topic), city ? tag(city) : "", "ShopLocal", "BerksCounty"].filter((t) => t && t.length <= 24);
  return [...new Set(out)].slice(0, 3).map((t) => `#${t}`).join(" ");
}

export function buildDrafts(input: DraftInput): string[] {
  const b = clean(input.business) || "our business";
  const t = sentenceCase(clean(input.topic)) || "what we do";
  const d = sentence(clean(input.details));
  const tone = input.tone;
  const cta = callToAction(input.action, tone, input.phone, input.website);
  const tags = hashtags(t, input.city);
  const local = clean(input.city) ? ` in ${clean(input.city)}` : "";
  const join = (...parts: string[]) => parts.filter(Boolean).join(" ").replace(/ \n/g, "\n");
  const pick = <T,>(by: Record<ContentTone, T>) => by[tone];

  switch (input.kind) {
    case "social":
      return [
        join(pick({ friendly: `Looking for help with ${t}${local}? That's what we love doing at ${b}.`, professional: `${b} helps local businesses and families with ${t}${local}.`, bold: `${cap(t)} done right. No shortcuts. That's ${b}.` }), d, cta, `\n\n${tags}`),
        join(pick({ friendly: `Quick tip from the ${b} team:`, professional: `A practical tip from ${b}:`, bold: "Here's what most people get wrong:" }), `the earlier you plan for ${t}, the less it costs you later.`, d, pick({ friendly: "Questions? We're always happy to talk.", professional: "We're glad to answer questions.", bold: "Don't wait until it's urgent." }), cta),
        join(pick({ friendly: `Thank you, neighbors! Every week we get to help people${local} with ${t}, and we don't take that for granted.`, professional: `Our team at ${b} is proud to serve clients${local} with ${t}.`, bold: `Our customers${local} trust ${b} with ${t}. Here's why.` }), d, cta)
      ];
    case "email":
      return [
        `Subject: ${pick({ friendly: `A quick hello from ${b}`, professional: `How ${b} can help with ${t}`, bold: `Don't put off ${t}` })}\n\n${pick({ friendly: "Hi there,", professional: "Hello,", bold: "Hi," })}\n\n${join(pick({ friendly: `We wanted to check in and let you know we're here if you need help with ${t}.`, professional: `I'm reaching out to share how ${b} supports clients with ${t}.`, bold: `If ${t} has been on your list, now is the time.` }), d)}\n\n${cta}\n\n${pick({ friendly: "Talk soon,", professional: "Best regards,", bold: "Thanks," })}\n${b}`,
        `Subject: ${pick({ friendly: `Something new at ${b}`, professional: `An update from ${b}`, bold: `News from ${b}` })}\n\n${pick({ friendly: "Hi friend,", professional: "Hello,", bold: "Hi," })}\n\n${join(`Many of our customers come to us for ${t}, and they tell us it's one less thing to worry about.`, d, pick({ friendly: "If that sounds good to you, just hit reply.", professional: "If this would be useful to you, reply to this email and we'll find a time.", bold: "Reply to this email and we'll take care of it." }))}\n\n${pick({ friendly: "Warmly,", professional: "Sincerely,", bold: "Talk soon," })}\n${b}`
      ];
    case "promo":
      return [
        join(pick({ friendly: `Good news from ${b}!`, professional: `A limited-time offer from ${b}:`, bold: `This won't last.` }), d || `Ask about our ${t} special this month.`, cta, `\n\n${tags}`),
        join(pick({ friendly: `Treat yourself to ${t} at ${b}.`, professional: `Now is a good time to take care of ${t}.`, bold: `${cap(t)}. Best price of the season.` }), d, pick({ friendly: "Mention this post when you reach out.", professional: "Mention this offer when you contact us.", bold: "Mention this post. Limited spots." }), cta),
        join(`${b} ${pick({ friendly: "has a little something for you", professional: "is offering a special", bold: "is running a deal" })} on ${t}.`, d, cta)
      ];
    case "event":
      return [
        join(pick({ friendly: `You're invited! Join ${b} for an afternoon all about ${t}.`, professional: `${b} invites you to an event on ${t}.`, bold: `Mark your calendar: ${b} is hosting an event on ${t}.` }), d || "Date, time and place to come.", pick({ friendly: "Bring a friend, there'll be snacks.", professional: "Space is limited, so please RSVP.", bold: "Seats are limited. RSVP now." }), cta),
        join(pick({ friendly: `Come hang out with us${local}!`, professional: `Please join us${local}.`, bold: `Don't miss this${local}.` }), `We'll talk ${t}, answer your questions and introduce you to other business owners.`, d, cta, `\n\n${tags}`)
      ];
    case "referral":
      return [
        join(pick({ friendly: "A quick favor to ask my network:", professional: "A request for my business network:", bold: "Who do you know?" }), `if you know someone who needs help with ${t}, I'd be grateful for an introduction to ${b}.`, d, pick({ friendly: "I'll take great care of them, and I'm always happy to return the favor.", professional: "I'll make sure they're well looked after, and I'm glad to return the favor.", bold: "I'll take care of them. And I'll send business your way too." })),
        join(pick({ friendly: "The best compliment we can get is a referral.", professional: "Most of our new clients come from referrals.", bold: "Referrals built this business." }), `If ${b} has helped you with ${t}, sending a friend our way means a lot.`, d, pick({ friendly: "Thank you for thinking of us!", professional: "Thank you for your trust.", bold: "Thank you." }))
      ];
    case "review":
      return [
        `${pick({ friendly: "Hi! Thanks so much for choosing", professional: "Thank you for choosing", bold: "Thanks for choosing" })} ${b}. ${pick({ friendly: `If you were happy with your ${t}, would you mind leaving us a quick review? It really helps a small business like ours.`, professional: `If you were satisfied with our ${t}, we'd appreciate a short review. It helps other customers find us.`, bold: `Happy with your ${t}? A 30-second review would mean a lot.` })}${d ? ` ${d}` : ""}${input.website ? ` ${clean(input.website)}` : ""}`,
        `${pick({ friendly: "Quick question:", professional: "One request:", bold: "One favor:" })} ${pick({ friendly: `how did we do on your ${t}? If you have a minute, a review would make our day.`, professional: `if you have a moment, please share a review of your ${t} experience with ${b}.`, bold: `tell people about your ${t} with ${b}. Leave us a review.` })} ${pick({ friendly: "Thank you!", professional: "Thank you for your time.", bold: "Thanks!" })}`
      ];
    default:
      return [];
  }
}

/** Character limits worth knowing for each place a post might go. */
export function lengthNote(text: string) {
  const n = text.length;
  if (n <= 280) return `${n} characters · fits on X`;
  if (n <= 500) return `${n} characters · good for Facebook and LinkedIn`;
  return `${n} characters`;
}

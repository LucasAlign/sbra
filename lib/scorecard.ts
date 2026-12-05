// Business Health Scorecard: 12 statements in four areas, scored 1 to 5.

export type ScoreSection = { key: string; label: string; tip: string; tools: Array<{ id: string; label: string }>; items: string[] };
export type ScoreSnapshot = { id: string; date: string; overall: number; sections: { key: string; label: string; pct: number }[] };
export type ScoreAnswers = Record<string, number>;

export const SCORE_SECTIONS: ScoreSection[] = [
  {
    key: "marketing",
    label: "Marketing & Brand",
    tip: "Pick one channel and show up consistently for 90 days. Ask happy clients for a review, or for a Pitch spotlight at the next Mingle.",
    tools: [{ id: "marketing-content", label: "Write a post" }, { id: "goal-kpi", label: "Set a reviews goal" }],
    items: [
      "We have a clear, repeatable way to attract new customers.",
      "Our brand and message are consistent across our website and socials.",
      "We know which marketing brings the best return."
    ]
  },
  {
    key: "finance",
    label: "Finances & Cash",
    tip: "Build a simple 90-day cash forecast and review it monthly. Know your break-even number cold.",
    tools: [{ id: "pricing-margin", label: "Check your prices" }, { id: "loan-cashflow", label: "Check your cash flow" }],
    items: [
      "We track revenue, expenses, and profit every month.",
      "We have enough cash reserve to handle a slow month.",
      "Our pricing reliably covers costs and leaves healthy margin."
    ]
  },
  {
    key: "sales",
    label: "Sales & Referrals",
    tip: "Give referrals first: the club rewards givers. Set a weekly target for referrals given and follow-ups made.",
    tools: [{ id: "networking-crm", label: "Open your customer list" }, { id: "invoice-quote", label: "Send a quote" }],
    items: [
      "We have a dependable pipeline of new leads.",
      "We follow up on every lead and referral promptly.",
      "We actively give and receive referrals through our community."
    ]
  },
  {
    key: "operations",
    label: "Operations & Team",
    tip: "Write down your top three recurring tasks so the business can run without you in the room.",
    tools: [{ id: "doc-templates", label: "Browse templates" }, { id: "tax-calendar", label: "See tax deadlines" }],
    items: [
      "Our core processes are documented, not just in our heads.",
      "The business can run for a few days without the owner.",
      "We have the right tools and people for current demand."
    ]
  }
];

export const RATING_LABELS = ["Not at all", "Rarely", "Somewhat", "Mostly", "Completely"];

export const answerKey = (section: string, index: number) => `${section}-${index}`;

export function scoreAnswers(answers: ScoreAnswers) {
  const sections = SCORE_SECTIONS.map((section) => {
    const values = section.items.map((_, i) => answers[answerKey(section.key, i)]).filter((v): v is number => typeof v === "number" && v >= 1 && v <= 5);
    // Same scale as earlier saved check-ups: the average rating out of 5, as a percentage.
    const pct = values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length / 5) * 100) : null;
    return { ...section, answered: values.length, pct };
  });
  const scored = sections.filter((s) => s.pct !== null);
  const answered = sections.reduce((n, s) => n + s.answered, 0);
  const total = SCORE_SECTIONS.reduce((n, s) => n + s.items.length, 0);
  const overall = scored.length ? Math.round(scored.reduce((sum, s) => sum + (s.pct ?? 0), 0) / scored.length) : null;
  const weakest = scored.length ? [...scored].sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0))[0] : null;
  const strongest = scored.length > 1 ? [...scored].sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0))[0] : null;
  return { sections, overall, answered, total, weakest, strongest };
}

export function scoreBand(overall: number) {
  if (overall >= 80) return { label: "Thriving", tone: "green" as const };
  if (overall >= 60) return { label: "Solid, with room to grow", tone: "blue" as const };
  if (overall >= 40) return { label: "Needs attention", tone: "amber" as const };
  return { label: "At risk", tone: "red" as const };
}

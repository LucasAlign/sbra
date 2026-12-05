// Grant & Local Resource Finder: a starter list of Berks, PA and federal programs,
// matched to what a business needs, and an application tracker.

export type ResourceType = "Grant" | "Loan" | "Program" | "Mentorship";
export type Need = "start" | "funding" | "advice" | "grow" | "community";
export type Resource = { name: string; org: string; type: ResourceType; detail: string; url: string; needs: Need[]; free?: boolean; amount?: string; area: "Berks" | "PA" | "National" };

export const NEED_LABEL: Record<Need, string> = {
  start: "Starting up",
  funding: "Money",
  advice: "Free advice",
  grow: "Growing",
  community: "Local network"
};

export const RESOURCES: Resource[] = [
  { name: "Berks LaunchBox", org: "Penn State Berks", type: "Program", detail: "Free coworking, mentorship, and startup support for Berks County entrepreneurs.", url: "https://launchbox.psu.edu/", needs: ["start", "advice", "community"], free: true, area: "Berks" },
  { name: "Kutztown University SBDC", org: "PA SBDC network", type: "Mentorship", detail: "No-cost, confidential consulting and training for small businesses, including help preparing loan applications.", url: "https://www.kutztownsbdc.org/", needs: ["start", "advice", "grow", "funding"], free: true, area: "Berks" },
  { name: "SCORE Northeastern PA", org: "SCORE / SBA", type: "Mentorship", detail: "Free volunteer business mentoring and workshops.", url: "https://www.score.org/", needs: ["start", "advice"], free: true, area: "PA" },
  { name: "SBA 7(a) Loan", org: "U.S. Small Business Administration", type: "Loan", detail: "Flexible, government-backed loans for working capital, equipment, and expansion.", url: "https://www.sba.gov/funding-programs/loans/7a-loans", needs: ["funding", "grow"], amount: "Up to $5 million", area: "National" },
  { name: "SBA Microloan", org: "U.S. Small Business Administration", type: "Loan", detail: "Smaller loans for startups and small businesses through local nonprofit lenders.", url: "https://www.sba.gov/funding-programs/loans/microloans", needs: ["funding", "start"], amount: "Up to $50,000", area: "National" },
  { name: "Berks County Community Foundation", org: "Berks County Community Foundation", type: "Grant", detail: "Local grant programs supporting community and economic development.", url: "https://bccf.org/", needs: ["funding", "community"], area: "Berks" },
  { name: "Greater Reading Chamber Alliance", org: "GRCA", type: "Program", detail: "Business resources, advocacy, and economic-development programs for Greater Reading.", url: "https://greaterreading.org/", needs: ["community", "grow"], area: "Berks" },
  { name: "PA DCED Funding & Programs", org: "PA Dept. of Community & Economic Development", type: "Grant", detail: "State grants, loans, and tax credits for Pennsylvania businesses.", url: "https://dced.pa.gov/programs-funding/", needs: ["funding", "grow"], area: "PA" }
];

export type GrantStatus = "none" | "interested" | "applied" | "awarded" | "declined";
export type GrantTrack = { status: GrantStatus; note: string; due?: string };
export const GRANT_STATUS_LABEL: Record<GrantStatus, string> = { none: "Not tracked", interested: "Interested", applied: "Applied", awarded: "Awarded", declined: "Declined" };
export const GRANT_STATUSES: GrantStatus[] = ["none", "interested", "applied", "awarded", "declined"];

const SYNONYMS: Record<string, string[]> = {
  money: ["funding", "loan", "grant", "capital"],
  cash: ["funding", "loan", "grant"],
  borrow: ["loan"],
  mentor: ["advice", "mentorship", "consulting"],
  help: ["advice", "mentorship"],
  startup: ["start", "startup"],
  expand: ["grow", "expansion"],
  equipment: ["grow", "equipment", "loan"],
  free: ["free"]
};

/** Search and rank: every word must match somewhere (synonyms count); names weigh most. */
export function searchResources(list: Resource[], query: string, needs: Need[] = []) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return list
    .map((r) => {
      const hay = `${r.name} ${r.org} ${r.detail} ${r.type} ${r.area} ${r.needs.join(" ")} ${r.needs.map((n) => NEED_LABEL[n]).join(" ")} ${r.free ? "free no-cost" : ""}`.toLowerCase();
      let score = 0;
      for (const w of words) {
        const forms = [w, ...(SYNONYMS[w] ?? [])];
        if (forms.some((f) => r.name.toLowerCase().includes(f))) score += 3;
        else if (forms.some((f) => hay.includes(f))) score += 1;
        else return null;
      }
      const needHits = needs.filter((n) => r.needs.includes(n)).length;
      if (needs.length && !needHits) return null;
      return { r, score: score + needHits * 2 + (r.area === "Berks" ? 0.5 : 0) };
    })
    .filter((x): x is { r: Resource; score: number } => x !== null)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.r);
}

export function normalizeTracking(raw: Record<string, Partial<GrantTrack>> | null | undefined): Record<string, GrantTrack> {
  const out: Record<string, GrantTrack> = {};
  for (const [k, v] of Object.entries(raw ?? {})) {
    const status = GRANT_STATUSES.includes(v?.status as GrantStatus) ? (v!.status as GrantStatus) : "none";
    out[k] = { status, note: v?.note ?? "", ...(v?.due ? { due: v.due } : {}) };
  }
  return out;
}

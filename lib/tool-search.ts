import { stem, words } from "./directory-search";

// The words people use for the job, not the tool's name ("bill a client" → Invoice & Quote Generator).
export const TOOL_KEYWORDS: Record<string, string> = {
  "referral-roi": "referral referrals points leaderboard won roi score",
  "invoice-quote": "invoice invoices bill billing quote estimate receipt client payment paid",
  "pricing-margin": "price pricing margin markup profit cost charge how much product rate",
  "loan-cashflow": "loan loans cash flow runway forecast financing payment borrow debt budget money bank",
  "marketing-content": "marketing post posts social media email newsletter promo ad ads facebook instagram linkedin copy content write caption",
  "networking-crm": "crm contacts contact follow up followup leads lead pipeline customers clients people networking relationships tasks opportunities",
  "health-scorecard": "health checkup check up score assessment review audit how am i doing",
  "goal-kpi": "goal goals kpi kpis target targets metrics track tracking progress okr",
  "doc-templates": "template templates contract contracts nda proposal agreement document documents forms letter",
  "breakeven-onepager": "break even breakeven one pager cheat sheet printable margin numbers",
  "tax-calendar": "tax taxes irs deadline deadlines compliance calendar due dates filing quarterly sales tax payroll",
  "grant-finder": "grant grants funding free money resources local help sba loan program"
};

export type SearchableTool = { id: string; name: string; tagline: string; description: string };

const FILLER = new Set("a an and the to of for in on my our your i me need want how do can with help some much should what is it are does am get".split(" "));

/** Every meaningful word must match the tool's name, tagline, description or everyday words. Best matches first. */
export function searchTools<T extends SearchableTool>(tools: T[], query: string): T[] {
  const all = words(query);
  const terms = all.filter((w) => !FILLER.has(w));
  const list = terms.length ? terms : all;
  if (!list.length) return tools;
  return tools
    .map((tool) => {
      const fields: Array<[string[], number]> = [
        [words(tool.name), 3],
        [words(`${tool.tagline} ${TOOL_KEYWORDS[tool.id] ?? ""}`), 2],
        [words(tool.description), 1]
      ];
      let score = 0;
      for (const term of list) {
        const s = stem(term);
        let best = 0;
        for (const [ws, weight] of fields) {
          for (const w of ws) {
            if (w === term || stem(w) === s) best = Math.max(best, weight);
            else if (term.length >= 3 && w.startsWith(term)) best = Math.max(best, weight * 0.7);
          }
        }
        if (!best) return { tool, score: 0 };
        score += best;
      }
      return { tool, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.tool);
}

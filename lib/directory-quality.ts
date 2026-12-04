import type { Business } from "./types";

// Replace only recognized stale imported copy; keep administrator-written edits.
const corrections = [
  {
    "name": "FXV Digital Design",
    "before": "At First Financial Group®, we know that financial success is the result of discipline, hard work, and smart, informed decision-making. To build and maintain an effective financial strategy, it’s important to seek out the right people who look to understand what is important to you, guide you, and provide long-term support as you move through the various stages of your financial life.",
    "after": "Digital marketing, web design, and website hosting services for small businesses."
  },
  {
    "name": "GKS Brown Realty",
    "before": "Our firm provides access to some of the best financial minds in the business, with strong risk-management skills, and a full array of products and services. I will work with you to identify the right strategies to achieve and protect your goals and your dreams.",
    "after": "Real estate services for buyers, sellers, and property owners in Berks County."
  },
  {
    "name": "Golden Rule Remodeling",
    "before": "Helping to … Optimize your wealth. Achieve your goals. Protect your dreams. Contact me today to discuss turning your dreams into realities.",
    "after": "Residential remodeling and home improvement services in Berks County."
  },
  {
    "name": "Good Life Companies",
    "before": "Disclosure Info",
    "after": "Good Life Companies is listed in the SBRA directory under Financial Services. Contact the business for service details."
  },
  {
    "name": "New Life to Live LLC",
    "before": "NASA-backed, FDA-cleared Air and Surface sanitation and purification devices for continuous, 24/7 decontamination for all inhabited spaces in the commercial and residential markets.",
    "after": "Functional nutrition coaching for individuals seeking practical support for healthier living."
  }
];

export function repairDirectoryBusiness(business: Business): Business {
  const correction = corrections.find((item) => item.name === business.name && item.before === business.description);
  const clean = (value: string) => value.replace(/Comertial/g, "Commercial").replace(/Manages Service Security Provider/g, "Managed Service Security Provider").replace(/covenient/g, "convenient");
  return { ...business, description: clean(correction?.after ?? business.description), category: clean(business.category), servicesOffered: clean(business.servicesOffered) };
}

// Every member's free-text category maps to one of these industries, so the
// directory filter stays short and nobody is left uncategorized. Patterns are
// tried in order (specific before general) against the imported category.
// Unknown categories (other networks, other languages) pass through unchanged.
const INDUSTRIES: { name: string; match: RegExp; keywords: string }[] = [
  { name: "Accounting & tax", match: /\b(accounting|accountants?|cpa|bookkeeping|tax)\b/i, keywords: "accountant cpa bookkeeper bookkeeping taxes tax prep payroll" },
  { name: "Banking & credit unions", match: /\b(bank|banking|credit union)\b|\bfinancial credit union\b/i, keywords: "bank banking credit union loans checking savings mortgage" },
  { name: "Insurance", match: /\binsurance\b/i, keywords: "insurance health life auto home business benefits medicare agent broker" },
  { name: "Financial services & funding", match: /\b(financial|funding|loans?|investments?|wealth)\b/i, keywords: "financial advisor planner planning retirement investments wealth funding loans capital" },
  { name: "Legal & notary", match: /\b(attorney|legal|law|notary)\b/i, keywords: "lawyer attorney legal law notary contracts estate" },
  { name: "Health & wellness", match: /\b(chiropract\w*|hearing|dermatology|massage|nutrition|salon|spa|medical|dental|therapy|fitness)\b/i, keywords: "health wellness doctor chiropractor chiro hearing aids audiology skin dermatologist massage nutrition salon spa hair" },
  { name: "Senior & home care", match: /\b(senior|seniors|home care|elder\w*|downsizing)\b/i, keywords: "senior seniors elder care home care assisted living moving downsizing" },
  { name: "Cleaning & restoration", match: /\b(janitorial|cleaning|mold|restoration)\b/i, keywords: "cleaning cleaners janitor janitorial office cleaning commercial cleaning mold restoration" },
  { name: "Home & building services", match: /\b(electrical|hvac|plumbing|heating|cooling|lawn|landscap\w*|remodel\w*|roofing|construction|decks?|pest|refinishing|security systems?|contracting)\b/i, keywords: "contractor home building electrician electric hvac heating cooling air conditioning plumber plumbing lawn landscaping remodel remodeling renovation roof roofer roofing deck decks construction pest exterminator refinishing alarm security cameras" },
  { name: "IT & cybersecurity", match: /\b(it|managed service|cyber\w*|technology|computer)\b/i, keywords: "it tech technology computer computers network cybersecurity cyber security managed services msp support" },
  { name: "Printing, signs & promo", match: /\b(sign|signs|signage|printing|print shop|promotional|apparel)\b/i, keywords: "sign signs signage banners banner vehicle wraps printing printer print business cards promotional promo items apparel shirts embroidery screen printing" },
  { name: "Marketing, media & design", match: /\b(marketing|advertising|media|design|podcasts?|photography|video)\b/i, keywords: "marketing advertising ads seo social media website web design websites designer graphic design branding photographer photography video podcast media" },
  { name: "Business coaching & consulting", match: /\b(coaching|consulting|consultants?|training|advisory|hr|human resources|service)\b/i, keywords: "coach coaching consultant consulting strategy training leadership hr human resources mentoring eos" },
  { name: "Food & dining", match: /\b(restaurant|cafe|café|coffee|cuisine|seafood|catering|bakery)\b/i, keywords: "food restaurant restaurants dining eat lunch breakfast dinner cafe coffee catering seafood ramen" },
  { name: "Hospitality, travel & events", match: /\b(hospitality|hotel|entertainment|travel|events?)\b/i, keywords: "hotel hotels lodging rooms hospitality travel tourism entertainment events venue sports" },
  { name: "Real estate", match: /\b(real estate|realty|realtor)\b/i, keywords: "real estate realtor realty agent homes houses property buy sell" },
  { name: "Automotive & transportation", match: /\b(tires?|auto\w*|cdl|trucking|transport\w*)\b/i, keywords: "auto automotive car cars tires tire shop cdl trucking driver training transportation" },
  { name: "Nonprofits & education", match: /\b(non ?profit|nonprofits?|school|academy|education)\b/i, keywords: "nonprofit non-profit charity school education academy students" }
];

// Order matters for a few overlaps, so check the specific cases first.
const PRIORITY: [RegExp, string][] = [
  [/\bhome care\b/i, "Senior & home care"],
  [/\bnutrition coaching\b/i, "Health & wellness"],
  [/\binsurance and human resources\b/i, "Insurance"],
  [/\bnon ?profit\b/i, "Nonprofits & education"],
  [/\bmarketing consulting\b/i, "Marketing, media & design"],
  [/\bbusiness data consulting\b/i, "Business coaching & consulting"],
  [/\bcdl training\b/i, "Automotive & transportation"],
  [/\bbusiness training\b/i, "Business coaching & consulting"],
  [/\bsmall business funding\b/i, "Financial services & funding"],
  [/\bmanaged service security\b/i, "IT & cybersecurity"],
  [/\bsecurity systems?\b/i, "Home & building services"],
  [/\bapparel decoration\b/i, "Printing, signs & promo"],
  [/\bcreative print and web design\b/i, "Marketing, media & design"],
  [/\bsurface refinishing\b/i, "Home & building services"],
  [/\b(retail seafood|seafood market)\b/i, "Food & dining"],
  [/^service$/i, "Business coaching & consulting"]
];

export const DIRECTORY_INDUSTRIES = INDUSTRIES.map((industry) => industry.name);

export function directoryCategory(category: string): string {
  const value = category.trim().replace(/Comertial/g, "Commercial");
  const priority = PRIORITY.find(([pattern]) => pattern.test(value));
  if (priority) return priority[1];
  if (DIRECTORY_INDUSTRIES.includes(value)) return value;
  return INDUSTRIES.find((industry) => industry.match.test(value))?.name ?? value;
}

/** Extra words a member might type when looking for this kind of business. */
export function directoryKeywords(category: string): string {
  const industry = directoryCategory(category);
  const found = INDUSTRIES.find((entry) => entry.name === industry);
  return found ? `${industry} ${found.keywords}` : industry;
}

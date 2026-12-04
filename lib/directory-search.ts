import type { Business, Member } from "./types";
import { directoryCategory, directoryKeywords } from "./directory-quality";

// Directory search that behaves the way people type:
//  - plurals and word forms match ("signs" → Sign, "plumbers" → Plumbing)
//  - small typos are forgiven ("plumer", "insurence")
//  - everyday requests work ("I need someone to fix my roof")
//  - people are found by name, not just businesses
//  - results are ranked: a name match beats a word buried in a description
//  - when nothing matches every word, the closest matches are shown instead of nothing

const STOP_WORDS = new Set(
  ("a an and any are be best can could do does for find from get good got have help i in is it looking look me my " +
    "near need needs of on or our please recommend some someone somebody that the their there this to us want wants " +
    "we who with you your fix fixed fixing repair repairs repaired broken install installed company companies business businesses local nearby person people guy gal pro professional")
    .split(" ")
);

// Everyday verbs that point to a kind of business.
const INTENTS: Record<string, string> = {
  leak: "plumbing", leaking: "plumbing", clog: "plumbing",
  sell: "real estate", buy: "real estate", house: "real estate", home: "home", eat: "restaurant", lunch: "restaurant",
  dinner: "restaurant", breakfast: "restaurant", stay: "hotel", taxes: "tax", lawyer: "attorney", sue: "attorney",
  website: "web design", logo: "design", ads: "marketing", hire: "hr", payroll: "hr", hiring: "hr", computer: "it",
  wifi: "it", hacked: "cybersecurity", banner: "signs", shirts: "apparel", tshirts: "apparel", bugs: "pest",
  mice: "pest", termites: "pest", mold: "mold", ac: "hvac", furnace: "hvac", heat: "heating", lights: "electrical",
  wiring: "electrical", outlet: "electrical", grass: "lawn", mow: "lawn", mowing: "lawn", photos: "photography",
  headshots: "photography", notarize: "notary", loan: "loans", invest: "investments", retire: "retirement",
  retirement: "retirement", parents: "senior", mom: "senior", dad: "senior", elderly: "senior", massage: "massage",
  back: "chiropractor", skin: "dermatology", hearing: "hearing", hair: "salon", tires: "tire", car: "auto",
  truck: "cdl", clean: "cleaning", office: "cleaning", podcast: "podcast", coach: "coaching", mentor: "coaching",
  accountant: "accounting", accountants: "accounting", cpa: "accounting", bookkeeper: "accounting", bookkeeping: "accounting",
  coffee: "cafe", sink: "plumbing", toilet: "plumbing", drain: "plumbing", water: "plumbing", roof: "roofing",
  attorney: "legal", attorneys: "legal", legal: "attorney", doctor: "medical", physician: "medical", hotel: "hospitality",
  motel: "hospitality", lodging: "hospitality", cleaner: "cleaning", cleaners: "cleaning", janitor: "janitorial"
};

export function normalize(text: string) {
  return text.toLocaleLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function words(text: string) {
  return normalize(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

export function stem(word: string) {
  return word
    .replace(/ies$/, "y")
    .replace(/(ss|x|ch|sh)es$/, "$1")
    .replace(/([^s])s$/, "$1")
    .replace(/(?:ing|ers?|ist|ists)$/, "");
}

/** Edit distance, giving up early once it is past `max`. */
function within(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const transposed = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? prev[j - 2] + 1 : Infinity;
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost, transposed);
      best = Math.min(best, row[j]);
    }
    if (best > max) return false;
    prev = row;
  }
  return prev[b.length] <= max;
}

type Field = { weight: number; words: string[]; stems: string[] };

function field(text: string, weight: number): Field {
  const list = words(text);
  return { weight, words: list, stems: list.map(stem) };
}

/** As typed: 1 same word or word form, 0.8 starts a word, 0 otherwise. */
function direct(token: string, f: Field) {
  const s = stem(token);
  let best = 0;
  for (let i = 0; i < f.words.length; i++) {
    if (f.words[i] === token || f.stems[i] === s) return 1;
    if (token.length >= 3 && (f.words[i].startsWith(token) || (s.length >= 4 && f.stems[i].startsWith(s)))) best = 0.8;
  }
  return best;
}

/** Close spelling: 0.6 when one or two letters are off, 0 otherwise. */
function fuzzy(token: string, f: Field) {
  if (token.length < 5) return 0;
  const allowed = token.length >= 8 ? 2 : 1;
  return f.words.some((w) => w.length >= 4 && within(token, w, allowed)) ? 0.6 : 0;
}

export type DirectorySearch = {
  results: Business[];
  /** Every searched word matched these results. */
  exact: boolean;
  /** The words that were searched for, after dropping filler words. */
  terms: string[];
  /** Words that matched no member at all, so they were left out. */
  ignored: string[];
  /** Words matched only by a close spelling. */
  corrected: string[];
};

export function searchDirectory(
  businesses: Business[],
  query: string,
  membersOf: (business: Business) => Member[] = () => []
): DirectorySearch {
  // "IT" is also an everyday filler word, so only treat it as tech when it reads that way.
  const forced: string[] = [];
  const asTech = () => { forced.push("it"); return " "; };
  const cleaned = query
    .replace(/\b(?:it|tech|computer)\s+(?:support|services?|help|company|guy|person|provider)\b/gi, asTech)
    .replace(/\bmanaged\s+it\b/gi, asTech)
    .replace(/\bIT\b/g, asTech);
  const raw = [...words(cleaned), ...forced];
  if (!raw.length) return { results: businesses, exact: true, terms: [], ignored: [], corrected: [] };
  const meaningful = raw.filter((w) => !STOP_WORDS.has(w) || forced.includes(w));
  const terms = meaningful.length ? meaningful : raw;
  const phrase = normalize(query).trim();

  const indexed = businesses.map((business) => {
    const team = membersOf(business);
    return {
      business,
      // what the member wrote about themselves, most telling first
      own: [
        field(business.name, 10),
        field(team.map((m) => m.name).join(" "), 8),
        field(`${business.category} ${directoryCategory(business.category)}`, 6),
        field(business.servicesOffered, 4),
        field(`${business.description} ${business.referralsWanted} ${team.map((m) => m.title).join(" ")}`, 1.5),
        field(business.city, 1)
      ],
      // everyday words for the member's industry, used only when nothing matches directly
      related: field(directoryKeywords(business.category), 3)
    };
  });

  const best = (fields: Field[], test: (t: string, f: Field) => number, tokens: string[]) =>
    Math.max(0, ...tokens.flatMap((t) => fields.map((f) => test(t, f) * f.weight)));

  const corrected: string[] = [];
  const perTerm = terms.map((term) => {
    const intent = INTENTS[term] ? words(INTENTS[term]) : [];
    // 1. the word (or what an everyday word implies) in the member's own listing
    let scores = indexed.map((b) => Math.max(best(b.own, direct, [term]), intent.length ? Math.min(...intent.map((w) => best(b.own.slice(2), direct, [w]))) * 0.9 : 0));
    // 2. otherwise everyday words for the industry ("plumber" → plumbing, "lawyer" → legal)
    if (!scores.some((v) => v > 0)) scores = indexed.map((b) => best([b.related], direct, [term, ...intent]));
    // 3. otherwise a close spelling, for typos
    if (!scores.some((v) => v > 0)) {
      scores = indexed.map((b) => best([...b.own, b.related], fuzzy, [term]));
      if (scores.some((v) => v > 0)) corrected.push(term);
    }
    return scores;
  });

  const used = terms.map((_, i) => perTerm[i].some((v) => v > 0));
  const ignored = terms.filter((_, i) => !used[i]);
  const active = used.filter(Boolean).length;
  if (active === 0) return { results: [], exact: false, terms, ignored, corrected };

  const ranked = indexed.map((b, n) => ({
    business: b.business,
    matched: perTerm.filter((scores, i) => used[i] && scores[n] > 0).length,
    score: perTerm.reduce((sum, scores) => sum + scores[n], 0) + (phrase.length >= 3 && normalize(b.business.name).includes(phrase) ? 25 : 0)
  }));
  const most = Math.max(...ranked.map((r) => r.matched));
  const pool = ranked.filter((r) => r.matched === most);
  const top = Math.max(...pool.map((r) => r.score));
  const results = pool
    // drop weak tag-alongs, but keep anyone whose category or services matched
    .filter((r) => r.score >= Math.min(top * 0.4, 4))
    .sort((a, b) => b.score - a.score || a.business.name.localeCompare(b.business.name))
    .map((r) => r.business);
  return { results, exact: most === active && ignored.length === 0, terms, ignored, corrected };
}

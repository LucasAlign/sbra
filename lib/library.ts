import { sbraArticles, sbraPodcastEpisodes, sbraVideoResources, type SbraArticle, type SbraPodcastEpisode } from "./sbra-content";
import { normalize, stem, words } from "./directory-search";

// One set of topics for podcasts and articles, so a member can browse by what they want to learn.
export const LIBRARY_TOPICS = [
  "Business growth",
  "Marketing & sales",
  "Money & legal",
  "People & leadership",
  "Mindset & wellness",
  "Tech & security",
  "Community"
] as const;
export type LibraryTopic = (typeof LIBRARY_TOPICS)[number];

export type LibraryKind = "podcast" | "article" | "video";

export type LibraryItem = {
  kind: LibraryKind;
  title: string;
  /** Podcast guest, if any. */
  guest: string;
  /** Short line under the title: description, or nothing. */
  note: string;
  topic: LibraryTopic | null;
  /** Historical COVID-19 posts, kept but tucked away. */
  archived: boolean;
  date: string;
  duration: string;
  url: string;
  /** 1 for the first episode; only for podcasts. */
  number: number;
  /** Unique per item (several podcasts share the show's link). */
  id: string;
};

// Checked in order: the first rule that matches wins ("Health Insurance" is money, not wellness).
const TOPIC_RULES: Array<[LibraryTopic, RegExp]> = [
  ["Money & legal", /\b(wealth(?! of)|money|financ|loans?\b|ppp|credit|capital|tax|retire|401k|insurance|premium|legal|franchis|recession)/],
  ["Tech & security", /\b(it support|cyber|robotic|automat|securing|zoom)/],
  ["Mindset & wellness", /\b(mind|brain|stress|self-care|fitness|health|nutrition|chiropract|immune|good life|better life|inspiration|fear|balancing)/],
  ["Marketing & sales", /\b(marketing|social|online|content|seo|linkedin|video|web|advertising|photograph|sales|selling|event|reach|customer|vision to life)/],
  ["People & leadership", /\b(lead|team|employee|staff|hiring|hr\b|training|engage|discipline|family|relationship)/],
  ["Community", /\b(communit|town|berks|non-profit|restaurant)/]
];

const ARTICLE_TOPIC: Record<SbraArticle["topic"], LibraryTopic | null> = {
  "Business growth": "Business growth",
  Marketing: "Marketing & sales",
  "Money & funding": "Money & legal",
  "People & leadership": "People & leadership",
  Community: "Community",
  "COVID-19 archive": null
};

/** Topic from the episode's subject; the guest's name is ignored ("Dr. Mindy" is not about the mind). */
export function podcastTopic(title: string): LibraryTopic {
  const text = splitEpisodeTitle(title).name.toLocaleLowerCase();
  return TOPIC_RULES.find(([, rule]) => rule.test(text))?.[0] ?? "Business growth";
}

/** "Sales 101 with John Whitehall" → { name: "Sales 101", guest: "John Whitehall" } */
export function splitEpisodeTitle(title: string) {
  const m = title.match(/^(.*)\s+with\s+([^,]+(?:,\s*[^,]+)?)$/i);
  return m ? { name: m[1], guest: m[2] } : { name: title, guest: "" };
}

function fromEpisode(e: SbraPodcastEpisode, i: number, all: SbraPodcastEpisode[]): LibraryItem {
  const { name, guest } = splitEpisodeTitle(e.title);
  return { kind: "podcast", title: name, guest, note: "", topic: podcastTopic(e.title), archived: false, date: e.date, duration: e.duration, url: e.url, number: all.length - i, id: `podcast:${e.id}` };
}

export const libraryItems: LibraryItem[] = [
  ...sbraPodcastEpisodes.map(fromEpisode),
  ...sbraArticles.map((a): LibraryItem => ({
    kind: "article", title: a.title, guest: "", note: "", topic: ARTICLE_TOPIC[a.topic],
    archived: a.topic === "COVID-19 archive", date: "", duration: "", url: a.url, number: 0, id: `article:${a.url}`
  })),
  ...sbraVideoResources.map((v): LibraryItem => ({
    kind: "video", title: v.title, guest: "", note: v.description, topic: null, archived: false, date: "", duration: "", url: v.url, number: 0, id: `video:${v.url}`
  }))
];

const FILLER = new Set("a an and the to of for in on with my our your how what is are about do i me".split(" "));

// Everyday words for a topic ("money" finds funding and loans, "covid" finds the archive).
const ALIASES: Record<string, string> = {
  money: "money", funding: "money", finance: "money", finances: "money", grant: "money", grants: "money", loan: "money",
  lawyer: "legal", law: "legal", sell: "sales", selling: "sales", sales: "sales", leader: "leadership", hire: "hiring",
  employees: "people", staff: "people", team: "people", wellness: "wellness", health: "wellness", stress: "wellness",
  tech: "tech", computer: "tech", security: "security", hack: "security", covid: "covid", coronavirus: "covid", pandemic: "covid"
};

function haystack(item: LibraryItem) {
  const extra = item.archived ? "covid coronavirus pandemic archive" : "";
  return words(`${item.title} ${item.guest} ${item.note} ${item.topic ?? ""} ${extra}`);
}

/**
 * Every meaningful word must match the title, guest, description or topic,
 * as a whole word, a word form ("leaders" → Leadership) or the start of a word ("mark" → Marketing).
 */
export function searchLibrary(items: LibraryItem[], query: string): LibraryItem[] {
  const all = words(query);
  const tokens = all.filter((w) => !FILLER.has(w));
  const terms = tokens.length ? tokens : all;
  if (!terms.length) return items;
  const phrase = normalize(query).trim();
  const indexed = items.map((item) => {
    const list = haystack(item);
    return { list, stems: list.map(stem) };
  });
  // Per word: the word as typed; only if nothing has it, the everyday meaning ("lawyer" → legal).
  const perTerm = terms.map((term) => {
    const s = stem(term);
    const direct = indexed.map(({ list, stems }) =>
      list.some((w, i) => w === term || stems[i] === s)
        ? 2
        : list.some((w, i) => (term.length >= 3 && w.startsWith(term)) || (s.length >= 4 && stems[i].startsWith(s))) ? 1 : 0
    );
    const alias = ALIASES[term];
    if (direct.some(Boolean) || !alias) return direct;
    return indexed.map(({ list }) => (list.some((w) => w.startsWith(alias)) ? 1 : 0));
  });
  const scored = items.map((item, n) => {
    if (perTerm.some((scores) => !scores[n])) return { item, score: -1 };
    const bonus = phrase.length >= 4 && normalize(item.title).includes(phrase) ? 5 : 0;
    return { item, score: perTerm.reduce((sum, scores) => sum + scores[n], bonus) };
  });
  return scored
    .filter((r) => r.score >= 0)
    .sort((a, b) => b.score - a.score || Number(a.item.archived) - Number(b.item.archived))
    .map((r) => r.item);
}

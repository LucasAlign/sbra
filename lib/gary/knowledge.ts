import { promises as fs } from "fs";
import path from "path";
import { sbraArticles, sbraPodcastEpisodes } from "@/lib/sbra-content";

/**
 * Ask Gary's library: Gary Seibert's articles, dropped into content/gary/ as
 * .md or .txt files (one article per file). An optional front-matter block
 * sets the title, date and source link:
 *
 *   ---
 *   title: How to Engage Your Employees
 *   date: 2019-04-15
 *   url: https://www.sbrassociation.com/...
 *   ---
 *   Article text...
 *
 * Files are chunked by paragraph and searched with BM25, so no embedding
 * service is needed. The SBRA podcast episodes featuring Gary are always
 * included as catalog entries so Gary can point people to them.
 */

const contentDir = () => process.env.GARY_CONTENT_DIR || path.join(process.cwd(), "content", "gary");

type Passage = {
  title: string;
  date?: string;
  url?: string;
  kind: "article" | "podcast" | "sbra-article";
  text: string;
};

export type LibraryHit = Omit<Passage, "text"> & { excerpt: string };

const CHUNK_CHARS = 1400;
const STOP = new Set("a an and are as at be but by for from has have how i if in into is it its me my of on or our so that the their them then there they this to was we were what when where which who why will with you your".split(" "));

function tokenize(text: string) {
  return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 1 && !STOP.has(t));
}

function parseFrontMatter(raw: string, fallbackTitle: string) {
  const match = raw.match(/^---\s*\n([\s\S]*?)\n---\s*\n?/);
  const meta: Record<string, string> = {};
  if (match) {
    for (const line of match[1].split("\n")) {
      const kv = line.match(/^(\w+):\s*(.*)$/);
      if (kv) meta[kv[1].toLowerCase()] = kv[2].trim().replace(/^["']|["']$/g, "");
    }
  }
  const body = match ? raw.slice(match[0].length) : raw;
  const heading = body.match(/^#\s+(.+)$/m)?.[1];
  return { title: meta.title || heading || fallbackTitle, date: meta.date, url: meta.url, body };
}

function chunk(body: string) {
  const paragraphs = body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  for (const paragraph of paragraphs) {
    if (current && current.length + paragraph.length > CHUNK_CHARS) {
      chunks.push(current);
      current = "";
    }
    current = current ? `${current}\n\n${paragraph}` : paragraph;
  }
  if (current) chunks.push(current);
  return chunks;
}

async function readArticles(): Promise<Passage[]> {
  let files: string[] = [];
  try {
    files = (await fs.readdir(contentDir(), { recursive: true })) as string[];
  } catch {
    return [];
  }
  const passages: Passage[] = [];
  for (const file of files.filter((f) => /\.(md|txt)$/i.test(f) && !/readme\.md$/i.test(f)).sort()) {
    const raw = await fs.readFile(path.join(contentDir(), file), "utf8");
    const { title, date, url, body } = parseFrontMatter(raw, path.basename(file).replace(/\.(md|txt)$/i, "").replace(/[-_]+/g, " "));
    for (const text of chunk(body)) passages.push({ title, date, url, kind: "article", text });
  }
  return passages;
}

function catalogPassages(): Passage[] {
  const garyEpisodes = sbraPodcastEpisodes
    .filter((e) => /gary s(ei|ie)bert/i.test(e.title))
    .map((e) => ({ title: e.title, date: e.date, url: e.url, kind: "podcast" as const, text: `Small Business Resource Show episode (${e.duration}): ${e.title}` }));
  const articles = sbraArticles.map((a) => ({ title: a.title, url: a.url, kind: "sbra-article" as const, text: `SBRA article on ${a.topic}: ${a.title}` }));
  return [...garyEpisodes, ...articles];
}

type Index = { passages: Passage[]; tokens: string[][]; df: Map<string, number>; avgLen: number; articleCount: number };

let cache: { index: Index; builtAt: number } | null = null;
const CACHE_MS = 60_000; // pick up newly added files within a minute

async function getIndex(): Promise<Index> {
  if (cache && Date.now() - cache.builtAt < CACHE_MS) return cache.index;
  const articles = await readArticles();
  const passages = [...articles, ...catalogPassages()];
  const tokens = passages.map((p) => tokenize(`${p.title} ${p.text}`));
  const df = new Map<string, number>();
  for (const doc of tokens) for (const term of new Set(doc)) df.set(term, (df.get(term) ?? 0) + 1);
  const avgLen = tokens.reduce((n, t) => n + t.length, 0) / Math.max(1, tokens.length);
  const index = { passages, tokens, df, avgLen, articleCount: new Set(articles.map((a) => a.title)).size };
  cache = { index, builtAt: Date.now() };
  return index;
}

export async function libraryStats() {
  const index = await getIndex();
  return { articleCount: index.articleCount };
}

export async function searchLibrary(query: string, limit = 6): Promise<LibraryHit[]> {
  const index = await getIndex();
  const terms = [...new Set(tokenize(query))];
  if (!terms.length) return [];
  const N = index.passages.length;
  const k1 = 1.4;
  const b = 0.75;
  const scored = index.tokens.map((doc, i) => {
    let score = 0;
    for (const term of terms) {
      const tf = doc.reduce((n, t) => (t === term ? n + 1 : n), 0);
      if (!tf) continue;
      const df = index.df.get(term) ?? 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * doc.length) / index.avgLen)));
    }
    // Gary's own writing outranks catalog titles at equal relevance.
    if (index.passages[i].kind === "article") score *= 1.25;
    return { i, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, z) => z.score - a.score)
    .slice(0, limit)
    .map(({ i }) => {
      const { text, ...rest } = index.passages[i];
      return { ...rest, excerpt: text };
    });
}

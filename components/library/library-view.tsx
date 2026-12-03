"use client";

import { useEffect, useState } from "react";
import { learningModules } from "@/lib/seed-data";
import { sbraArticles, sbraPodcastEpisodes, sbraVideoResources, type SbraArticle } from "@/lib/sbra-content";
import styles from "./library-view.module.css";

const ico = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Icon = {
  search: <svg viewBox="0 0 24 24" {...ico}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>,
  close: <svg viewBox="0 0 24 24" {...ico}><path d="M6 6l12 12M18 6 6 18" /></svg>,
  play: <svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg>,
  out: <svg viewBox="0 0 24 24" {...ico}><path d="M7 17 17 7M9 7h8v8" /></svg>,
  mic: <svg viewBox="0 0 24 24" {...ico}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>,
  doc: <svg viewBox="0 0 24 24" {...ico}><path d="M6.5 3.5h7l4 4v13h-11z" /><path d="M13.5 3.5v4h4M9 12h6M9 15.5h6" /></svg>,
  video: <svg viewBox="0 0 24 24" {...ico}><rect x="3.5" y="6" width="12" height="12" rx="2" /><path d="m15.5 10.5 5-3v9l-5-3" /></svg>,
  check: <svg viewBox="0 0 24 24" {...ico}><path d="m6 12.5 4 4 8-9" /></svg>
};

type Tab = "podcasts" | "articles" | "videos";
const ARCHIVE: SbraArticle["topic"] = "COVID-19 archive";
const PROGRESS_KEY = "sbra.app.learningPath";
const PAGE = 15;

/** "Sales 101 with John Whitehall" → { topic: "Sales 101", guest: "John Whitehall" } */
function splitTitle(title: string) {
  const m = title.match(/^(.*?)\s+with\s+([^,]+(?:,\s*[^,]+)?)$/i);
  return m ? { topic: m[1], guest: m[2] } : { topic: title, guest: "" };
}
const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, opts);

export function LibraryView() {
  const [tab, setTab] = useState<Tab>("podcasts");
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<string>("All");
  const [showAll, setShowAll] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [done, setDone] = useState<string[]>([]);

  useEffect(() => {
    try {
      setDone(JSON.parse(window.localStorage.getItem(PROGRESS_KEY) ?? "[]") as string[]);
    } catch {
      /* ignore */
    }
  }, []);
  const toggleModule = (n: string) =>
    setDone((cur) => {
      const next = cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n];
      window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
      return next;
    });

  const needle = query.trim().toLowerCase();
  const matches = (text: string) => !needle || text.toLowerCase().includes(needle);

  const episodes = sbraPodcastEpisodes.filter((e) => matches(e.title));
  const [latest, ...rest] = sbraPodcastEpisodes;
  const listEpisodes = needle ? episodes : rest;
  const shownEpisodes = showAll || needle ? listEpisodes : listEpisodes.slice(0, PAGE);

  const current = sbraArticles.filter((a) => a.topic !== ARCHIVE);
  const archive = sbraArticles.filter((a) => a.topic === ARCHIVE);
  const topics = ["All", ...new Set(current.map((a) => a.topic))];
  const articles = current.filter((a) => (topic === "All" || a.topic === topic) && matches(a.title));
  const archived = archive.filter((a) => matches(a.title));
  const videos = sbraVideoResources.filter((v) => matches(`${v.title} ${v.description}`));

  const counts: Record<Tab, number> = {
    podcasts: needle ? episodes.length : sbraPodcastEpisodes.length,
    articles: needle ? articles.length + archived.length : sbraArticles.length,
    videos: videos.length
  };
  const pct = Math.round((done.length / learningModules.length) * 100);
  const nextModule = learningModules.find((m) => !done.includes(m.number));

  return (
    <div className={styles.lib}>
      {/* ------------------------------------------------ learning path strip */}
      <section className={styles.path} aria-label="Learning path">
        <div className={styles.ring} style={{ ["--pct" as string]: `${pct * 3.6}deg` }} aria-hidden>
          <span>{pct}%</span>
        </div>
        <div className={styles.pathCopy}>
          <small>Learning path</small>
          <b>Master the Referral Exchange</b>
          <span>{nextModule ? `Up next: ${nextModule.title}` : "Path complete. Nice work."}</span>
        </div>
        <ol className={styles.steps}>
          {learningModules.map((m) => {
            const isDone = done.includes(m.number);
            return (
              <li key={m.number}>
                <button type="button" aria-pressed={isDone} title={m.description} onClick={() => toggleModule(m.number)}>
                  <span className={styles.stepDot}>{isDone ? Icon.check : m.number}</span>
                  <span>{m.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {/* ------------------------------------------------ controls */}
      <div className={styles.controls}>
        <div className={styles.tabs} role="tablist" aria-label="Library">
          {(["podcasts", "articles", "videos"] as Tab[]).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
              {t === "podcasts" ? Icon.mic : t === "articles" ? Icon.doc : Icon.video}
              <span className={styles.tabLabel}>{t[0].toUpperCase() + t.slice(1)}</span>
              <span className={styles.tabCount}>{counts[t]}</span>
            </button>
          ))}
        </div>
        <label className={styles.search}>
          {Icon.search}
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${tab}…`} aria-label="Search the SBRA library" />
          {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>{Icon.close}</button>}
        </label>
      </div>

      {/* ------------------------------------------------ podcasts */}
      {tab === "podcasts" && (
        <section className={styles.panel} aria-label="Podcast episodes">
          {!needle && latest && (
            <a className={styles.latest} href={latest.url} target="_blank" rel="noreferrer">
              <span className={styles.cover} aria-hidden>
                <span className={styles.coverMark}>SBRS</span>
                <span className={styles.wave}>{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 6) * 0.12}s` }} />)}</span>
              </span>
              <span className={styles.latestCopy}>
                <small>Latest episode · Small Business Resource Show</small>
                <b>{splitTitle(latest.title).topic}</b>
                {splitTitle(latest.title).guest && <span>with {splitTitle(latest.title).guest}</span>}
                <em>{fmtDate(latest.date)} · {latest.duration}</em>
              </span>
              <span className={styles.bigPlay} aria-hidden>{Icon.play}</span>
            </a>
          )}

          {shownEpisodes.length > 0 ? (
            <ol className={styles.tracks}>
              {shownEpisodes.map((e) => {
                const { topic: name, guest } = splitTitle(e.title);
                const n = sbraPodcastEpisodes.length - sbraPodcastEpisodes.indexOf(e);
                return (
                  <li key={e.url}>
                    <a className={styles.track} href={e.url} target="_blank" rel="noreferrer">
                      <span className={styles.num}>
                        <span>{n}</span>
                        {Icon.play}
                      </span>
                      <span className={styles.trackText}>
                        <b>{name}</b>
                        {guest && <small>{guest}</small>}
                      </span>
                      <span className={styles.trackDate}>{fmtDate(e.date)}</span>
                      <span className={styles.trackDur}>{e.duration}</span>
                    </a>
                  </li>
                );
              })}
            </ol>
          ) : (
            <Empty onClear={() => setQuery("")} />
          )}
          {!needle && listEpisodes.length > PAGE && (
            <button type="button" className={styles.more} onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show fewer" : `Show all ${sbraPodcastEpisodes.length} episodes`}
            </button>
          )}
        </section>
      )}

      {/* ------------------------------------------------ articles */}
      {tab === "articles" && (
        <section className={styles.panel} aria-label="Articles">
          <div className={styles.chips}>
            {topics.map((t) => (
              <button key={t} type="button" aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}</button>
            ))}
          </div>
          {articles.length > 0 ? (
            <ul className={styles.rows}>
              {articles.map((a) => <ArticleRow key={a.url} article={a} />)}
            </ul>
          ) : (
            !archived.length && <Empty onClear={() => { setQuery(""); setTopic("All"); }} />
          )}

          {archived.length > 0 && (topic === "All" || needle) && (
            <div className={styles.archive}>
              <button type="button" aria-expanded={showArchive || Boolean(needle)} onClick={() => setShowArchive((v) => !v)}>
                <span>2020 COVID-19 archive <em>{archived.length}</em></span>
                <small>PPP, grants and reopening posts from 2020. Historical, not current guidance.</small>
              </button>
              {(showArchive || needle) && (
                <ul className={styles.rows}>
                  {archived.map((a) => <ArticleRow key={a.url} article={a} />)}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {/* ------------------------------------------------ videos */}
      {tab === "videos" && (
        <section className={styles.panel} aria-label="Videos">
          {videos.length ? (
            <div className={styles.videos}>
              {videos.map((v, i) => (
                <a key={v.url} className={styles.video} href={v.url} target="_blank" rel="noreferrer" data-tone={i % 2}>
                  <span className={styles.videoArt} aria-hidden><span className={styles.bigPlay}>{Icon.play}</span></span>
                  <span className={styles.videoCopy}>
                    <small>{v.label}</small>
                    <b>{v.title}</b>
                    <span>{v.description}</span>
                  </span>
                </a>
              ))}
            </div>
          ) : (
            <Empty onClear={() => setQuery("")} />
          )}
        </section>
      )}
    </div>
  );
}

function ArticleRow({ article }: { article: SbraArticle }) {
  return (
    <li>
      <a className={styles.row} href={article.url} target="_blank" rel="noreferrer">
        <span className={styles.topic} data-topic={article.topic}>{article.topic}</span>
        <b>{article.title}</b>
        <span className={styles.out} aria-hidden>{Icon.out}</span>
      </a>
    </li>
  );
}

function Empty({ onClear }: { onClear: () => void }) {
  return (
    <div className={styles.empty}>
      <p>Nothing matches that search.</p>
      <button type="button" onClick={onClear}>Clear search</button>
    </div>
  );
}

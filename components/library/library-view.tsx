"use client";

import { useEffect, useMemo, useState } from "react";
import { learningModules } from "@/lib/seed-data";
import { LIBRARY_TOPICS, libraryItems, searchLibrary, type LibraryItem, type LibraryKind, type LibraryTopic } from "@/lib/library";
import styles from "./library-view.module.css";

const ico = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Icon = {
  search: <svg viewBox="0 0 24 24" {...ico}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>,
  close: <svg viewBox="0 0 24 24" {...ico}><path d="M6 6l12 12M18 6 6 18" /></svg>,
  play: <svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg>,
  out: <svg viewBox="0 0 24 24" {...ico}><path d="M7 17 17 7M9 7h8v8" /></svg>,
  doc: <svg viewBox="0 0 24 24" {...ico}><path d="M6.5 3.5h7l4 4v13h-11z" /><path d="M13.5 3.5v4h4M9 12h6M9 15.5h6" /></svg>,
  video: <svg viewBox="0 0 24 24" {...ico}><rect x="3.5" y="6" width="12" height="12" rx="2" /><path d="m15.5 10.5 5-3v9l-5-3" /></svg>,
  check: <svg viewBox="0 0 24 24" {...ico}><path d="m6 12.5 4 4 8-9" /></svg>,
  chevron: <svg viewBox="0 0 24 24" {...ico}><path d="m9 6 6 6-6 6" /></svg>
};

type Tab = "all" | LibraryKind;
const TABS: Array<[Tab, string]> = [["all", "All"], ["podcast", "Podcasts"], ["article", "Articles"], ["video", "Videos"]];
const SECTION: Record<LibraryKind, string> = { podcast: "Podcasts", article: "Articles", video: "Videos" };
const SUGGESTIONS = ["Leadership", "Marketing", "Sales", "Grants", "Health insurance", "Cyber security", "Hiring"];
const PROGRESS_KEY = "sbra.app.learningPath";
const PAGE = 12;

const fmtDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", year: "numeric" });
const minutes = (duration: string) => `${Math.round(Number(duration.split(":")[0]) + Number(duration.split(":")[1]) / 60)} min`;

export function LibraryView({ initialTab }: { initialTab?: string } = {}) {
  const asTab = (value?: string) => TABS.find(([key]) => key === value)?.[0];
  const [tab, setTab] = useState<Tab>(asTab(initialTab) ?? "podcast");
  useEffect(() => {
    const next = asTab(initialTab);
    if (next) setTab(next);
  }, [initialTab]);
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<LibraryTopic | "All">("All");
  const [limit, setLimit] = useState(PAGE);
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

  const searching = query.trim().length > 0;
  const search = (value: string) => {
    // Searching looks everywhere; clearing goes back to browsing podcasts.
    if (value.trim() && !searching) setTab("all");
    if (!value.trim() && searching) setTab("podcast");
    setQuery(value);
    setLimit(PAGE);
  };

  const found = useMemo(() => searchLibrary(libraryItems, query), [query]);
  const inTopic = found.filter((i) => topic === "All" || i.topic === topic);
  const counts = (kind: LibraryKind) => inTopic.filter((i) => i.kind === kind).length;
  const tabCount: Record<Tab, number> = { all: inTopic.length, podcast: counts("podcast"), article: counts("article"), video: counts("video") };
  const visible = inTopic.filter((i) => tab === "all" || i.kind === tab);
  const current = visible.filter((i) => !i.archived);
  // COVID-era posts stay out of the way unless asked for.
  const archived = visible.filter((i) => i.archived);
  const latest = !searching && topic === "All" && (tab === "podcast" || tab === "all") ? libraryItems[0] : null;
  const list = current.filter((i) => i !== latest);
  const shown = searching ? list : list.slice(0, limit);
  // Topics with something to show for the current tab and search.
  const topicCounts = LIBRARY_TOPICS.map((t) => [t, found.filter((i) => i.topic === t && (tab === "all" || i.kind === tab)).length] as const);

  const pct = Math.round((done.length / learningModules.length) * 100);
  const nextModule = learningModules.find((m) => !done.includes(m.number));
  const reset = () => { search(""); setTopic("All"); };

  return (
    <div className={styles.lib}>
      <section className={styles.path} aria-label="Learning path">
        <div className={styles.pathHead}>
          <div className={styles.ring} style={{ ["--pct" as string]: `${pct * 3.6}deg` }} aria-hidden>
            <span>{done.length}/{learningModules.length}</span>
          </div>
          <div className={styles.pathCopy}>
            <b>Master the Referral Exchange</b>
            <span>{nextModule ? `Up next: ${nextModule.title}` : "Path complete. Nice work."}</span>
          </div>
        </div>
        <ol className={styles.steps}>
          {learningModules.map((m) => {
            const isDone = done.includes(m.number);
            return (
              <li key={m.number}>
                <button type="button" aria-pressed={isDone} onClick={() => toggleModule(m.number)}>
                  <span className={styles.stepDot}>{isDone ? Icon.check : Number(m.number)}</span>
                  <span className={styles.stepText}>
                    <b>{m.title}</b>
                    <small>{m.description}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      <div className={styles.controls}>
        <label className={styles.search}>
          {Icon.search}
          <input value={query} onChange={(e) => search(e.target.value)} placeholder="Search topics, guests, titles…" aria-label="Search the SBRA library" />
          {query && <button type="button" aria-label="Clear search" onClick={() => search("")}>{Icon.close}</button>}
        </label>
        <div className={styles.tabs} role="tablist" aria-label="Library">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => { setTab(key); setLimit(PAGE); }}>
              {label} <span>{tabCount[key]}</span>
            </button>
          ))}
        </div>
      </div>

      {tab !== "video" && (
        <div className={styles.chips} aria-label="Topics">
          <button type="button" aria-pressed={topic === "All"} onClick={() => setTopic("All")}>All topics</button>
          {topicCounts.filter(([t, n]) => n > 0 || topic === t).map(([t, n]) => (
            <button key={t} type="button" aria-pressed={topic === t} onClick={() => { setTopic(topic === t ? "All" : t); setLimit(PAGE); }}>
              {t} <span>{n}</span>
            </button>
          ))}
        </div>
      )}

      {latest && (
        <a className={styles.latest} href={latest.url} target="_blank" rel="noreferrer">
          <span className={styles.cover} aria-hidden>
            <span className={styles.coverMark}>SBRS</span>
            <span className={styles.wave}>{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 6) * 0.12}s` }} />)}</span>
          </span>
          <span className={styles.latestCopy}>
            <small>Latest episode</small>
            <b>{latest.title}</b>
            <span>{latest.guest} · {fmtDate(latest.date)} · {minutes(latest.duration)}</span>
          </span>
          <span className={styles.bigPlay} aria-hidden>{Icon.play}</span>
        </a>
      )}

      {shown.length > 0 ? (
        tab === "all" ? (
          (["podcast", "article", "video"] as LibraryKind[]).map((kind) => {
            const group = shown.filter((i) => i.kind === kind);
            return group.length ? (
              <section key={kind} className={styles.group} aria-label={SECTION[kind]}>
                <h4>{SECTION[kind]} <span>{group.length}</span></h4>
                <Rows items={group} />
              </section>
            ) : null;
          })
        ) : (
          <Rows items={shown} />
        )
      ) : (
        !archived.length && (
          <div className={styles.empty}>
            <strong>{searching ? `Nothing matches “${query.trim()}”${topic !== "All" ? ` in ${topic}` : ""}` : "Nothing here yet"}</strong>
            {topic !== "All" && <button type="button" className={styles.link} onClick={() => setTopic("All")}>Search all topics</button>}
            <div className={styles.suggest}>
              <span>Try</span>
              {SUGGESTIONS.map((s) => <button key={s} type="button" onClick={() => { setTopic("All"); search(s); }}>{s}</button>)}
            </div>
          </div>
        )
      )}

      {!searching && list.length > limit && (
        <button type="button" className={styles.more} onClick={() => setLimit((n) => n + 24)}>
          Show more <span>{list.length - limit} left</span>
        </button>
      )}

      {archived.length > 0 && (
        <div className={styles.archive}>
          <button type="button" aria-expanded={showArchive || searching} onClick={() => setShowArchive((v) => !v)}>
            {Icon.chevron}
            <span>
              <b>2020 COVID-19 archive <em>{archived.length}</em></b>
              <small>PPP, grants and reopening posts. Historical, not current guidance.</small>
            </span>
          </button>
          {(showArchive || searching) && <Rows items={archived} />}
        </div>
      )}

      {(searching || topic !== "All") && (shown.length > 0 || archived.length > 0) && (
        <button type="button" className={styles.link} onClick={reset}>Clear search and topic</button>
      )}
    </div>
  );
}

function Rows({ items }: { items: LibraryItem[] }) {
  return (
    <ul className={styles.rows}>
      {items.map((item) => (
        <li key={item.url}>
          <a className={styles.row} href={item.url} target="_blank" rel="noreferrer" data-kind={item.kind}>
            <span className={styles.kind} aria-hidden>
              {item.kind === "podcast" ? Icon.play : item.kind === "article" ? Icon.doc : Icon.video}
            </span>
            <span className={styles.rowText}>
              <b>{item.title}</b>
              <small>
                {item.kind === "podcast"
                  ? [item.guest, fmtDate(item.date), minutes(item.duration)].filter(Boolean).join(" · ")
                  : item.kind === "article"
                    ? `Article${item.topic ? ` · ${item.topic}` : ""}`
                    : item.note}
              </small>
            </span>
            <span className={styles.out} aria-hidden>{Icon.out}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

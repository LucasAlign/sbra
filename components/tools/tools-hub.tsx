"use client";

import { useEffect, useState } from "react";
import { searchTools } from "@/lib/tool-search";
import styles from "./tools-hub.module.css";

export type HubTool = { id: string; name: string; tagline: string; description: string };
export type HubCategory = { key: string; title: string; blurb: string; tools: HubTool[] };

const ico = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Line icons per tool, so the hub matches the chrome UI instead of emoji. */
const TOOL_ICONS: Record<string, React.ReactNode> = {
  "referral-roi": <svg viewBox="0 0 24 24" {...ico}><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7" /></svg>,
  "invoice-quote": <svg viewBox="0 0 24 24" {...ico}><path d="M6 3.5h12v17l-2.5-1.5-2 1.5-1.5-1.5-1.5 1.5-2-1.5L6 20.5z" /><path d="M9 8h6M9 11.5h6M9 15h3.5" /></svg>,
  "pricing-margin": <svg viewBox="0 0 24 24" {...ico}><path d="M3.5 12.5V4.5h8l9 9-8 8z" /><circle cx="8" cy="9" r="1.4" /><path d="m11 15 4-4" /></svg>,
  "loan-cashflow": <svg viewBox="0 0 24 24" {...ico}><path d="M3.5 19.5h17" /><path d="m4 15 5-5 4 3 7-7" /><path d="M15 6h5v5" /></svg>,
  "marketing-content": <svg viewBox="0 0 24 24" {...ico}><path d="M4 10v4h3l6 4V6L7 10z" /><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11" /></svg>,
  "networking-crm": <svg viewBox="0 0 24 24" {...ico}><circle cx="8" cy="8" r="3" /><circle cx="17" cy="10" r="2.5" /><path d="M2.5 19a5.5 5.5 0 0 1 11 0M13 19a4 4 0 0 1 8.5-1" /></svg>,
  "health-scorecard": <svg viewBox="0 0 24 24" {...ico}><path d="M3 12h4l2-5 4 10 2-5h6" /></svg>,
  "goal-kpi": <svg viewBox="0 0 24 24" {...ico}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" /></svg>,
  "doc-templates": <svg viewBox="0 0 24 24" {...ico}><path d="M6.5 3.5h7l4 4v13h-11z" /><path d="M13.5 3.5v4h4M9 12h6M9 15.5h6" /></svg>,
  "breakeven-onepager": <svg viewBox="0 0 24 24" {...ico}><path d="M4 20V4M4 20h16" /><path d="M7 16l10-9M7 9h10" /><circle cx="12" cy="11.5" r="1.3" /></svg>,
  "tax-calendar": <svg viewBox="0 0 24 24" {...ico}><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2" /></svg>,
  "grant-finder": <svg viewBox="0 0 24 24" {...ico}><circle cx="12" cy="12" r="8.5" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></svg>
};
const fallbackIcon = <svg viewBox="0 0 24 24" {...ico}><path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5L15 12l-3-3z" /></svg>;

const Icon = {
  search: <svg viewBox="0 0 24 24" {...ico}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>,
  close: <svg viewBox="0 0 24 24" {...ico}><path d="M6 6l12 12M18 6 6 18" /></svg>,
  chevron: <svg viewBox="0 0 24 24" {...ico}><path d="m9 6 6 6-6 6" /></svg>,
  download: <svg viewBox="0 0 24 24" {...ico}><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" /></svg>,
  upload: <svg viewBox="0 0 24 24" {...ico}><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 19.5h14" /></svg>
};

const RECENT_KEY = "sbra.app.recentTools";

export function readRecentTools(): string[] {
  try {
    return JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}
export function rememberTool(id: string) {
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...readRecentTools().filter((x) => x !== id)].slice(0, 4)));
  } catch {
    /* ignore */
  }
}

export function toolIcon(id: string) {
  return TOOL_ICONS[id] ?? fallbackIcon;
}

const SUGGESTIONS = ["Invoice", "Pricing", "Taxes", "Grants", "Social post", "Follow-ups", "Contract", "Goals"];

export function ToolsHub({
  categories,
  accents,
  built,
  onOpen,
  onExport,
  onImport,
  note
}: {
  categories: HubCategory[];
  accents: Record<string, { accent: string; tint: string }>;
  built: Set<string>;
  onOpen: (id: string) => void;
  onExport: () => void;
  onImport: () => void;
  note?: string;
}) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("all");
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => setRecent(readRecentTools()), []);

  const all = categories.flatMap((c) => c.tools.map((t) => ({ ...t, cat: c })));
  const searching = query.trim().length > 0;
  const pool = all.filter((t) => cat === "all" || t.cat.key === cat);
  const matches = searchTools(pool, query);
  const groups = categories
    .filter((c) => cat === "all" || c.key === cat)
    .map((c) => ({ ...c, tools: pool.filter((t) => t.cat.key === c.key) }));
  const recentTools = recent.map((id) => all.find((t) => t.id === id)).filter((t): t is (typeof all)[number] => Boolean(t));
  const accentVars = (key: string) => {
    const a = accents[key];
    return a ? { ["--accent" as string]: a.accent, ["--tint" as string]: a.tint } : undefined;
  };
  const row = (t: (typeof all)[number], showCat = false) => (
    <li key={t.id} style={accentVars(t.cat.key)}>
      <button type="button" className={styles.row} onClick={() => onOpen(t.id)}>
        <span className={styles.icon}>{toolIcon(t.id)}</span>
        <span className={styles.text}>
          <b>{t.name}{!built.has(t.id) && <em>Soon</em>}</b>
          <small>{showCat ? `${t.cat.title} · ${t.tagline}` : t.tagline}</small>
        </span>
        <span className={styles.chev} aria-hidden>{Icon.chevron}</span>
      </button>
    </li>
  );

  return (
    <div className={styles.hub}>
      <div className={styles.bar}>
        <label className={styles.search}>
          {Icon.search}
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="What do you need? e.g. invoice, taxes" aria-label="Search tools" />
          {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>{Icon.close}</button>}
        </label>
        <div className={styles.data}>
          <button type="button" onClick={onExport} title="Export my tool data" aria-label="Export my tool data">{Icon.download}<span>Export</span></button>
          <button type="button" onClick={onImport} title="Import tool data" aria-label="Import tool data">{Icon.upload}<span>Import</span></button>
        </div>
      </div>

      <div className={styles.chips} role="tablist" aria-label="Tool categories">
        <button type="button" role="tab" aria-selected={cat === "all"} onClick={() => setCat("all")}>All <span>{all.length}</span></button>
        {categories.map((c) => (
          <button key={c.key} type="button" role="tab" aria-selected={cat === c.key} onClick={() => setCat(c.key)} style={accentVars(c.key)}>
            <i className={styles.dot} />
            {c.title} <span>{c.tools.length}</span>
          </button>
        ))}
      </div>
      {note && <p className={styles.note} role="status">{note}</p>}

      {!searching && cat === "all" && recentTools.length > 0 && (
        <section className={styles.recent} aria-label="Recently used tools">
          <h4>Jump back in</h4>
          <div>
            {recentTools.map((t) => (
              <button key={t.id} type="button" className={styles.recentChip} style={accentVars(t.cat.key)} onClick={() => onOpen(t.id)}>
                <span className={styles.iconSm}>{toolIcon(t.id)}</span>
                {t.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {searching ? (
        matches.length ? (
          <section className={styles.group} aria-label="Matching tools">
            <header><h4>{matches.length} {matches.length === 1 ? "tool" : "tools"} <span>best match first</span></h4></header>
            <ul className={styles.list}>{matches.map((t) => row(t, true))}</ul>
          </section>
        ) : (
          <div className={styles.empty}>
            <strong>No tool matches “{query.trim()}”{cat !== "all" ? " in this category" : ""}</strong>
            {cat !== "all" && <button type="button" className={styles.link} onClick={() => setCat("all")}>Search all tools</button>}
            <div className={styles.suggest}>
              <span>Try</span>
              {SUGGESTIONS.map((q) => <button key={q} type="button" onClick={() => { setCat("all"); setQuery(q); }}>{q}</button>)}
            </div>
          </div>
        )
      ) : (
        groups.map((c) => (
          <section key={c.key} className={styles.group} style={accentVars(c.key)} aria-labelledby={`tc-${c.key}`}>
            <header>
              <h4 id={`tc-${c.key}`}><i className={styles.dot} />{c.title}</h4>
              <p>{c.blurb}</p>
            </header>
            <ul className={styles.list}>{c.tools.map((t) => row(t))}</ul>
          </section>
        ))
      )}
    </div>
  );
}

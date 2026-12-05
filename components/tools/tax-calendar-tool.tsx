"use client";

import { useState } from "react";
import { daysBetween, deadlinesFor, ENTITY_LABEL, normalizeTaxStore, toIcs, type Deadline, type Entity, type TaxScope, type TaxStore } from "@/lib/tax-calendar";
import { loadTool, saveTool, TOOL_KEYS } from "@/lib/tool-storage";
import styles from "./business-tools.module.css";

type View = "upcoming" | "past" | "done";
const SCOPES: TaxScope[] = ["Federal", "PA", "Local"];
const ico = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const at = (iso: string) => new Date(`${iso}T12:00:00`);
const when = (days: number) => (days === 0 ? "Today" : days === 1 ? "Tomorrow" : days > 0 ? `in ${days} days` : days === -1 ? "Yesterday" : `${-days} days ago`);

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TaxCalendarTool() {
  const today = new Date().toISOString().slice(0, 10);
  const year = Number(today.slice(0, 4));
  const [store, setStore] = useState<TaxStore>(() => normalizeTaxStore(loadTool<Partial<TaxStore>>(TOOL_KEYS.tax, {})));
  const [view, setView] = useState<View>("upcoming");
  const [scope, setScope] = useState<"all" | TaxScope>("all");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [nd, setNd] = useState({ date: "", title: "", detail: "", scope: "Federal" as TaxScope });
  const [error, setError] = useState("");

  const persist = (next: TaxStore) => { setStore(next); saveTool(TOOL_KEYS.tax, next); };
  const profile = store.profile ?? {};
  const isDone = (id: string) => store.done.includes(id);
  const toggle = (id: string) => persist({ ...store, done: isDone(id) ? store.done.filter((x) => x !== id) : [...store.done, id] });

  const all: Deadline[] = [...deadlinesFor([year - 1, year, year + 1], profile), ...store.custom.map((c) => ({ ...c, custom: true }))];
  const horizon = daysBetween(today, `${year + 1}-${today.slice(5)}`);
  const days = (d: Deadline) => daysBetween(today, d.date);
  const upcoming = all.filter((d) => !isDone(d.id) && days(d) >= 0 && days(d) <= horizon).sort((a, b) => a.date.localeCompare(b.date));
  const missed = all.filter((d) => !isDone(d.id) && days(d) < 0 && days(d) >= -45);
  const nextUp = upcoming[0];

  const inView = view === "upcoming" ? upcoming : view === "done" ? all.filter((d) => isDone(d.id)) : all.filter((d) => !isDone(d.id) && days(d) < 0 && d.date >= `${year - 1}-07-01`);
  const q = query.trim().toLowerCase();
  const shown = inView
    .filter((d) => scope === "all" || d.scope === scope)
    .filter((d) => !q || `${d.title} ${d.detail} ${d.scope}`.toLowerCase().includes(q))
    .sort((a, b) => (view === "upcoming" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)));
  const groups: Array<{ month: string; items: Deadline[] }> = [];
  for (const d of shown) {
    const month = at(d.date).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const g = groups[groups.length - 1];
    if (g && g.month === month) g.items.push(d);
    else groups.push({ month, items: [d] });
  }

  function addDeadline() {
    if (!nd.date) return setError("Pick a date.");
    if (!nd.title.trim()) return setError("Give it a name.");
    persist({ ...store, custom: [...store.custom, { id: `cd-${Date.now()}`, date: nd.date, title: nd.title.trim(), detail: nd.detail.trim(), scope: nd.scope }] });
    setNd({ date: "", title: "", detail: "", scope: "Federal" });
    setAdding(false);
    setError("");
  }

  return (
    <div className={styles.bt}>
      <p className={styles.warn}>Common deadlines for planning, moved to Monday when they fall on a weekend. Not tax advice: confirm dates with your accountant, the IRS or PA Revenue. Holidays can shift a date.</p>

      <section className={styles.card} aria-label="Your business">
        <div className={styles.profileBar}>
          <span className={styles.label}>Show what applies to</span>
          <span className={styles.input}>
            <select aria-label="Business type" value={profile.entity ?? ""} onChange={(e) => persist({ ...store, profile: { ...profile, entity: (e.target.value || undefined) as Entity | undefined } })}>
              <option value="">Any business type</option>
              {(Object.keys(ENTITY_LABEL) as Entity[]).map((k) => <option key={k} value={k}>{ENTITY_LABEL[k]}</option>)}
            </select>
          </span>
          <div className={styles.chips} role="group" aria-label="Employees">
            <button type="button" aria-pressed={profile.employees === true} onClick={() => persist({ ...store, profile: { ...profile, employees: profile.employees === true ? undefined : true } })}>I have employees</button>
            <button type="button" aria-pressed={profile.employees === false} onClick={() => persist({ ...store, profile: { ...profile, employees: profile.employees === false ? undefined : false } })}>No employees</button>
          </div>
        </div>
      </section>

      {nextUp && (
        <section className={styles.nextUp} aria-label="Next deadline">
          <div className={styles.calDate} data-big><b>{at(nextUp.date).getDate()}</b><small>{at(nextUp.date).toLocaleDateString(undefined, { month: "short" })}</small></div>
          <div className={styles.rowMain}>
            <small className={styles.label}>Next deadline · {when(days(nextUp))}</small>
            <b className={styles.nextTitle}>{nextUp.title}</b>
            <small>{nextUp.detail}</small>
          </div>
          <div className={styles.actions}>
            <button type="button" className={styles.ghost} onClick={() => download(`${nextUp.id}.ics`, toIcs([nextUp]))}>Add to calendar</button>
            <button type="button" className={styles.primary} onClick={() => toggle(nextUp.id)}>Mark done</button>
          </div>
        </section>
      )}

      <div className={styles.stats}>
        <div className={styles.stat}><small>Next 30 days</small><b>{upcoming.filter((d) => days(d) <= 30).length}</b><span>deadlines</span></div>
        <div className={styles.stat}><small>Next 90 days</small><b>{upcoming.filter((d) => days(d) <= 90).length}</b><span>deadlines</span></div>
        <div className={styles.stat} data-tone={missed.length ? "red" : undefined}><small>Recently passed</small><b>{missed.length}</b><span>Not marked done</span></div>
        <div className={styles.stat} data-tone={all.some((d) => isDone(d.id)) ? "green" : undefined}><small>Done</small><b>{all.filter((d) => isDone(d.id)).length}</b><span>Checked off</span></div>
      </div>

      <section className={styles.card} aria-label="Deadlines">
        <div className={styles.toolbar}>
          <div className={styles.segment} role="group" aria-label="Which deadlines">
            {(["upcoming", "past", "done"] as View[]).map((x) => (
              <button key={x} type="button" aria-pressed={view === x} onClick={() => setView(x)}>{x === "upcoming" ? "Coming up" : x === "past" ? "Passed" : "Done"}</button>
            ))}
          </div>
          <label className={styles.search}>
            <svg {...ico} aria-hidden><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search: payroll, estimated, annual report" aria-label="Search deadlines" />
          </label>
        </div>
        <div className={styles.actions}>
          <div className={styles.pills} role="group" aria-label="Level">
            {(["all", ...SCOPES] as const).map((s) => (
              <button key={s} type="button" aria-pressed={scope === s} onClick={() => setScope(s)}>{s === "all" ? "All" : s} <span>{inView.filter((d) => s === "all" || d.scope === s).length}</span></button>
            ))}
          </div>
          <span className={styles.grow} />
          {view === "upcoming" && upcoming.length > 0 && <button type="button" className={styles.ghost} onClick={() => download("tax-deadlines.ics", toIcs(upcoming))}>Download all to calendar</button>}
          <button type="button" className={styles.ghost} onClick={() => setAdding((a) => !a)}>{adding ? "Close" : "Add your own"}</button>
        </div>

        {adding && (
          <form className={styles.addBox} aria-label="Add a deadline" onSubmit={(e) => { e.preventDefault(); addDeadline(); }}>
            <div className={styles.fields}>
              <label className={styles.field}>Name<span className={styles.input}><input value={nd.title} onChange={(e) => setNd({ ...nd, title: e.target.value })} placeholder="e.g. Quarterly sales tax" /></span></label>
              <label className={styles.field}>Date<span className={styles.input}><input type="date" value={nd.date} onChange={(e) => setNd({ ...nd, date: e.target.value })} /></span></label>
              <label className={styles.field}>Level<span className={styles.input}><select value={nd.scope} onChange={(e) => setNd({ ...nd, scope: e.target.value as TaxScope })}>{SCOPES.map((s) => <option key={s}>{s}</option>)}</select></span></label>
              <label className={styles.field}>Note (optional)<span className={styles.input}><input value={nd.detail} onChange={(e) => setNd({ ...nd, detail: e.target.value })} placeholder="Form, account, who files it" /></span></label>
            </div>
            {error && <p className={styles.warn} data-tone="red" role="alert">{error}</p>}
            <div className={styles.actions}><span className={styles.grow} /><button type="submit" className={styles.primary}>Add deadline</button></div>
          </form>
        )}

        {groups.length === 0 ? (
          <p className={styles.hint}>{view === "done" ? "Nothing marked done yet." : "No deadlines match."}</p>
        ) : groups.map((g) => (
          <div key={g.month} className={styles.monthGroup}>
            <h5>{g.month}</h5>
            <ul className={styles.rows}>
              {g.items.map((d) => {
                const n = days(d);
                const done = isDone(d.id);
                return (
                  <li key={d.id}>
                    <div className={styles.row} data-done={done || undefined}>
                      <span className={styles.calDate}><b>{at(d.date).getDate()}</b><small>{at(d.date).toLocaleDateString(undefined, { weekday: "short" })}</small></span>
                      <span className={styles.rowMain}>
                        <b>{d.title}</b>
                        <small>{d.detail || "Your deadline"}</small>
                        <span className={styles.tagLine}>
                          <span className={styles.scope} data-scope={d.scope}>{d.scope}</span>
                          {d.custom && <span className={styles.tag}>Yours</span>}
                          {d.who && <span className={styles.tag}>{d.who}</span>}
                        </span>
                      </span>
                      <span className={styles.rowEnd}>
                        <small className={styles.when} data-soon={(!done && n >= 0 && n <= 14) || undefined} data-late={(!done && n < 0) || undefined}>{done ? "Done" : when(n)}</small>
                        <span className={styles.rowBtns}>
                          {!done && n >= 0 && <button type="button" className={styles.iconBtn} aria-label={`Add ${d.title} to calendar`} title="Add to calendar" onClick={() => download(`${d.id}.ics`, toIcs([d]))}><svg {...ico}><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></svg></button>}
                          {d.custom && <button type="button" className={styles.iconBtn} aria-label={`Delete ${d.title}`} onClick={() => persist({ ...store, custom: store.custom.filter((c) => c.id !== d.id), done: store.done.filter((x) => x !== d.id) })}><svg {...ico}><path d="M6 6l12 12M18 6 6 18" /></svg></button>}
                          <button type="button" className={styles.check} aria-pressed={done} aria-label={done ? `Mark ${d.title} not done` : `Mark ${d.title} done`} onClick={() => toggle(d.id)}><svg {...ico}><path d="m5 12 5 5 9-10" /></svg></button>
                        </span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}

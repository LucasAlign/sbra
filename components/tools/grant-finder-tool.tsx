"use client";

import { useState } from "react";
import { GRANT_STATUS_LABEL, GRANT_STATUSES, NEED_LABEL, normalizeTracking, RESOURCES, searchResources, type GrantStatus, type GrantTrack, type Need } from "@/lib/local-resources";
import { loadTool, saveTool, TOOL_KEYS } from "@/lib/tool-storage";
import styles from "./business-tools.module.css";

const ico = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const TONE: Record<GrantStatus, string | undefined> = { none: undefined, interested: "blue", applied: "amber", awarded: "green", declined: "gray" };
const daysUntil = (a: string, b: string) => Math.round((new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / 86_400_000);
const fmtDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export function GrantFinderTool() {
  const [tracking, setTracking] = useState<Record<string, GrantTrack>>(() => normalizeTracking(loadTool(TOOL_KEYS.grants, {})));
  const [needs, setNeeds] = useState<Need[]>([]);
  const [query, setQuery] = useState("");
  const [trackedOnly, setTrackedOnly] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  function setTrack(name: string, patch: Partial<GrantTrack>) {
    const next = { ...tracking, [name]: { ...(tracking[name] ?? { status: "none" as GrantStatus, note: "" }), ...patch } };
    setTracking(next);
    saveTool(TOOL_KEYS.grants, next);
  }
  const statusOf = (name: string) => tracking[name]?.status ?? "none";
  const tracked = RESOURCES.filter((r) => statusOf(r.name) !== "none");
  const count = (s: GrantStatus) => tracked.filter((r) => statusOf(r.name) === s).length;
  const nextDue = tracked
    .map((r) => ({ r, due: tracking[r.name]?.due }))
    .filter((x): x is { r: typeof x.r; due: string } => Boolean(x.due) && x.due! >= today && ["interested", "applied"].includes(statusOf(x.r.name)))
    .sort((a, b) => a.due.localeCompare(b.due))[0];

  let shown = searchResources(RESOURCES, query, needs);
  if (trackedOnly) shown = shown.filter((r) => statusOf(r.name) !== "none");

  return (
    <div className={styles.bt}>
      <div className={styles.stats}>
        <div className={styles.stat}><small>Interested</small><b>{count("interested")}</b><span>Saved to look into</span></div>
        <div className={styles.stat}><small>Applied</small><b>{count("applied")}</b><span>Waiting to hear</span></div>
        <div className={styles.stat} data-tone={count("awarded") ? "green" : undefined}><small>Awarded</small><b>{count("awarded")}</b><span>Approved or accepted</span></div>
        <div className={styles.stat} data-tone={nextDue && daysUntil(today, nextDue.due) <= 14 ? "red" : undefined}><small>Next due</small><b>{nextDue ? fmtDate(nextDue.due) : "—"}</b><span>{nextDue ? nextDue.r.name : "Add a due date to track it"}</span></div>
      </div>

      <section className={styles.card} aria-label="Find help">
        <div className={styles.cardHead}><h4>What do you need?</h4>{needs.length > 0 && <button type="button" className={styles.link} onClick={() => setNeeds([])}>Clear</button>}</div>
        <div className={styles.chips} role="group" aria-label="What do you need?">
          {(Object.keys(NEED_LABEL) as Need[]).map((n) => (
            <button key={n} type="button" aria-pressed={needs.includes(n)} onClick={() => setNeeds(needs.includes(n) ? needs.filter((x) => x !== n) : [...needs, n])}>
              {NEED_LABEL[n]} <small>{RESOURCES.filter((r) => r.needs.includes(n)).length}</small>
            </button>
          ))}
        </div>
        <div className={styles.toolbar}>
          <label className={styles.search}>
            <svg {...ico} aria-hidden><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Try: money for equipment, free mentor, startup" aria-label="Search resources" />
            {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}><svg {...ico}><path d="M6 6l12 12M18 6 6 18" /></svg></button>}
          </label>
          <div className={styles.pills} role="group" aria-label="Show">
            <button type="button" aria-pressed={!trackedOnly} onClick={() => setTrackedOnly(false)}>All <span>{RESOURCES.length}</span></button>
            <button type="button" aria-pressed={trackedOnly} onClick={() => setTrackedOnly(true)}>Tracking <span>{tracked.length}</span></button>
          </div>
        </div>
      </section>

      {shown.length === 0 ? (
        <div className={styles.empty}>
          <strong>Nothing matches</strong>
          <p>{trackedOnly ? "You're not tracking anything yet. Set a status on a program to keep track of it." : "Try fewer words, or clear the needs above."}</p>
        </div>
      ) : (
        <ul className={styles.resources}>
          {shown.map((r) => {
            const t = tracking[r.name] ?? { status: "none" as GrantStatus, note: "" };
            return (
              <li key={r.name} className={styles.resource} data-tracked={t.status !== "none" || undefined}>
                <div className={styles.goalHead}>
                  <div className={styles.rowMain}>
                    <b>{r.name}</b>
                    <small>{r.org}</small>
                  </div>
                  <span className={styles.scope} data-scope={r.type}>{r.type}</span>
                </div>
                <p className={styles.resDetail}>{r.detail}</p>
                <span className={styles.tagLine}>
                  <span className={styles.tag}>{r.area === "Berks" ? "Berks County" : r.area === "PA" ? "Pennsylvania" : "Nationwide"}</span>
                  {r.free && <span className={styles.tag} data-good>Free</span>}
                  {r.amount && <span className={styles.tag}>{r.amount}</span>}
                  {r.needs.map((n) => <span key={n} className={styles.tag} data-match={needs.includes(n) || undefined}>{NEED_LABEL[n]}</span>)}
                </span>
                <div className={styles.trackRow}>
                  <span className={styles.input} data-tone={TONE[t.status]}>
                    <select aria-label={`Status for ${r.name}`} value={t.status} onChange={(e) => setTrack(r.name, { status: e.target.value as GrantStatus })}>
                      {GRANT_STATUSES.map((s) => <option key={s} value={s}>{GRANT_STATUS_LABEL[s]}</option>)}
                    </select>
                  </span>
                  {t.status !== "none" && (
                    <>
                      <span className={styles.input}><input type="date" aria-label={`Due date for ${r.name}`} value={t.due ?? ""} onChange={(e) => setTrack(r.name, { due: e.target.value })} /></span>
                      <span className={`${styles.input} ${styles.noteInput}`}><input aria-label={`Notes for ${r.name}`} value={t.note} placeholder="Contact, amount, next step" onChange={(e) => setTrack(r.name, { note: e.target.value })} /></span>
                    </>
                  )}
                  <a className={styles.ghost} href={r.url} target="_blank" rel="noreferrer">Visit<svg {...ico} aria-hidden><path d="M7 17 17 7M9 7h8v8" /></svg></a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className={styles.hint}>A starter list of real programs. Check current eligibility and deadlines on each site before you apply. What you track is saved on this device.</p>
    </div>
  );
}

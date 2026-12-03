"use client";

import { useEffect, useRef, useState } from "react";
import type { SupportRequest } from "@/lib/types";
import { sbraSupportResources, type SbraSupportResource } from "@/lib/sbra-content";
import { isMemberBenefit } from "@/components/savings/instant-savings";
import { SbraMark } from "@/components/launch/sbra-mark";
import styles from "./support-page.module.css";

const ico = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Icon = {
  phone: <svg viewBox="0 0 24 24" {...ico}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z" /></svg>,
  mail: <svg viewBox="0 0 24 24" {...ico}><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m4 7 8 6 8-6" /></svg>,
  out: <svg viewBox="0 0 24 24" {...ico}><path d="M7 17 17 7M9 7h8v8" /></svg>,
  search: <svg viewBox="0 0 24 24" {...ico}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>,
  close: <svg viewBox="0 0 24 24" {...ico}><path d="M6 6l12 12M18 6 6 18" /></svg>,
  send: <svg viewBox="0 0 24 24" {...ico}><path d="M4 12 20 4l-6 16-3-7z" /><path d="m11 13 9-9" /></svg>,
  lock: <svg viewBox="0 0 24 24" {...ico}><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>
};

const GROUPS: Record<SbraSupportResource["group"], { accent: string; icon: React.ReactNode }> = {
  "Get help": { accent: "#ff8a8e", icon: <svg viewBox="0 0 24 24" {...ico}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.5" /><path d="m6 6 3.5 3.5M18 6l-3.5 3.5M6 18l3.5-3.5M18 18l-3.5-3.5" /></svg> },
  "Member programs": { accent: "#8fc4f0", icon: <svg viewBox="0 0 24 24" {...ico}><path d="m12 3.5 2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z" /></svg> },
  "Promote your business": { accent: "#f7d744", icon: <svg viewBox="0 0 24 24" {...ico}><path d="M4 10v4h3l6 4V6L7 10z" /><path d="M16.5 9a4 4 0 0 1 0 6" /></svg> },
  "Benefits & policies": { accent: "#c9cfd7", icon: <svg viewBox="0 0 24 24" {...ico}><path d="M6.5 3.5h7l4 4v13h-11z" /><path d="M13.5 3.5v4h4M9 12h6M9 15.5h6" /></svg> }
};

const RESOURCES = sbraSupportResources.filter((r) => !isMemberBenefit(r));

function statusTone(status: string) {
  if (/resolv|closed|done|complete/i.test(status)) return "done";
  if (/progress|review|reply|assigned/i.test(status)) return "working";
  return "new";
}

export function SupportPage({
  requests,
  categories,
  selectedCategory,
  detail,
  onCategory,
  onDetail,
  onCreateRequest,
  focusRequest,
  onRequestFocused
}: {
  requests: SupportRequest[];
  categories: string[];
  selectedCategory: string;
  detail: string;
  onCategory: (value: string) => void;
  onDetail: (value: string) => void;
  onCreateRequest: () => void;
  focusRequest: boolean;
  onRequestFocused: () => void;
}) {
  const requestRef = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("All");

  useEffect(() => {
    if (!focusRequest) return;
    const frame = requestAnimationFrame(() => {
      requestRef.current?.focus();
      requestRef.current?.closest("section")?.scrollIntoView({ block: "start" });
      onRequestFocused();
    });
    return () => cancelAnimationFrame(frame);
  }, [focusRequest, onRequestFocused]);

  const groups = ["All", ...new Set(RESOURCES.map((r) => r.group))];
  const needle = query.trim().toLowerCase();
  const shown = RESOURCES.filter((r) => (group === "All" || r.group === group) && (!needle || `${r.title} ${r.description}`.toLowerCase().includes(needle)));
  const topics = categories.includes(selectedCategory) ? categories : [selectedCategory, ...categories];

  return (
    <div className={styles.page}>
      {/* ------------------------------------------------ contact strip */}
      <section className={styles.contact} aria-label="Contact SBRA">
        <span className={styles.mark} aria-hidden><SbraMark /></span>
        <div className={styles.contactCopy}>
          <b>Talk to the SBRA team</b>
          <span>Help with your membership, benefits or your next opportunity.</span>
        </div>
        <div className={styles.contactActions}>
          <a href="tel:+18148087272">{Icon.phone}<span>814-808-7272</span></a>
          <a href="mailto:gseibert@sbrassociation.com">{Icon.mail}<span>Email</span></a>
          <a href="https://www.sbrassociation.com/contact" target="_blank" rel="noreferrer">{Icon.out}<span>Contact page</span></a>
        </div>
      </section>

      {/* ------------------------------------------------ request + status */}
      <div className={styles.split}>
        <section className={styles.card} aria-labelledby="req-h">
          <h3 id="req-h">{selectedCategory === "Event proposal" ? "Propose an event" : "Send a request"}</h3>
          <p className={styles.sub}>Pick a topic and tell us what you need. Staff reply to your member email.</p>
          <div className={styles.topics} role="radiogroup" aria-label="Request topic">
            {topics.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={c === selectedCategory} onClick={() => onCategory(c)}>{c}</button>
            ))}
          </div>
          <textarea
            ref={requestRef}
            className={styles.textarea}
            aria-label="Support request detail"
            placeholder="What happened, what you need, and any deadline…"
            value={detail}
            onChange={(e) => onDetail(e.target.value)}
          />
          <button type="button" className={styles.send} onClick={onCreateRequest} disabled={!detail.trim()}>
            {Icon.send}Send to SBRA staff
          </button>
        </section>

        <section className={styles.card} aria-labelledby="mine-h">
          <h3 id="mine-h">Your requests <span className={styles.count}>{requests.length}</span></h3>
          {requests.length ? (
            <ul className={styles.requests}>
              {requests.map((r) => (
                <li key={r.id}>
                  <div>
                    <b>{r.title}</b>
                    <small>{r.detail}</small>
                    {r.adminReply && <p className={styles.reply}><span>SBRA:</span> {r.adminReply}</p>}
                  </div>
                  <span className={styles.status} data-tone={statusTone(r.status)}>{r.status}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.sub}>No requests yet. Anything you send shows up here with its status.</p>
          )}
        </section>
      </div>

      {/* ------------------------------------------------ programs */}
      <section className={styles.programs} aria-labelledby="prog-h">
        <header>
          <h3 id="prog-h">SBRA programs & resources</h3>
          <label className={styles.search}>
            {Icon.search}
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search programs…" aria-label="Search programs and resources" />
            {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>{Icon.close}</button>}
          </label>
        </header>
        <div className={styles.chips}>
          {groups.map((g) => (
            <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}
              style={g !== "All" ? { ["--accent" as string]: GROUPS[g as SbraSupportResource["group"]].accent } : undefined}>
              {g !== "All" && <i className={styles.dot} />}{g}
            </button>
          ))}
        </div>
        {shown.length ? (
          <ul className={styles.list}>
            {shown.map((r) => (
              <li key={r.url}>
                <a className={styles.row} href={r.url} target="_blank" rel="noreferrer" style={{ ["--accent" as string]: GROUPS[r.group].accent }}>
                  <span className={styles.icon} aria-hidden>{GROUPS[r.group].icon}</span>
                  <span className={styles.text}>
                    <b>{r.title}{r.access && <em title={r.access}>{Icon.lock}Members</em>}</b>
                    <small>{r.description}</small>
                  </span>
                  <span className={styles.out} aria-hidden>{Icon.out}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <div className={styles.empty}>
            <p>Nothing matches that search.</p>
            <button type="button" onClick={() => { setQuery(""); setGroup("All"); }}>Clear search</button>
          </div>
        )}
      </section>
    </div>
  );
}

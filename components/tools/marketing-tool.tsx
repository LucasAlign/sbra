"use client";

import { useMemo, useState } from "react";
import {
  buildDrafts,
  contentActions,
  contentKinds,
  contentTones,
  lengthNote,
  type ContentAction,
  type ContentKind,
  type ContentTone
} from "@/lib/marketing-drafts";
import { loadTool, saveTool, TOOL_KEYS } from "@/lib/tool-storage";
import type { Business, Member } from "@/lib/types";
import styles from "./business-tools.module.css";

type SavedDraft = { id: string; kind: ContentKind; text: string; date: string };

const ico = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const CopyIcon = <svg {...ico}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></svg>;
const SaveIcon = <svg {...ico}><path d="M6 4h12v16l-6-4-6 4z" /></svg>;
const CheckIcon = <svg {...ico}><path d="m6 12.5 4 4 8-9" /></svg>;

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function MarketingTool({ currentBusiness, currentMember, onRequestAi }: { currentBusiness?: Business; currentMember?: Member; onRequestAi: () => void }) {
  const [kind, setKind] = useState<ContentKind>("social");
  const [tone, setTone] = useState<ContentTone>("friendly");
  const [business, setBusiness] = useState(currentBusiness?.name ?? "");
  const [topic, setTopic] = useState(currentBusiness?.servicesOffered?.split(",")[0]?.trim() ?? "");
  const [details, setDetails] = useState("");
  const [action, setAction] = useState<ContentAction>(currentMember?.phone ? "call" : currentBusiness?.website ? "website" : "message");
  const [variant, setVariant] = useState(0);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedDraft[]>(() => loadTool<SavedDraft[]>(TOOL_KEYS.marketing, []));
  const [savedFilter, setSavedFilter] = useState<"all" | ContentKind>("all");
  const [openSaved, setOpenSaved] = useState<string | null>(null);

  const drafts = useMemo(
    () => buildDrafts({ kind, tone, business, topic, details, action, phone: currentMember?.phone, website: currentBusiness?.website, city: currentBusiness?.city }),
    [kind, tone, business, topic, details, action, currentMember?.phone, currentBusiness?.website, currentBusiness?.city]
  );
  // Rotate which draft leads so "More ideas" shows a different order.
  const ordered = drafts.map((_, i) => drafts[(i + variant) % drafts.length]);
  const kindMeta = contentKinds.find((k) => k.key === kind)!;
  const detailsHint: Record<ContentKind, string> = {
    social: "Anything specific? e.g. new spring hours, a recent project",
    email: "What's new? e.g. now booking for the holidays",
    promo: "The offer, e.g. 20% off through May 31",
    event: "When and where, e.g. Thursday, June 5, 5 to 7 pm at our shop",
    referral: "Who's a great fit, e.g. new homeowners, restaurants",
    review: "Optional, e.g. a link to your Google reviews page"
  };

  function persist(next: SavedDraft[]) {
    setSaved(next);
    saveTool(TOOL_KEYS.marketing, next);
  }
  async function copy(key: string, text: string) {
    if (await copyText(text)) {
      setCopied(key);
      window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500);
    }
  }
  const isSaved = (text: string) => saved.some((s) => s.text === text);
  const shownSaved = saved.filter((s) => savedFilter === "all" || s.kind === savedFilter);
  const savedKinds = contentKinds.filter((k) => saved.some((s) => s.kind === k.key));

  return (
    <div className={styles.bt}>
      <section className={styles.card} aria-label="What to write">
        <div className={styles.kinds} role="group" aria-label="What do you need?">
          {contentKinds.map((k) => (
            <button key={k.key} type="button" aria-pressed={kind === k.key} onClick={() => { setKind(k.key); setVariant(0); }}>
              <b>{k.label}</b>
              <small>{k.hint}</small>
            </button>
          ))}
        </div>
        <div className={styles.fields}>
          <label className={styles.field}>Your business<span className={styles.input}><input value={business} onChange={(e) => setBusiness(e.target.value)} placeholder="Business name" /></span></label>
          <label className={styles.field}>{kind === "review" ? "What you did for them" : "What it's about"}<span className={styles.input}><input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. tax planning, spring cleanups" /></span></label>
          <label className={`${styles.field} ${styles.full}`}>Details<span className={styles.input}><input value={details} onChange={(e) => setDetails(e.target.value)} placeholder={detailsHint[kind]} /></span></label>
          <div className={styles.field}>
            Tone
            <div className={styles.segment} role="group" aria-label="Tone">
              {contentTones.map((t) => <button key={t.key} type="button" aria-pressed={tone === t.key} onClick={() => setTone(t.key)}>{t.label}</button>)}
            </div>
          </div>
          {kind !== "referral" && kind !== "review" && (
            <label className={styles.field}>
              Ask them to
              <span className={styles.input}>
                <select value={action} onChange={(e) => setAction(e.target.value as ContentAction)}>
                  {contentActions.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
                </select>
              </span>
            </label>
          )}
        </div>
      </section>

      <section className={styles.drafts} aria-label={`${kindMeta.label} drafts`} aria-live="polite">
        <div className={styles.cardHead}>
          <h4>{ordered.length} drafts · edit before you post</h4>
          <button type="button" className={styles.link} onClick={() => { setVariant((v) => v + 1); setEdits({}); }}>Shuffle order</button>
        </div>
        {ordered.map((generated, i) => {
          const key = `${kind}:${tone}:${i}:${generated}`;
          const text = edits[key] ?? generated;
          return (
            <article className={styles.draft} key={key}>
              <textarea
                className={styles.textarea}
                aria-label={`Draft ${i + 1}`}
                value={text}
                rows={Math.min(14, Math.max(3, Math.ceil(text.length / 70) + (text.match(/\n/g)?.length ?? 0)))}
                onChange={(e) => setEdits({ ...edits, [key]: e.target.value })}
              />
              <div className={styles.draftFoot}>
                <small>{lengthNote(text)}{edits[key] !== undefined && edits[key] !== generated ? " · edited" : ""}</small>
                <button type="button" className={styles.ghost} onClick={() => copy(key, text)}>{copied === key ? <>{CheckIcon} Copied</> : <>{CopyIcon} Copy</>}</button>
                <button type="button" className={styles.ghost} disabled={isSaved(text)} onClick={() => persist([{ id: `d-${Date.now()}`, kind, text, date: new Date().toISOString().slice(0, 10) }, ...saved])}>
                  {isSaved(text) ? <>{CheckIcon} Saved</> : <>{SaveIcon} Save</>}
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {saved.length > 0 && (
        <section className={styles.card} aria-label="Saved drafts">
          <div className={styles.cardHead}><h4>Saved · {saved.length}</h4></div>
          {savedKinds.length > 1 && (
            <div className={styles.pills} role="group" aria-label="Filter saved drafts">
              <button type="button" aria-pressed={savedFilter === "all"} onClick={() => setSavedFilter("all")}>All <span>{saved.length}</span></button>
              {savedKinds.map((k) => (
                <button key={k.key} type="button" aria-pressed={savedFilter === k.key} onClick={() => setSavedFilter(k.key)}>{k.label} <span>{saved.filter((s) => s.kind === k.key).length}</span></button>
              ))}
            </div>
          )}
          <div className={styles.saved}>
            {shownSaved.map((s) => (
              <div className={styles.savedItem} key={s.id} data-open={openSaved === s.id || undefined}>
                <div className={styles.savedMeta}>
                  <span className={styles.tag}>{contentKinds.find((k) => k.key === s.kind)?.label ?? s.kind}</span>
                  <span>{s.date}</span>
                </div>
                <p>{s.text}</p>
                <div className={styles.actions}>
                  <button type="button" className={styles.link} onClick={() => setOpenSaved(openSaved === s.id ? null : s.id)}>{openSaved === s.id ? "Show less" : "Show all"}</button>
                  <span className={styles.grow} />
                  <button type="button" className={styles.ghost} onClick={() => copy(s.id, s.text)}>{copied === s.id ? <>{CheckIcon} Copied</> : <>{CopyIcon} Copy</>}</button>
                  <button type="button" className={styles.danger} onClick={() => persist(saved.filter((x) => x.id !== s.id))}>Remove</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className={styles.aiNote}>
        <span>These drafts come from proven templates. Want AI to write in your own voice?</span>
        <button type="button" className={styles.link} onClick={onRequestAi}>Request AI drafts</button>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { blankLabel, DOC_TEMPLATES, fillBlanks, findBlanks, prefill, searchTemplates, splitBlanks, type SavedDoc } from "@/lib/doc-templates";
import { loadTool, saveTool, TOOL_KEYS } from "@/lib/tool-storage";
import type { Business, Member } from "@/lib/types";
import styles from "./business-tools.module.css";

type Draft = { id: string | null; name: string; source: string; values: Record<string, string> };
const ico = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const fmtDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

export function DocTemplatesTool({ currentBusiness, currentMember }: { currentBusiness?: Business; currentMember?: Member }) {
  const today = new Date().toISOString().slice(0, 10);
  const ctx = { business: currentBusiness?.name, name: currentMember?.name, email: currentMember?.email, phone: currentMember?.phone, today };
  const [saved, setSaved] = useState<SavedDoc[]>(() => loadTool<SavedDoc[]>(TOOL_KEYS.docs, []));
  const [draft, setDraft] = useState<Draft | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [mode, setMode] = useState<"fill" | "text">("fill");
  const [show, setShow] = useState<"edit" | "preview">("edit");
  const [note, setNote] = useState("");

  const persist = (next: SavedDoc[]) => { setSaved(next); saveTool(TOOL_KEYS.docs, next); };
  const flash = (msg: string) => { setNote(msg); window.setTimeout(() => setNote(""), 1800); };
  function open(d: Draft) { setDraft(d); setMode("fill"); setShow("edit"); setNote(""); }

  if (draft) {
    const blanks = findBlanks(draft.source);
    const text = fillBlanks(draft.source, draft.values);
    const left = findBlanks(text).length;
    const setValue = (k: string, v: string) => setDraft({ ...draft, values: { ...draft.values, [k]: v } });
    function save() {
      const doc: SavedDoc = { id: draft!.id ?? `doc-${Date.now()}`, name: draft!.name.trim() || "Untitled document", body: text, date: today, source: draft!.source, values: draft!.values };
      persist(draft!.id ? saved.map((d) => (d.id === doc.id ? doc : d)) : [doc, ...saved]);
      setDraft({ ...draft!, id: doc.id });
      flash("Saved");
    }
    async function copy() {
      try { await navigator.clipboard.writeText(text); flash("Copied"); } catch { flash("Select the text to copy it"); }
    }
    function downloadTxt() {
      const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(draft!.name || "document").replace(/[^\w -]+/g, "").trim() || "document"}.txt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    return (
      <div className={styles.bt}>
        <div className={`${styles.editorBar} no-print`}>
          <button type="button" className={styles.ghost} onClick={() => setDraft(null)}>
            <svg {...ico} aria-hidden><path d="m15 6-6 6 6 6" /></svg> Templates
          </button>
          <span className={`${styles.input} ${styles.nameInput}`}><input aria-label="Document name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></span>
          <span className={styles.grow} />
          {note && <span className={styles.savedNote} role="status">{note}</span>}
          <button type="button" className={styles.ghost} onClick={copy}>Copy</button>
          <button type="button" className={styles.ghost} onClick={downloadTxt}>Download</button>
          <button type="button" className={styles.ghost} onClick={() => window.print()}>Print</button>
          <button type="button" className={styles.primary} onClick={save}>{draft.id ? "Save changes" : "Save"}</button>
        </div>

        <div className={`${styles.segment} ${styles.mobileToggle} no-print`} role="group" aria-label="Show">
          <button type="button" aria-pressed={show === "edit"} onClick={() => setShow("edit")}>Fill in</button>
          <button type="button" aria-pressed={show === "preview"} onClick={() => setShow("preview")}>Preview</button>
        </div>

        <div className={styles.editor} data-show={show}>
          <section className={`${styles.card} ${styles.stack} no-print`} aria-label="Fill in the blanks">
            <div className={styles.segment} role="tablist" aria-label="Edit by">
              <button type="button" role="tab" aria-selected={mode === "fill"} onClick={() => setMode("fill")}>Fill in the blanks</button>
              <button type="button" role="tab" aria-selected={mode === "text"} onClick={() => setMode("text")}>Edit the wording</button>
            </div>
            {mode === "fill" ? (
              <>
                <p className={styles.hint}>{blanks.length === 0 ? "No blanks left in this document." : left === 0 ? "All blanks filled. Check the preview, then save or print." : `${left} of ${blanks.length} blanks left. Your name, business and today's date are filled in from your profile.`}</p>
                {blanks.length > 0 && (
                  <div className={styles.fields}>
                    {blanks.map((b) => {
                      const long = b.length > 22 || /DESCRIBE|GOAL|STEP|DELIVERABLE|WHAT /.test(b);
                      return (
                        <label key={b} className={`${styles.field} ${long ? styles.full : ""}`}>
                          <span className={styles.blankName} data-empty={!draft.values[b]?.trim() || undefined}>{blankLabel(b)}</span>
                          <span className={styles.input}><input value={draft.values[b] ?? ""} onChange={(e) => setValue(b, e.target.value)} placeholder={blankLabel(b)} /></span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <>
                <p className={styles.hint}>Change any wording. Put a new blank in square brackets, like [PROJECT NAME], and it will show up in the fill-in form.</p>
                <textarea className={styles.textarea} aria-label="Document text" rows={18} value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value })} />
              </>
            )}
            <p className={styles.warn}>A starting point, not legal advice. Have important agreements reviewed by an attorney.</p>
          </section>

          <div className={styles.previewWrap}>
            <article className={`${styles.paper} ${styles.docPaper} tool-print`} id="doc-print" aria-label="Preview">
              {splitBlanks(text).map((part, i) => (part.blank ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>))}
            </article>
          </div>
        </div>
      </div>
    );
  }

  const categories = ["All", ...Array.from(new Set(DOC_TEMPLATES.map((t) => t.category)))];
  const shown = searchTemplates(DOC_TEMPLATES, query).filter((t) => category === "All" || t.category === category);
  const q = query.trim().toLowerCase();
  const savedShown = saved.filter((d) => !q || `${d.name} ${d.body}`.toLowerCase().includes(q));

  return (
    <div className={styles.bt}>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <svg {...ico} aria-hidden><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></svg>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search: agreement, invoice, review, thank you" aria-label="Search templates" />
          {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}><svg {...ico}><path d="M6 6l12 12M18 6 6 18" /></svg></button>}
        </label>
        <div className={styles.pills} role="group" aria-label="Category">
          {categories.map((c) => (
            <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}>{c} <span>{c === "All" ? DOC_TEMPLATES.length : DOC_TEMPLATES.filter((t) => t.category === c).length}</span></button>
          ))}
        </div>
      </div>

      {savedShown.length > 0 && (
        <section className={styles.card} aria-label="Your documents">
          <div className={styles.cardHead}><h4>Your documents · {saved.length}</h4></div>
          <ul className={styles.rows}>
            {savedShown.map((d) => {
              const left = findBlanks(d.body).length;
              return (
                <li key={d.id}>
                  <div className={styles.row}>
                    <button type="button" className={styles.rowLink} onClick={() => open({ id: d.id, name: d.name, source: d.source ?? d.body, values: d.values ?? {} })}>
                      <span className={styles.docType}>DOC</span>
                      <span className={styles.rowMain}><b>{d.name}</b><small>Saved {fmtDate(d.date)}</small></span>
                    </button>
                    <span className={styles.status} data-tone={left ? "amber" : "green"}>{left ? `${left} blanks left` : "Ready"}</span>
                    <button type="button" className={styles.iconBtn} aria-label={`Delete ${d.name}`} onClick={() => { if (window.confirm(`Delete “${d.name}”?`)) persist(saved.filter((x) => x.id !== d.id)); }}>
                      <svg {...ico}><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {shown.length === 0 ? (
        <div className={styles.empty}><strong>No templates match</strong><p>Try another word, or pick All.</p></div>
      ) : (
        <ul className={styles.templates}>
          {shown.map((t) => {
            const blanks = findBlanks(t.body);
            const auto = Object.keys(prefill(blanks, ctx)).length;
            return (
              <li key={t.id}>
                <button type="button" className={styles.template} onClick={() => open({ id: null, name: t.name, source: t.body, values: prefill(blanks, ctx) })}>
                  <span className={styles.tag}>{t.category}</span>
                  <b>{t.name}</b>
                  <small>{t.summary}</small>
                  <em>{blanks.length - auto} blanks to fill{auto ? ` · ${auto} filled for you` : ""}</em>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className={styles.hint}>Starter templates, not legal advice. Saved documents stay on this device.</p>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import {
  addDaysIso,
  blankItem,
  copyInvoiceDoc,
  docMatchesView,
  invoiceStatuses,
  invoiceSummary,
  invoiceTotals,
  isOverdue,
  knownClients,
  newInvoiceDoc,
  normalizeInvoiceStore,
  PAYMENT_TERMS,
  type DocView,
  type InvoiceDocType,
  type InvoiceItem,
  type InvoiceStatus,
  type InvoiceStore,
  type SavedInvoice
} from "@/lib/invoice";
import { invoiceReadinessError } from "@/lib/member-validation";
import { money, num } from "@/lib/pricing";
import { loadTool, saveTool, TOOL_KEYS } from "@/lib/tool-storage";
import type { Business, Member } from "@/lib/types";
import styles from "./business-tools.module.css";

const ico = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Icon = {
  search: <svg {...ico}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>,
  plus: <svg {...ico}><path d="M12 5v14M5 12h14" /></svg>,
  close: <svg {...ico}><path d="M6 6l12 12M18 6 6 18" /></svg>,
  back: <svg {...ico}><path d="m15 6-6 6 6 6" /></svg>,
  print: <svg {...ico}><path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v6H7z" /></svg>,
  copy: <svg {...ico}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></svg>,
  trash: <svg {...ico}><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg>
};

const fmtDate = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "");
const cents = (n: number) => money(n, { cents: true });

export function InvoiceTool({ currentMember, currentBusiness }: { currentMember?: Member; currentBusiness?: Business }) {
  const today = new Date().toISOString().slice(0, 10);
  const [store, setStore] = useState<InvoiceStore>(() =>
    normalizeInvoiceStore(loadTool<unknown>(TOOL_KEYS.invoice, {}), {
      fromName: currentBusiness?.name ?? "",
      fromContact: [currentBusiness?.address, currentBusiness?.city, currentMember?.email, currentMember?.phone].filter(Boolean).join(" · ")
    })
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [view, setView] = useState<DocView>("all");
  const [query, setQuery] = useState("");

  function persist(next: InvoiceStore) {
    setStore(next);
    saveTool(TOOL_KEYS.invoice, next);
  }
  function create(type: InvoiceDocType) {
    const { store: next, doc } = newInvoiceDoc(store, type, today);
    persist(next);
    setEditingId(doc.id);
  }

  const editing = store.docs.find((d) => d.id === editingId);
  if (editing) {
    return (
      <Editor
        key={editing.id}
        doc={editing}
        store={store}
        today={today}
        onBack={() => setEditingId(null)}
        onChange={(patch, alsoProfile) => persist({
          ...store,
          profile: alsoProfile ? { fromName: patch.fromName ?? store.profile.fromName, fromContact: patch.fromContact ?? store.profile.fromContact } : store.profile,
          docs: store.docs.map((d) => {
            if (d.id !== editing.id) return d;
            const updated = { ...d, ...patch };
            // Editing a sent or paid document so it is incomplete puts it back to draft.
            return updated.status !== "draft" && invoiceReadinessError(updated) ? { ...updated, status: "draft" as const } : updated;
          })
        })}
        onCopy={(asInvoice) => { const r = copyInvoiceDoc(store, editing, today, asInvoice); persist(r.store); setEditingId(r.doc.id); }}
        onDelete={() => { if (!window.confirm(`Delete ${editing.docType.toLowerCase()} ${editing.number}?`)) return; persist({ ...store, docs: store.docs.filter((d) => d.id !== editing.id) }); setEditingId(null); }}
      />
    );
  }

  const summary = invoiceSummary(store.docs, today);
  const q = query.trim().toLowerCase();
  const searched = store.docs.filter((d) => !q || `${d.docType} ${d.number} ${d.toName} ${d.toContact} ${d.notes} ${d.items.map((i) => i.desc).join(" ")}`.toLowerCase().includes(q));
  const views: Array<[DocView, string]> = [["all", "All"], ["draft", "Drafts"], ["sent", "Sent"], ["overdue", "Overdue"], ["paid", "Paid"], ["quotes", "Quotes"]];
  const shown = searched.filter((d) => docMatchesView(d, view, today)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

  return (
    <div className={styles.bt}>
      <div className={styles.stats}>
        <div className={styles.stat}><small>Owed to you</small><b>{money(summary.outstanding)}</b><span>Sent, not yet paid</span></div>
        <div className={styles.stat} data-tone={summary.overdue > 0 ? "red" : undefined}><small>Overdue</small><b>{money(summary.overdue)}</b><span>{summary.overdueCount ? `${summary.overdueCount} past due` : "Nothing late"}</span></div>
        <div className={styles.stat} data-tone={summary.paidThisYear > 0 ? "green" : undefined}><small>Paid in {today.slice(0, 4)}</small><b>{money(summary.paidThisYear)}</b><span>Invoices marked paid</span></div>
        <div className={styles.stat}><small>Open quotes</small><b>{money(summary.quotesOpen)}</b><span>Waiting on a yes</span></div>
      </div>

      <div className={styles.actions}>
        <label className={styles.search}>
          {Icon.search}
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by client, number or item" aria-label="Search documents" />
          {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>{Icon.close}</button>}
        </label>
        <button type="button" className={styles.primary} onClick={() => create("Invoice")}>{Icon.plus} New invoice</button>
        <button type="button" className={styles.ghost} onClick={() => create("Quote")}>{Icon.plus} New quote</button>
      </div>

      {store.docs.length > 0 && (
        <div className={styles.pills} role="group" aria-label="Show">
          {views.map(([key, label]) => {
            const n = searched.filter((d) => docMatchesView(d, key, today)).length;
            if (key === "overdue" && !n) return null;
            return <button key={key} type="button" aria-pressed={view === key} data-tone={key === "overdue" ? "red" : undefined} onClick={() => setView(key)}>{label} <span>{n}</span></button>;
          })}
        </div>
      )}

      {shown.length ? (
        <ul className={styles.rows}>
          {shown.map((d) => {
            const overdue = isOverdue(d, today);
            const status = overdue ? "overdue" : d.status;
            return (
              <li key={d.id}>
                <button type="button" className={styles.row} onClick={() => setEditingId(d.id)}>
                  <span className={styles.docType} data-type={d.docType} aria-hidden>{d.docType === "Quote" ? "QTE" : "INV"}</span>
                  <span className={styles.rowMain}>
                    <b>{d.toName || "No client yet"}</b>
                    <small>{d.docType} #{d.number} · {fmtDate(d.date)}{d.docType === "Invoice" && d.dueDate && d.status !== "paid" ? ` · due ${fmtDate(d.dueDate)}` : ""}</small>
                  </span>
                  <span className={styles.rowEnd}>
                    <b>{cents(invoiceTotals(d).total)}</b>
                    <span className={styles.badge} data-status={status}>{overdue ? "Overdue" : d.docType === "Quote" && d.status === "paid" ? "Accepted" : invoiceStatuses.find((s) => s.key === d.status)?.label}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : store.docs.length ? (
        <div className={styles.empty}>
          <strong>Nothing matches</strong>
          <button type="button" className={styles.link} onClick={() => { setQuery(""); setView("all"); }}>Show all documents</button>
        </div>
      ) : (
        <div className={styles.empty}>
          <strong>Send your first invoice in a couple of minutes</strong>
          <p>Add the client and what you did, and a clean, printable invoice builds as you type. Save it as a PDF to email, then mark it sent and paid so you always know who owes you.</p>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={() => create("Invoice")}>{Icon.plus} New invoice</button>
            <button type="button" className={styles.ghost} onClick={() => create("Quote")}>{Icon.plus} New quote</button>
          </div>
        </div>
      )}
      <p className={styles.hint}>Invoices and quotes are saved on this device.</p>
    </div>
  );
}

// ------------------------------------------------------------------ editor

function Editor({ doc, store, today, onBack, onChange, onCopy, onDelete }: {
  doc: SavedInvoice; store: InvoiceStore; today: string;
  onBack: () => void;
  onChange: (patch: Partial<SavedInvoice>, alsoProfile?: boolean) => void;
  onCopy: (asInvoice: boolean) => void;
  onDelete: () => void;
}) {
  const [show, setShow] = useState<"edit" | "preview">("edit");
  const [tried, setTried] = useState(false);
  const [editingFrom, setEditingFrom] = useState(!doc.fromName.trim());
  const clients = useMemo(() => knownClients(store.docs.filter((d) => d.id !== doc.id)), [store.docs, doc.id]);
  const { subtotal, tax, total } = invoiceTotals(doc);
  const readiness = invoiceReadinessError(doc);
  const setItems = (items: InvoiceItem[]) => onChange({ items });
  const setItem = (id: string, patch: Partial<InvoiceItem>) => setItems(doc.items.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const isQuote = doc.docType === "Quote";
  const statusLabel = (s: InvoiceStatus) => (s === "draft" ? "Draft" : s === "sent" ? "Sent" : isQuote ? "Accepted" : "Paid");

  function setStatus(s: InvoiceStatus) {
    if (s !== "draft" && readiness) { setTried(true); return; }
    onChange({ status: s, paidAt: s === "paid" ? today : undefined });
  }

  return (
    <div className={styles.bt}>
      <div className={styles.editorBar}>
        <button type="button" className={styles.ghost} onClick={onBack}>{Icon.back} All documents</button>
        <h3>{doc.docType} #{doc.number}{doc.toName ? ` · ${doc.toName}` : ""}</h3>
        <button type="button" className={styles.primary} onClick={() => window.print()}>{Icon.print} Print / PDF</button>
      </div>

      <div className={styles.segment} role="group" aria-label="Status">
        {invoiceStatuses.map((s) => (
          <button key={s.key} type="button" aria-pressed={doc.status === s.key} onClick={() => setStatus(s.key)}>{statusLabel(s.key)}</button>
        ))}
      </div>
      {tried && readiness && <p className={styles.warn} role="alert">{readiness}</p>}

      <div className={`${styles.segment} ${styles.mobileToggle}`} role="tablist" aria-label="View">
        <button type="button" role="tab" aria-selected={show === "edit"} onClick={() => setShow("edit")}>Edit</button>
        <button type="button" role="tab" aria-selected={show === "preview"} onClick={() => setShow("preview")}>Preview</button>
      </div>

      <div className={styles.editor} data-show={show}>
        <div className={styles.stack}>
          <section className={styles.card} aria-label="Client">
            <div className={styles.cardHead}><h4>{isQuote ? "Quote for" : "Bill to"}</h4></div>
            <div className={styles.fields}>
              <label className={`${styles.field} ${styles.full}`}>
                Client name
                <span className={styles.input}>
                  <input list="invoice-clients" value={doc.toName} placeholder="Business or person" onChange={(e) => {
                    const known = clients.find((c) => c.name.toLowerCase() === e.target.value.trim().toLowerCase());
                    onChange(known && !doc.toContact ? { toName: e.target.value, toContact: known.contact } : { toName: e.target.value });
                  }} />
                </span>
                <datalist id="invoice-clients">{clients.map((c) => <option key={c.name} value={c.name} />)}</datalist>
              </label>
              <label className={`${styles.field} ${styles.full}`}>
                Email or address
                <span className={styles.input}><input value={doc.toContact} placeholder="optional" onChange={(e) => onChange({ toContact: e.target.value })} /></span>
              </label>
            </div>
          </section>

          <section className={styles.card} aria-label="Line items">
            <div className={styles.cardHead}><h4>What you're charging for</h4></div>
            <div className={styles.items}>
              <div className={styles.itemHead} aria-hidden><span>Description</span><span>Qty</span><span>Rate</span><span>Amount</span><span /></div>
              {doc.items.map((it, i) => (
                <div className={styles.item} key={it.id}>
                  <span className={styles.input}><input value={it.desc} placeholder={i === 0 ? "e.g. Logo design, 2 hours consulting" : "Description"} aria-label={`Line ${i + 1} description`} onChange={(e) => setItem(it.id, { desc: e.target.value })} /></span>
                  <span className={styles.input}><input inputMode="decimal" value={it.qty} aria-label={`Line ${i + 1} quantity`} onChange={(e) => setItem(it.id, { qty: e.target.value.replace(/[^0-9.]/g, "") })} /></span>
                  <span className={styles.input}><span>$</span><input inputMode="decimal" value={it.rate} placeholder="0" aria-label={`Line ${i + 1} rate`} onChange={(e) => setItem(it.id, { rate: e.target.value.replace(/[^0-9.]/g, "") })} /></span>
                  <span className={styles.amount}>{cents(num(it.qty) * num(it.rate))}</span>
                  <button type="button" className={styles.iconBtn} aria-label={`Remove line ${i + 1}`} disabled={doc.items.length === 1} onClick={() => setItems(doc.items.filter((x) => x.id !== it.id))}>{Icon.close}</button>
                </div>
              ))}
            </div>
            <div className={styles.actions}>
              <button type="button" className={styles.ghost} onClick={() => setItems([...doc.items, blankItem()])}>{Icon.plus} Add a line</button>
              <span className={styles.grow} />
              <NumberInline label="Tax" value={doc.taxRate} onChange={(v) => onChange({ taxRate: v })} />
            </div>
            <div className={styles.totalLine}>
              <span>Subtotal {cents(subtotal)}</span>
              {tax > 0 && <span>Tax {cents(tax)}</span>}
              <span>Total <b>{cents(total)}</b></span>
            </div>
          </section>

          <section className={styles.card} aria-label="Dates and notes">
            <div className={styles.fields}>
              <label className={styles.field}>{doc.docType} #<span className={styles.input}><input value={doc.number} onChange={(e) => onChange({ number: e.target.value })} /></span></label>
              <label className={styles.field}>Date<span className={styles.input}><input type="date" value={doc.date} onChange={(e) => onChange({ date: e.target.value })} /></span></label>
              {!isQuote && (
                <>
                  <label className={styles.field}>Due<span className={styles.input}><input type="date" value={doc.dueDate} onChange={(e) => onChange({ dueDate: e.target.value })} /></span></label>
                  <div className={styles.field}>
                    Payment terms
                    <div className={styles.chips} role="group" aria-label="Payment terms">
                      {PAYMENT_TERMS.map((t) => (
                        <button key={t.label} type="button" aria-pressed={doc.dueDate === addDaysIso(doc.date || today, t.days)} onClick={() => onChange({ dueDate: addDaysIso(doc.date || today, t.days) })}>{t.label}</button>
                      ))}
                    </div>
                  </div>
                </>
              )}
              <label className={`${styles.field} ${styles.full}`}>Notes or terms
                <textarea className={styles.textarea} rows={2} value={doc.notes} onChange={(e) => onChange({ notes: e.target.value })} placeholder="Payment instructions, thank-you note" />
              </label>
            </div>
          </section>

          <section className={styles.card} aria-label="Your business details">
            <div className={styles.cardHead}>
              <h4>From</h4>
              {!editingFrom && <button type="button" className={styles.link} onClick={() => setEditingFrom(true)}>Edit</button>}
            </div>
            {editingFrom ? (
              <div className={styles.fields}>
                <label className={`${styles.field} ${styles.full}`}>Your business name<span className={styles.input}><input value={doc.fromName} onChange={(e) => onChange({ fromName: e.target.value }, true)} /></span></label>
                <label className={`${styles.field} ${styles.full}`}>Your address, email or phone<span className={styles.input}><input value={doc.fromContact} onChange={(e) => onChange({ fromContact: e.target.value }, true)} /></span></label>
                <p className={`${styles.hint} ${styles.full}`}>Used on every new invoice and quote.</p>
              </div>
            ) : (
              <p className={styles.hint}><b className={styles.strong}>{doc.fromName}</b>{doc.fromContact ? ` · ${doc.fromContact}` : ""}</p>
            )}
          </section>

          <div className={styles.actions}>
            {isQuote && <button type="button" className={styles.ghost} onClick={() => onCopy(true)}>Turn into an invoice</button>}
            <button type="button" className={styles.ghost} onClick={() => onCopy(false)}>{Icon.copy} Duplicate</button>
            <span className={styles.grow} />
            <button type="button" className={styles.danger} onClick={onDelete}>{Icon.trash} Delete</button>
          </div>
        </div>

        <div className={styles.previewWrap}>
          <span className={styles.label}>Preview</span>
          <Paper doc={doc} />
        </div>
      </div>
    </div>
  );
}

function NumberInline({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className={`${styles.field} ${styles.inline}`}>
      {label}
      <span className={styles.input}>
        <input inputMode="decimal" value={value} placeholder="0" onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ""))} />
        <span>%</span>
      </span>
    </label>
  );
}

function Paper({ doc }: { doc: SavedInvoice }) {
  const { subtotal, tax, total } = invoiceTotals(doc);
  const lines = doc.items.filter((it) => it.desc.trim() || num(it.rate));
  return (
    <article className={`${styles.paper} tool-print`} id="invoice-print" aria-label="Document preview">
      <div className={styles.paperHead}>
        <div>
          <h3>{doc.docType}</h3>
          <p>#{doc.number}<br />{fmtDate(doc.date)}{doc.docType === "Invoice" && doc.dueDate ? <><br />Due {fmtDate(doc.dueDate)}</> : null}</p>
        </div>
        <div className={styles.paperFrom}>
          <strong>{doc.fromName || "Your business"}</strong>
          {doc.fromContact.split(" · ").map((line) => <span key={line}>{line}</span>)}
        </div>
      </div>
      <div className={styles.paperTo}>
        <small>{doc.docType === "Quote" ? "PREPARED FOR" : "BILL TO"}</small>
        <strong>{doc.toName || "Client name"}</strong>
        {doc.toContact && <span>{doc.toContact}</span>}
      </div>
      <table>
        <thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
        <tbody>
          {(lines.length ? lines : doc.items.slice(0, 1)).map((it) => (
            <tr key={it.id}>
              <td>{it.desc || "Description"}</td>
              <td>{num(it.qty) || 0}</td>
              <td>{cents(num(it.rate))}</td>
              <td>{cents(num(it.qty) * num(it.rate))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.paperTotals}>
        <div><span>Subtotal</span><span>{cents(subtotal)}</span></div>
        {num(doc.taxRate) > 0 && <div><span>Tax ({num(doc.taxRate)}%)</span><span>{cents(tax)}</span></div>}
        <div className={styles.grand}><span>{doc.docType === "Quote" ? "Total" : doc.status === "paid" ? "Total paid" : "Amount due"}</span><span>{cents(total)}</span></div>
      </div>
      {doc.docType === "Invoice" && doc.status === "paid" && <span className={styles.stamp}>PAID</span>}
      {doc.notes && <p className={styles.paperNotes}>{doc.notes}</p>}
    </article>
  );
}

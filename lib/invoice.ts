// Invoice & quote data for the Invoice & Quote Generator. Stored on the device under TOOL_KEYS.invoice.
import { num } from "./pricing";

export type InvoiceItem = { id: string; desc: string; qty: string; rate: string };
export type InvoiceProfile = { fromName: string; fromContact: string };
export type InvoiceStatus = "draft" | "sent" | "paid";
export type InvoiceDocType = "Invoice" | "Quote";
export type SavedInvoice = {
  id: string;
  docType: InvoiceDocType;
  number: string;
  date: string;
  dueDate: string;
  fromName: string;
  fromContact: string;
  toName: string;
  toContact: string;
  items: InvoiceItem[];
  taxRate: string;
  notes: string;
  status: InvoiceStatus;
  createdAt: number;
  paidAt?: string;
};
export type InvoiceStore = { profile: InvoiceProfile; nextNumber: number; docs: SavedInvoice[] };

export const invoiceStatuses: { key: InvoiceStatus; label: string }[] = [
  { key: "draft", label: "Draft" },
  { key: "sent", label: "Sent" },
  { key: "paid", label: "Paid" }
];

export const PAYMENT_TERMS = [
  { label: "On receipt", days: 0 },
  { label: "Net 15", days: 15 },
  { label: "Net 30", days: 30 }
];

const id = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export function addDaysIso(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Totals rounded to the cent. */
export function invoiceTotals(doc: Pick<SavedInvoice, "items" | "taxRate">) {
  const round = (n: number) => Math.round(n * 100) / 100;
  const subtotal = round(doc.items.reduce((s, it) => s + num(it.qty) * num(it.rate), 0));
  const tax = round(subtotal * (num(doc.taxRate) / 100));
  return { subtotal, tax, total: round(subtotal + tax) };
}

/** Sent invoices past their due date. Quotes and paid invoices are never overdue. */
export function isOverdue(doc: SavedInvoice, today: string) {
  return doc.docType === "Invoice" && doc.status === "sent" && Boolean(doc.dueDate) && doc.dueDate < today;
}

export type DocView = "all" | "draft" | "sent" | "overdue" | "paid" | "quotes";

export function docMatchesView(doc: SavedInvoice, view: DocView, today: string) {
  if (view === "all") return true;
  if (view === "quotes") return doc.docType === "Quote";
  if (view === "overdue") return isOverdue(doc, today);
  return doc.status === view;
}

/** What is owed, what is late and what came in this year. */
export function invoiceSummary(docs: SavedInvoice[], today: string) {
  const year = today.slice(0, 4);
  let outstanding = 0, overdue = 0, overdueCount = 0, paidThisYear = 0, quotesOpen = 0;
  for (const doc of docs) {
    const { total } = invoiceTotals(doc);
    if (doc.docType === "Invoice" && doc.status === "sent") {
      outstanding += total;
      if (isOverdue(doc, today)) { overdue += total; overdueCount += 1; }
    }
    if (doc.docType === "Invoice" && doc.status === "paid" && (doc.paidAt ?? doc.date).startsWith(year)) paidThisYear += total;
    if (doc.docType === "Quote" && doc.status !== "paid") quotesOpen += total;
  }
  return { outstanding, overdue, overdueCount, paidThisYear, quotesOpen };
}

export function normalizeInvoiceStore(raw: unknown, defaults: InvoiceProfile): InvoiceStore {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<InvoiceStore> & Partial<InvoiceProfile> & { number?: string };
  if (Array.isArray(r.docs) && r.profile) {
    return { profile: r.profile, nextNumber: Number(r.nextNumber) || 1001, docs: r.docs.filter((d) => d && typeof d === "object" && Array.isArray(d.items)) };
  }
  // Older single-invoice shape: keep the business details and the next number.
  return {
    profile: { fromName: r.fromName ?? defaults.fromName, fromContact: r.fromContact ?? defaults.fromContact },
    nextNumber: r.number ? parseInt(r.number, 10) || 1001 : 1001,
    docs: []
  };
}

export function blankItem(): InvoiceItem {
  return { id: id("item"), desc: "", qty: "1", rate: "" };
}

export function newInvoiceDoc(store: InvoiceStore, docType: InvoiceDocType, today: string): { store: InvoiceStore; doc: SavedInvoice } {
  const doc: SavedInvoice = {
    id: id("inv"),
    docType,
    number: docType === "Quote" ? `Q${store.nextNumber}` : String(store.nextNumber),
    date: today,
    dueDate: docType === "Invoice" ? addDaysIso(today, 30) : "",
    fromName: store.profile.fromName,
    fromContact: store.profile.fromContact,
    toName: "",
    toContact: "",
    items: [blankItem()],
    taxRate: "",
    notes: docType === "Quote" ? "This quote is valid for 30 days." : "Thank you for your business.",
    status: "draft",
    createdAt: Date.now()
  };
  return { store: { ...store, nextNumber: store.nextNumber + 1, docs: [doc, ...store.docs] }, doc };
}

/** A copy as a new draft: same client and lines, new number and today's date. Quotes become invoices when `asInvoice`. */
export function copyInvoiceDoc(store: InvoiceStore, source: SavedInvoice, today: string, asInvoice = false) {
  const created = newInvoiceDoc(store, asInvoice ? "Invoice" : source.docType, today);
  const doc: SavedInvoice = {
    ...created.doc,
    toName: source.toName,
    toContact: source.toContact,
    taxRate: source.taxRate,
    notes: asInvoice ? `For quote ${source.number}. Thank you for your business.` : source.notes,
    items: source.items.map((it) => ({ ...it, id: id("item") }))
  };
  return { store: { ...created.store, docs: created.store.docs.map((d) => (d.id === doc.id ? doc : d)) }, doc };
}

/** Clients billed before, most recent first, for filling in the next document. */
export function knownClients(docs: SavedInvoice[]) {
  const seen = new Map<string, { name: string; contact: string }>();
  for (const doc of [...docs].sort((a, b) => b.createdAt - a.createdAt)) {
    const key = doc.toName.trim().toLowerCase();
    if (key && !seen.has(key)) seen.set(key, { name: doc.toName.trim(), contact: doc.toContact });
  }
  return [...seen.values()];
}

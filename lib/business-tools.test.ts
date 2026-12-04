import assert from "node:assert/strict";
import test from "node:test";
import { breakEvenUnits, costFromParts, friendlyPrices, marginForPrice, markupFor, money, priceForMargin } from "./pricing";
import { copyInvoiceDoc, docMatchesView, invoiceSummary, invoiceTotals, knownClients, newInvoiceDoc, normalizeInvoiceStore, type SavedInvoice } from "./invoice";
import { buildDrafts, callToAction, hashtags } from "./marketing-drafts";

test("pricing: margin, markup and break-even", () => {
  assert.equal(priceForMargin(40, 50), 80);
  assert.equal(Math.round(priceForMargin(40, 45) * 100) / 100, 72.73);
  assert.equal(marginForPrice(40, 80), 50);
  assert.equal(markupFor(40, 80), 100);
  assert.equal(Math.round(priceForMargin(40, 100)), 800); // capped at 95%
  assert.equal(breakEvenUnits(3000, 32.73), 92);
  assert.equal(breakEvenUnits(3000, 0), 0);
  assert.equal(costFromParts({ materials: 20, hours: 2, hourlyRate: 35, other: 5 }), 95);
});

test("pricing: friendly prices never drop below the exact price", () => {
  assert.deepEqual(friendlyPrices(72.73), [72.99, 73, 75]);
  assert.deepEqual(friendlyPrices(4.1), [4.25, 5]);
  assert.deepEqual(friendlyPrices(80), [80]);
  assert.deepEqual(friendlyPrices(123.4), [123.99, 124, 125]);
  for (const p of [9.99, 10.01, 55.5, 999.2]) assert.ok(friendlyPrices(p).every((x) => x >= p));
});

test("money shows cents only when they matter", () => {
  assert.equal(money(72.5), "$72.50");
  assert.equal(money(80), "$80");
  assert.equal(money(12500), "$12,500");
  assert.equal(money(-5), "−$5");
});

const today = "2026-12-04";
const doc = (patch: Partial<SavedInvoice>): SavedInvoice => ({ id: Math.random().toString(), docType: "Invoice", number: "1", date: "2026-11-01", dueDate: "", fromName: "Me", fromContact: "", toName: "Client", toContact: "", items: [{ id: "a", desc: "Work", qty: "2", rate: "37.50" }], taxRate: "6", notes: "", status: "sent", createdAt: 1, ...patch });

test("invoice totals keep cents", () => {
  assert.deepEqual(invoiceTotals(doc({})), { subtotal: 75, tax: 4.5, total: 79.5 });
});

test("invoice summary: outstanding, overdue and paid this year", () => {
  const docs = [
    doc({ dueDate: "2026-11-15" }),
    doc({ dueDate: "2026-12-30" }),
    doc({ status: "paid", paidAt: "2026-06-01" }),
    doc({ status: "paid", date: "2025-03-01" }),
    doc({ docType: "Quote", status: "draft" })
  ];
  const s = invoiceSummary(docs, today);
  assert.equal(s.outstanding, 159);
  assert.equal(s.overdue, 79.5);
  assert.equal(s.overdueCount, 1);
  assert.equal(s.paidThisYear, 79.5);
  assert.equal(s.quotesOpen, 79.5);
  assert.equal(docs.filter((d) => docMatchesView(d, "overdue", today)).length, 1);
  assert.equal(docs.filter((d) => docMatchesView(d, "quotes", today)).length, 1);
});

test("invoice store migrates the old single-invoice shape and numbers new documents", () => {
  const store = normalizeInvoiceStore({ fromName: "Old Co", number: "1042" }, { fromName: "", fromContact: "x" });
  assert.equal(store.profile.fromName, "Old Co");
  const a = newInvoiceDoc(store, "Invoice", today);
  assert.equal(a.doc.number, "1042");
  assert.equal(a.doc.dueDate, "2027-01-03");
  const q = newInvoiceDoc(a.store, "Quote", today);
  assert.equal(q.doc.number, "Q1043");
  const filled = { ...q.doc, toName: "Acme", items: [{ id: "z", desc: "Sign", qty: "1", rate: "500" }] };
  const conv = copyInvoiceDoc({ ...q.store, docs: [filled] }, filled, today, true);
  assert.equal(conv.doc.docType, "Invoice");
  assert.equal(conv.doc.number, "1044");
  assert.equal(conv.doc.toName, "Acme");
  assert.notEqual(conv.doc.items[0].id, "z");
  assert.deepEqual(knownClients(conv.store.docs).map((c) => c.name), ["Acme"]);
});

test("marketing drafts follow the tone, details and call to action", () => {
  const base = { business: "Keystone Print Co.", topic: "yard signs", details: "20% off through May 31", action: "call" as const, phone: "610-555-0100", city: "Reading" };
  const friendly = buildDrafts({ ...base, kind: "promo", tone: "friendly" });
  const bold = buildDrafts({ ...base, kind: "promo", tone: "bold" });
  assert.ok(friendly.length >= 2);
  assert.notDeepEqual(friendly, bold);
  assert.ok(friendly.every((d) => d.includes("20% off through May 31.")));
  assert.ok(friendly.some((d) => d.includes("610-555-0100")));
  assert.ok(!friendly.join(" ").includes("(friendly tone)"));
  assert.match(buildDrafts({ ...base, kind: "email", tone: "professional" })[0], /^Subject: /);
  for (const kind of ["social", "email", "promo", "event", "referral", "review"] as const) assert.ok(buildDrafts({ ...base, kind, tone: "bold" }).length >= 2, kind);
  assert.equal(hashtags("yard signs", "West Reading"), "#YardSigns #WestReading #ShopLocal");
  const titled = buildDrafts({ ...base, topic: "Hearing Aids", kind: "promo", tone: "friendly" }).join(" ");
  assert.ok(titled.includes("hearing aids") && !titled.includes("Hearing Aids special") && titled.includes("#HearingAids"));
  assert.ok(buildDrafts({ ...base, topic: "QuickBooks setup", kind: "social", tone: "friendly" })[0].includes("QuickBooks setup"));
  assert.equal(callToAction("website", "professional", "", "https://keystone.example/"), "Learn more at keystone.example.");
});

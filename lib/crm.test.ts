import assert from "node:assert/strict";
import test from "node:test";
import { crmDashboard, normalizeCrmStore, previewCrmCsv, receivedReferralCandidates } from "./crm";

test("CRM migrates legacy contacts and their follow-up dates into a business workspace", () => {
  const store = normalizeCrmStore([{ id: "c1", name: "Pat", company: "Pat Co", followUp: "2026-09-11" }], "biz-1");
  const workspace = store.workspaces["biz-1"];
  assert.equal(workspace.contacts[0].name, "Pat");
  assert.equal(workspace.tasks[0].contactId, "c1");
  assert.equal(workspace.tasks[0].dueDate, "2026-09-11");
});

test("CRM dashboard separates due, overdue, open, and won work", () => {
  const store = normalizeCrmStore(null, "biz-1");
  const workspace = store.workspaces["biz-1"];
  workspace.tasks = [
    { id: "late", title: "Late", dueDate: "2026-09-09", createdAt: 1 },
    { id: "today", title: "Today", dueDate: "2026-09-10", createdAt: 2 },
    { id: "done", title: "Done", dueDate: "2026-09-09", completedAt: "2026-09-09", createdAt: 3 }
  ];
  workspace.opportunities = [
    { id: "open", contactId: "c1", title: "Open", stage: "proposal", value: null, expectedClose: "", source: "manual", note: "", stageHistory: [], createdAt: 1, updatedAt: 1 },
    { id: "won", contactId: "c1", title: "Won", stage: "won", value: null, expectedClose: "", source: "manual", note: "", stageHistory: [], createdAt: 1, updatedAt: 1 }
  ];
  assert.deepEqual(crmDashboard(workspace, "2026-09-10"), { contacts: 0, dueToday: 1, overdue: 1, openOpportunities: 1, wonOpportunities: 1 });
});

test("CRM offers each open received referral for conversion only once", () => {
  const store = normalizeCrmStore(null, "biz-1");
  const workspace = store.workspaces["biz-1"];
  workspace.opportunities.push({ id: "o1", contactId: "c1", title: "Existing", stage: "new", value: null, expectedClose: "", source: "referral", referralId: "r1", note: "", stageHistory: [], createdAt: 1, updatedAt: 1 });
  const referrals = [
    { id: "r1", kind: "lead" as const, giverId: "m2", receiverId: "m1", need: "One", status: "sent" as const, createdAt: 1 },
    { id: "r2", kind: "lead" as const, giverId: "m2", receiverId: "m1", need: "Two", status: "sent" as const, createdAt: 1 },
    { id: "r3", kind: "lead" as const, giverId: "m2", receiverId: "m1", need: "Three", status: "not_won" as const, createdAt: 1 }
  ];
  assert.deepEqual(receivedReferralCandidates(referrals, "m1", workspace).map(referral => referral.id), ["r2"]);
});

test("CSV import previews new, duplicate, and invalid contacts", () => {
  const existing = normalizeCrmStore([{ name: "Pat", email: "pat@example.com", phone: "(555) 111-2222" }], "biz-1").workspaces["biz-1"].contacts;
  const preview = previewCrmCsv("Name,Email,Phone\nPat Again,PAT@example.com,\nLee,lee@example.com,555-999-0000\nNo Email,bad-email,", existing);
  assert.deepEqual(preview.map(row => row.status), ["duplicate", "ready", "invalid"]);
});

test("CSV import handles quoted commas and duplicates within the file", () => {
  const preview = previewCrmCsv('Name,Company,Phone\n"Nguyen, Sam","Bright, Inc",5551112222\nOther,Elsewhere,(555) 111-2222', []);
  assert.equal(preview[0].contact.name, "Nguyen, Sam");
  assert.equal(preview[0].contact.company, "Bright, Inc");
  assert.equal(preview[1].status, "duplicate");
});

import { crmAccountRows, crmAttention, crmContactHealth, crmImportPlan, crmSearchAccounts, normalizeCrmAccount, normalizeCrmWorkspace } from "./crm";

test("CRM turns existing contacts into customers grouped by company", () => {
  const store = normalizeCrmStore([
    { id: "c1", name: "Pat", company: "Pat Co", followUp: "2026-09-11" },
    { id: "c2", name: "Sam", company: "pat co" },
    { id: "c3", name: "Lee Solo" }
  ], "biz-1");
  const ws = store.workspaces["biz-1"];
  assert.equal(ws.accounts.length, 2);
  const patCo = ws.accounts.find(a => a.name === "Pat Co")!;
  assert.equal(patCo.kind, "organization");
  assert.deepEqual(ws.contacts.filter(c => c.accountId === patCo.id).map(c => c.id).sort(), ["c1", "c2"]);
  assert.equal(ws.accounts.find(a => a.name === "Lee Solo")?.kind, "person");
  assert.equal(ws.tasks[0].accountId, patCo.id);
  // Normalizing again keeps the same customers rather than duplicating them.
  assert.equal(normalizeCrmWorkspace(ws, "biz-1").accounts.length, 2);
});

test("CRM contact health follows the 30 / 90 day dot", () => {
  assert.equal(crmContactHealth("2026-12-01", "2026-12-04"), "recent");
  assert.equal(crmContactHealth("2026-10-01", "2026-12-04"), "due");
  assert.equal(crmContactHealth("2026-06-01", "2026-12-04"), "stale");
  assert.equal(crmContactHealth("", "2026-12-04"), "never");
});

test("CRM needs-attention lists overdue tasks, quiet customers and unworked prospects", () => {
  const today = "2026-12-04";
  const ws = normalizeCrmWorkspace({
    businessId: "b",
    accounts: [
      normalizeCrmAccount({ id: "a1", name: "Quiet Customer", status: "customer", activities: [{ id: "x", type: "call", date: "2026-05-01", text: "hi" }] }),
      normalizeCrmAccount({ id: "a2", name: "Fresh Customer", status: "customer", activities: [{ id: "y", type: "call", date: "2026-12-01", text: "hi" }] }),
      normalizeCrmAccount({ id: "a3", name: "Cold Prospect", status: "prospect" }),
      normalizeCrmAccount({ id: "a4", name: "Planned Prospect", status: "prospect" })
    ],
    contacts: [],
    opportunities: [],
    tasks: [
      { id: "t1", title: "Send quote", dueDate: "2026-12-01", accountId: "a4", createdAt: 0 }
    ]
  }, "b");
  const items = crmAttention(ws, today);
  assert.deepEqual(items.map(i => i.accountId), ["a4", "a1", "a3"]);
  assert.equal(items[0].level, "urgent");
  assert.match(items[0].reason, /overdue 3d/);
});

test("CRM customer search covers people, cities and word forms", () => {
  const ws = normalizeCrmWorkspace({
    businessId: "b",
    accounts: [
      normalizeCrmAccount({ id: "a1", name: "Riverside Dental", industry: "Health", city: "Wyomissing" }),
      normalizeCrmAccount({ id: "a2", name: "Penn Auto Body", city: "Reading", tags: ["Referrals"] })
    ],
    contacts: [{ id: "c1", name: "Ana Ruiz", accountId: "a1" } as never],
    opportunities: [],
    tasks: []
  }, "b");
  const rows = crmAccountRows(ws, "2026-12-04");
  const names = (q: string) => crmSearchAccounts(rows, q).map(r => r.account.name);
  assert.deepEqual(names("ruiz"), ["Riverside Dental"]);
  assert.deepEqual(names("wyo"), ["Riverside Dental"]);
  assert.deepEqual(names("referral"), ["Penn Auto Body"]);
  assert.deepEqual(names("auto reading"), ["Penn Auto Body"]);
  assert.deepEqual(names("plumbing"), []);
});

test("CRM import groups people with the same company into one customer", () => {
  const ws = normalizeCrmWorkspace({ businessId: "b", accounts: [normalizeCrmAccount({ id: "a1", name: "Existing Co" })], contacts: [], opportunities: [], tasks: [] }, "b");
  const preview = previewCrmCsv("Name,Company,Email\nAmy,New Co,amy@new.co\nBen,New Co,ben@new.co\nCal,Existing Co,cal@x.co\nDee,,dee@x.co", ws.contacts);
  const plan = crmImportPlan(preview, ws);
  assert.deepEqual(plan.accounts.map(a => a.name), ["New Co", "Dee"]);
  assert.equal(plan.contacts.find(c => c.name === "Cal")?.accountId, "a1");
  const newCo = plan.accounts[0].id;
  assert.deepEqual(plan.contacts.filter(c => c.accountId === newCo).map(c => c.name), ["Amy", "Ben"]);
});

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  createCrmId,
  crmAccountRows,
  crmAccountStatuses,
  crmAccountStatusLabel,
  crmAttention,
  crmDaysUntil,
  crmImportPlan,
  crmOpportunityStages,
  crmSearchAccounts,
  crmWorkspace,
  normalizeCrmAccount,
  normalizeCrmContact,
  normalizeCrmStore,
  previewCrmCsv,
  receivedReferralCandidates,
  updateCrmWorkspace,
  type CrmAccount,
  type CrmAccountRow,
  type CrmAccountStatus,
  type CrmActivity,
  type CrmActivityType,
  type CrmContact,
  type CrmCsvPreviewRow,
  type CrmOpportunity,
  type CrmOpportunityStage,
  type CrmTask,
  type CrmWorkspace
} from "@/lib/crm";
import { loadTool, saveTool, TOOL_KEYS } from "@/lib/tool-storage";
import type { Business, Member, Referral } from "@/lib/types";
import styles from "./crm-app.module.css";

// ------------------------------------------------------------------ icons

const ico = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const I = {
  search: <svg viewBox="0 0 24 24" {...ico}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>,
  plus: <svg viewBox="0 0 24 24" {...ico}><path d="M12 5v14M5 12h14" /></svg>,
  close: <svg viewBox="0 0 24 24" {...ico}><path d="M6 6l12 12M18 6 6 18" /></svg>,
  chevron: <svg viewBox="0 0 24 24" {...ico}><path d="m9 6 6 6-6 6" /></svg>,
  upload: <svg viewBox="0 0 24 24" {...ico}><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 19.5h14" /></svg>,
  download: <svg viewBox="0 0 24 24" {...ico}><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" /></svg>,
  phone: <svg viewBox="0 0 24 24" {...ico}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z" /></svg>,
  mail: <svg viewBox="0 0 24 24" {...ico}><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m4 7 8 6 8-6" /></svg>,
  globe: <svg viewBox="0 0 24 24" {...ico}><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17" /></svg>,
  trash: <svg viewBox="0 0 24 24" {...ico}><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg>,
  alert: <svg viewBox="0 0 24 24" {...ico}><circle cx="12" cy="12" r="8.5" /><path d="M12 8v4.5M12 16h.01" /></svg>,
  check: <svg viewBox="0 0 24 24" {...ico}><path d="m6 12.5 4 4 8-9" /></svg>,
  refer: <svg viewBox="0 0 24 24" {...ico}><path d="M7 17 17 7M9 7h8v8" /></svg>
};

const ACTIVITY: Record<CrmActivityType, string> = {
  call: "Call", email: "Email", meeting: "Meeting", note: "Note", quote: "Quote sent", sale: "Sale", referral: "Referral"
};
const LOG_TYPES: CrmActivityType[] = ["call", "email", "meeting", "quote", "sale", "note"];
const HEALTH_LABEL = { recent: "Contacted in the last 30 days", due: "Last contact 30 to 90 days ago", stale: "No contact in over 90 days", never: "Never contacted" };

const todayIso = () => new Date().toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(new Date(`${iso}T12:00:00`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
const fmt = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "");
const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
function ago(iso: string, today: string) {
  if (!iso) return "Never";
  const d = -crmDaysUntil(iso, today);
  return d <= 0 ? "Today" : d === 1 ? "Yesterday" : d < 30 ? `${d}d ago` : d < 365 ? `${Math.round(d / 30)}mo ago` : `${Math.round(d / 365)}y ago`;
}
function due(iso: string, today: string) {
  const d = crmDaysUntil(iso, today);
  return d < 0 ? `${-d}d overdue` : d === 0 ? "Today" : d === 1 ? "Tomorrow" : fmt(iso);
}
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

// ------------------------------------------------------------------ sample data

/** A believable small-business book of customers, for trying the CRM before entering real data. */
export function crmSampleWorkspace(businessId: string, today = todayIso()): CrmWorkspace {
  const rows: Array<[string, CrmAccount["kind"], CrmAccountStatus, string, string, string, number | null, string]> = [
    ["Riverside Family Dental", "organization", "customer", "Health & wellness", "Wyomissing", "Dr. Ana Ruiz", -12, "Quarterly service plan"],
    ["Berks Youth Soccer League", "organization", "customer", "Nonprofits & education", "Reading", "Tom Keller", -45, "Spring season sponsorship"],
    ["Hollow Creek Farm Market", "organization", "prospect", "Food & dining", "Leesport", "Jenna Moyer", -20, "Holiday catering order"],
    ["Penn Valley Auto Body", "organization", "prospect", "Automotive & transportation", "Shillington", "Marco DiSanto", -100, ""],
    ["Greenfield Property Management", "organization", "customer", "Real estate", "West Reading", "Lisa Chen", -130, "Annual contract renewal"],
    ["St. Luke's Community Center", "organization", "lead", "Nonprofits & education", "Reading", "", null, ""],
    ["Maple & Main Bakery", "organization", "inactive", "Food & dining", "Kutztown", "Sam Brooks", -220, ""],
    ["David Ortiz", "person", "customer", "", "Sinking Spring", "", -5, ""],
    ["Keystone Print Co.", "organization", "lead", "Printing, signs & promo", "Reading", "", null, ""]
  ];
  const accounts: CrmAccount[] = [];
  const contacts: CrmContact[] = [];
  const tasks: CrmTask[] = [];
  const opportunities: CrmOpportunity[] = [];
  rows.forEach(([name, kind, status, industry, city, person, last, deal], i) => {
    const id = `sample-account-${i}`;
    const activities: CrmActivity[] = last === null ? [] : [
      { id: `sample-act-${i}`, type: (["meeting", "call", "email", "quote"] as const)[i % 4], date: addDays(today, last), text: ["Walked through options and pricing.", "Checked in on how things are going.", "Sent a follow-up with the proposal.", "Sent a quote for the next project."][i % 4] }
    ];
    accounts.push(normalizeCrmAccount({ id, name, kind, status, industry, city, phone: kind === "person" ? "610-555-0142" : `610-555-01${10 + i}`, email: kind === "person" ? "david@example.com" : "", tags: i % 3 === 0 ? ["Referral"] : [], note: "Sample customer. Replace with your own.", activities }));
    if (person) contacts.push(normalizeCrmContact({ id: `sample-person-${i}`, name: person, company: name, title: ["Office manager", "Board president", "Owner", "Owner", "Property manager", "", "Owner"][i] ?? "", email: `${person.split(" ")[0].toLowerCase()}@example.com`, accountId: id }));
    if (deal) opportunities.push({ id: `sample-deal-${i}`, contactId: person ? `sample-person-${i}` : "", accountId: id, title: deal, stage: status === "customer" ? (i === 0 ? "won" : "proposal") : "contacted", value: [1800, 2500, 950, 0, 4200][i] ?? 1000, expectedClose: addDays(today, 21), source: "manual", note: "", stageHistory: [], createdAt: Date.now(), updatedAt: Date.now() });
  });
  tasks.push(
    { id: "sample-task-1", title: "Send catering menu", dueDate: addDays(today, -2), accountId: "sample-account-2", createdAt: Date.now() },
    { id: "sample-task-2", title: "Renewal call", dueDate: today, accountId: "sample-account-4", createdAt: Date.now() },
    { id: "sample-task-3", title: "Drop off brochure", dueDate: addDays(today, 3), accountId: "sample-account-5", createdAt: Date.now() }
  );
  return { businessId, accounts, contacts, opportunities, tasks };
}

// ------------------------------------------------------------------ main

type Props = {
  businessId: string;
  members?: Member[];
  businessById?: Map<string, Business>;
  referrals?: Referral[];
  currentMemberId?: string;
  initialWorkspace?: CrmWorkspace;
  onPersist?: (workspace: CrmWorkspace) => Promise<void>;
};

type SortKey = "name" | "last" | "status";

export function CrmApp({ businessId, members = [], businessById = new Map(), referrals = [], currentMemberId = "", initialWorkspace, onPersist }: Props) {
  const first = useRef(initialWorkspace ?? crmWorkspace(normalizeCrmStore(loadTool<unknown>(TOOL_KEYS.crm, null), businessId), businessId));
  const [workspace, setWorkspace] = useState(first.current);
  const latest = useRef(workspace);
  const queue = useRef(Promise.resolve());
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [message, setMessage] = useState("");
  const today = todayIso();

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | CrmAccountStatus>("all");
  const [sort, setSort] = useState<SortKey>("name");
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [csv, setCsv] = useState<CrmCsvPreviewRow[]>([]);
  const [showAllAttention, setShowAllAttention] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  function persist(next: CrmWorkspace) {
    latest.current = next;
    setWorkspace(next);
    setMessage("");
    if (!onPersist) {
      const store = normalizeCrmStore(loadTool<unknown>(TOOL_KEYS.crm, null), businessId);
      saveTool(TOOL_KEYS.crm, updateCrmWorkspace(store, next));
      return;
    }
    setSaveState("saving");
    queue.current = queue.current
      .then(() => onPersist(next))
      .then(() => { if (latest.current === next) setSaveState("saved"); })
      .catch(() => { setSaveState("error"); setMessage("Changes could not be saved. Reload before editing again so newer data is not overwritten."); });
  }
  const patchAccount = (id: string, patch: Partial<CrmAccount>) => persist({ ...latest.current, accounts: latest.current.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) });

  const rows = useMemo(() => crmAccountRows(workspace, today), [workspace, today]);
  const attention = useMemo(() => crmAttention(workspace, today), [workspace, today]);
  const candidates = currentMemberId ? receivedReferralCandidates(referrals, currentMemberId, workspace) : [];
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length };
    for (const r of rows) c[r.account.status] = (c[r.account.status] ?? 0) + 1;
    return c;
  }, [rows]);
  const order = (s: CrmAccountStatus) => crmAccountStatuses.findIndex((x) => x.key === s);
  const visible = crmSearchAccounts(rows, query)
    .filter((r) => status === "all" || r.account.status === status)
    .sort((a, b) =>
      sort === "last" ? (a.lastContact || "0").localeCompare(b.lastContact || "0") || a.account.name.localeCompare(b.account.name)
        : sort === "status" ? order(a.account.status) - order(b.account.status) || a.account.name.localeCompare(b.account.name)
          : a.account.name.localeCompare(b.account.name)
    );
  const open = openId ? rows.find((r) => r.account.id === openId) : undefined;
  const openTasks = workspace.tasks.filter((t) => !t.completedAt).sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  const accountName = new Map(workspace.accounts.map((a) => [a.id, a.name]));
  const memberName = (id: string) => members.find((m) => m.id === id)?.name ?? "A member";

  function addAccount(account: CrmAccount, person?: Partial<CrmContact>) {
    const next = { ...latest.current, accounts: [...latest.current.accounts, account] };
    if (person?.name) next.contacts = [...next.contacts, normalizeCrmContact({ ...person, company: account.kind === "organization" ? account.name : "", accountId: account.id })];
    persist(next);
    return account;
  }

  function convertReferral(referral: Referral) {
    const giver = memberName(referral.giverId);
    const introduced = referral.introducedMemberId ? members.find((m) => m.id === referral.introducedMemberId) : undefined;
    const name = referral.prospectName || (introduced ? businessById.get(introduced.businessId)?.name ?? introduced.name : "") || "New referral";
    const account = normalizeCrmAccount({ name, kind: introduced || /llc|inc|co\b|group|company/i.test(name) ? "organization" : "person", status: "prospect", tags: ["Referral"], note: referral.need, activities: [{ id: createCrmId("activity"), type: "referral", date: today, text: `Referred by ${giver}: ${referral.need}` }] });
    const next = { ...latest.current, accounts: [...latest.current.accounts, account] };
    next.opportunities = [...next.opportunities, { id: createCrmId("opportunity"), contactId: "", accountId: account.id, title: referral.need.slice(0, 80), stage: "new", value: null, expectedClose: "", source: "referral", referralId: referral.id, note: `Referred by ${giver}`, stageHistory: [], createdAt: Date.now(), updatedAt: Date.now() }];
    next.tasks = [...next.tasks, { id: createCrmId("task"), title: `Reach out (referral from ${giver})`, dueDate: addDays(today, 1), accountId: account.id, createdAt: Date.now() }];
    if (referral.prospectContact) {
      const contact = referral.prospectContact;
      next.contacts = [...next.contacts, normalizeCrmContact({ name, email: contact.includes("@") ? contact : "", phone: contact.includes("@") ? "" : contact, accountId: account.id })];
    }
    persist(next);
    setOpenId(account.id);
  }

  async function chooseCsv(file?: File) {
    if (!file) return;
    if (file.size > 2_000_000) return setMessage("Choose a CSV smaller than 2 MB.");
    const preview = previewCrmCsv(await file.text(), workspace.contacts);
    if (!preview.length) return setMessage("The CSV needs a header row and at least one row. Columns: Name, Company, Title, Email, Phone, Tags.");
    setCsv(preview);
  }
  function importCsv() {
    const plan = crmImportPlan(csv, latest.current);
    if (!plan.contacts.length) return setMessage("There are no new rows to import.");
    persist({ ...latest.current, accounts: [...latest.current.accounts, ...plan.accounts], contacts: [...latest.current.contacts, ...plan.contacts] });
    setCsv([]);
    setMessage(`Imported ${plan.contacts.length} ${plan.contacts.length === 1 ? "person" : "people"} into ${plan.accounts.length} new ${plan.accounts.length === 1 ? "customer" : "customers"}.`);
  }
  function exportCsv() {
    const lines = [["Customer", "Type", "Status", "Industry", "City", "Phone", "Email", "Website", "Last contact", "People", "Tags", "Notes"], ...rows.map((r) => [r.account.name, r.account.kind, crmAccountStatusLabel(r.account.status), r.account.industry, r.account.city, r.account.phone, r.account.email, r.account.website, r.lastContact, r.people.map((p) => p.name).join("; "), r.account.tags.join("; "), r.account.note])];
    const text = lines.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "customers.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const shownAttention = showAllAttention ? attention : attention.slice(0, 4);

  return (
    <div className={styles.crm}>
      {message && <p className={styles.message} role="status">{message}</p>}

      {workspace.accounts.length === 0 ? (
        <section className={styles.start}>
          <div>
            <small>Start here</small>
            <h3>Build your customer list</h3>
            <p>Add the businesses and people you work with. After each conversation, log it and set the next follow-up. Your list shows who you haven’t talked to in a while.</p>
            <div className={styles.startActions}>
              <button type="button" className={styles.primary} onClick={() => setAdding(true)}>{I.plus} Add your first customer</button>
              <button type="button" className={styles.ghost} onClick={() => fileRef.current?.click()}>{I.upload} Import a spreadsheet</button>
              <button type="button" className={styles.ghost} onClick={() => persist(crmSampleWorkspace(businessId, today))}>Try with sample customers</button>
            </div>
          </div>
          <ol>
            <li><span>1</span><div><b>Add or import customers</b><small>Businesses, organizations or individual clients.</small></div></li>
            <li><span>2</span><div><b>Set where each one stands</b><small>Customer, prospect, not contacted or past.</small></div></li>
            <li><span>3</span><div><b>Log each conversation</b><small>Calls, emails, meetings, quotes and sales.</small></div></li>
            <li><span>4</span><div><b>Set the next follow-up</b><small>It shows up in your to-do list.</small></div></li>
          </ol>
        </section>
      ) : (
        <>
          {(attention.length > 0 || candidates.length > 0) && (
            <section className={styles.attention} aria-labelledby="crm-attention">
              <header>
                <h4 id="crm-attention">Needs attention</h4>
                <span className={styles.count} data-tone={attention.some((a) => a.level === "urgent") ? "red" : "amber"}>{attention.length + candidates.length}</span>
              </header>
              <ul>
                {candidates.map((r) => (
                  <li key={r.id}>
                    <span className={styles.dot} data-level="refer" aria-hidden />
                    <span className={styles.attText}>
                      <b>New referral from {memberName(r.giverId)}</b>
                      <small>{r.prospectName ? `${r.prospectName} · ` : ""}{r.need}</small>
                    </span>
                    <button type="button" className={styles.smallBtn} onClick={() => convertReferral(r)}>Add as customer</button>
                  </li>
                ))}
                {shownAttention.map((a) => (
                  <li key={a.id}>
                    <span className={styles.dot} data-level={a.level} aria-hidden />
                    <span className={styles.attText}>
                      <b>{a.title}</b>
                      <small>{a.reason}</small>
                    </span>
                    {a.accountId && <button type="button" className={styles.smallBtn} onClick={() => setOpenId(a.accountId!)}>Open</button>}
                  </li>
                ))}
              </ul>
              {attention.length > 4 && (
                <button type="button" className={styles.link} onClick={() => setShowAllAttention((v) => !v)}>
                  {showAllAttention ? "Show fewer" : `Show all ${attention.length}`}
                </button>
              )}
            </section>
          )}

          <div className={styles.layout}>
            <section className={styles.list} aria-labelledby="crm-customers">
              <header className={styles.listHead}>
                <h4 id="crm-customers">Customers <span>{rows.length}</span></h4>
                <div className={styles.headActions}>
                  <button type="button" className={styles.iconBtn} onClick={() => fileRef.current?.click()} title="Import CSV" aria-label="Import CSV">{I.upload}</button>
                  <button type="button" className={styles.iconBtn} onClick={exportCsv} title="Export CSV" aria-label="Export CSV">{I.download}</button>
                  <button type="button" className={styles.primary} onClick={() => setAdding(true)}>{I.plus} Add customer</button>
                </div>
              </header>
              <div className={styles.tools}>
                <label className={styles.search}>
                  {I.search}
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search customers, people, cities, tags…" aria-label="Search customers" />
                  {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>{I.close}</button>}
                </label>
                <select className={styles.select} value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort customers">
                  <option value="name">Sort: Name</option>
                  <option value="last">Sort: Longest since contact</option>
                  <option value="status">Sort: Status</option>
                </select>
              </div>
              <div className={styles.pills} role="group" aria-label="Filter by status">
                <button type="button" aria-pressed={status === "all"} onClick={() => setStatus("all")}>All <span>{counts.all}</span></button>
                {crmAccountStatuses.map((s) => (
                  <button key={s.key} type="button" aria-pressed={status === s.key} data-tone={s.tone} onClick={() => setStatus(s.key)}>
                    {s.label} <span>{counts[s.key] ?? 0}</span>
                  </button>
                ))}
              </div>

              {visible.length ? (
                <ul className={styles.rows}>
                  {visible.map((r) => <AccountRow key={r.account.id} row={r} today={today} onOpen={() => setOpenId(r.account.id)} />)}
                </ul>
              ) : (
                <div className={styles.empty}>
                  <strong>{query ? `No customers match “${query.trim()}”` : "No customers with this status"}</strong>
                  <button type="button" className={styles.link} onClick={() => { setQuery(""); setStatus("all"); }}>Show all customers</button>
                </div>
              )}
            </section>

            <TodoList tasks={openTasks} accountName={accountName} accounts={workspace.accounts} today={today}
              onOpen={setOpenId}
              onAdd={(task) => persist({ ...latest.current, tasks: [...latest.current.tasks, task] })}
              onDone={(id) => persist({ ...latest.current, tasks: latest.current.tasks.map((t) => (t.id === id ? { ...t, completedAt: today } : t)) })} />
          </div>
          <p className={styles.saveState} data-state={saveState}>
            {saveState === "saving" ? "Saving…" : saveState === "error" ? "Save failed" : onPersist ? "All changes saved" : "Saved on this device"}
          </p>
        </>
      )}

      <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => { void chooseCsv(e.target.files?.[0]); e.target.value = ""; }} />

      {csv.length > 0 && (
        <Dialog title="Import customers" onClose={() => setCsv([])}>
          <p className={styles.hint}>
            {csv.filter((r) => r.status === "ready").length} ready · {csv.filter((r) => r.status === "duplicate").length} already in your list · {csv.filter((r) => r.status === "invalid").length} need fixing.
            People with the same Company are grouped into one customer.
          </p>
          <ul className={styles.csvList}>
            {csv.slice(0, 50).map((r) => (
              <li key={r.row} data-status={r.status}><b>{r.contact.name || `Row ${r.row}`}</b><span>{r.contact.company}</span><em>{r.reason}</em></li>
            ))}
          </ul>
          <div className={styles.formActions}>
            <button type="button" className={styles.ghost} onClick={() => setCsv([])}>Cancel</button>
            <button type="button" className={styles.primary} onClick={importCsv}>Import</button>
          </div>
        </Dialog>
      )}

      {adding && (
        <AddCustomer
          onCancel={() => setAdding(false)}
          onSave={(account, person) => { addAccount(account, person); setAdding(false); setOpenId(account.id); }}
        />
      )}

      {open && (
        <Profile
          key={open.account.id}
          row={open}
          workspace={workspace}
          today={today}
          onClose={() => setOpenId(null)}
          onPatch={(patch) => patchAccount(open.account.id, patch)}
          onWorkspace={(fn) => persist(fn(latest.current))}
          onDelete={() => {
            if (!window.confirm(`Delete ${open.account.name}? This also removes its people, tasks and deals.`)) return;
            const id = open.account.id;
            const ws = latest.current;
            persist({ ...ws, accounts: ws.accounts.filter((a) => a.id !== id), contacts: ws.contacts.filter((c) => c.accountId !== id), tasks: ws.tasks.filter((t) => t.accountId !== id), opportunities: ws.opportunities.filter((o) => o.accountId !== id) });
            setOpenId(null);
          }}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ list row

function AccountRow({ row, today, onOpen }: { row: CrmAccountRow; today: string; onOpen: () => void }) {
  const { account } = row;
  const tone = crmAccountStatuses.find((s) => s.key === account.status)?.tone;
  const sub = [account.kind === "person" ? "Individual" : account.industry, account.city, row.people.length ? `${row.people.length} ${row.people.length === 1 ? "person" : "people"}` : ""].filter(Boolean).join(" · ");
  return (
    <li>
      <button type="button" className={styles.row} onClick={onOpen}>
        <span className={styles.avatar} data-tone={tone} data-kind={account.kind} aria-hidden>{initials(account.name)}</span>
        <span className={styles.rowMain}>
          <b>{account.name}</b>
          <small>{sub || "Add details"}</small>
        </span>
        <span className={styles.badge} data-tone={tone}>{crmAccountStatusLabel(account.status)}</span>
        <span className={styles.last} title={HEALTH_LABEL[row.health]}>
          <i className={styles.health} data-health={row.health} aria-hidden />
          {ago(row.lastContact, today)}
        </span>
        <span className={styles.next}>
          {row.nextTask ? <><span data-late={row.nextTask.dueDate < today || undefined}>{due(row.nextTask.dueDate, today)}</span> {row.nextTask.title}</> : <em>No next step</em>}
        </span>
        <span className={styles.chev} aria-hidden>{I.chevron}</span>
      </button>
    </li>
  );
}

// ------------------------------------------------------------------ to-do

function TodoList({ tasks, accounts, accountName, today, onOpen, onAdd, onDone }: {
  tasks: CrmTask[]; accounts: CrmAccount[]; accountName: Map<string, string>; today: string;
  onOpen: (id: string) => void; onAdd: (task: CrmTask) => void; onDone: (id: string) => void;
}) {
  const [filter, setFilter] = useState<"open" | "overdue">("open");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ title: "", dueDate: today, accountId: "" });
  const overdue = tasks.filter((t) => t.dueDate && t.dueDate < today);
  const shown = filter === "overdue" ? overdue : tasks;
  return (
    <section className={styles.todo} aria-labelledby="crm-todo">
      <header>
        <h4 id="crm-todo">To-do</h4>
        <div className={styles.pills} role="group" aria-label="Task filter">
          <button type="button" aria-pressed={filter === "open"} onClick={() => setFilter("open")}>Open <span>{tasks.length}</span></button>
          <button type="button" aria-pressed={filter === "overdue"} data-tone="red" onClick={() => setFilter("overdue")}>Overdue <span>{overdue.length}</span></button>
        </div>
        <button type="button" className={styles.iconBtn} aria-label="Add task" onClick={() => setAdding((v) => !v)}>{I.plus}</button>
      </header>
      {adding && (
        <form className={styles.inlineForm} onSubmit={(e) => {
          e.preventDefault();
          if (!draft.title.trim()) return;
          onAdd({ id: createCrmId("task"), title: draft.title.trim(), dueDate: draft.dueDate, accountId: draft.accountId || undefined, createdAt: Date.now() });
          setDraft({ title: "", dueDate: today, accountId: "" });
          setAdding(false);
        }}>
          <input autoFocus value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="What needs doing?" aria-label="Task" />
          <div>
            <input type="date" value={draft.dueDate} onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })} aria-label="Due date" />
            <select value={draft.accountId} onChange={(e) => setDraft({ ...draft, accountId: e.target.value })} aria-label="Customer">
              <option value="">No customer</option>
              {[...accounts].sort((a, b) => a.name.localeCompare(b.name)).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <button type="submit" className={styles.primary}>Add</button>
          </div>
        </form>
      )}
      {shown.length ? (
        <ul className={styles.tasks}>
          {shown.map((t) => (
            <li key={t.id} data-late={(t.dueDate && t.dueDate < today) || undefined}>
              <button type="button" className={styles.check} aria-label={`Complete ${t.title}`} onClick={() => onDone(t.id)}>{I.check}</button>
              <span className={styles.taskText}>
                <b>{t.title}</b>
                <small>
                  {t.accountId && <button type="button" onClick={() => onOpen(t.accountId!)}>{accountName.get(t.accountId)}</button>}
                  {t.dueDate && <span>{due(t.dueDate, today)}</span>}
                </small>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.quiet}>{filter === "overdue" ? "Nothing overdue." : "You're caught up."}</p>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ dialogs

function Dialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); previous?.focus?.(); };
  }, [onClose]);
  return (
    <div className={styles.overlay} onClick={onClose}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`${styles.dialog} ${wide ? styles.wide : ""}`} onClick={(e) => e.stopPropagation()}>
        {!wide && (
          <header className={styles.dialogHead}>
            <h3>{title}</h3>
            <button type="button" className={styles.iconBtn} aria-label="Close" onClick={onClose}>{I.close}</button>
          </header>
        )}
        {children}
      </div>
    </div>
  );
}

function AddCustomer({ onCancel, onSave }: { onCancel: () => void; onSave: (account: CrmAccount, person?: Partial<CrmContact>) => void }) {
  const [d, setD] = useState({ name: "", kind: "organization" as CrmAccount["kind"], status: "lead" as CrmAccountStatus, industry: "", city: "", phone: "", email: "", person: "", title: "" });
  const [error, setError] = useState("");
  const set = (k: keyof typeof d, v: string) => setD((x) => ({ ...x, [k]: v }));
  return (
    <Dialog title="Add customer" onClose={onCancel}>
      <form className={styles.form} onSubmit={(e) => {
        e.preventDefault();
        if (!d.name.trim()) return setError("Enter a name.");
        if (d.email && !/^\S+@\S+\.\S+$/.test(d.email)) return setError("Enter a valid email address.");
        const account = normalizeCrmAccount({ name: d.name.trim(), kind: d.kind, status: d.status, industry: d.industry.trim(), city: d.city.trim(), phone: d.phone.trim(), email: d.email.trim() });
        onSave(account, d.kind === "organization" && d.person.trim() ? { name: d.person.trim(), title: d.title.trim() } : undefined);
      }}>
        <div className={styles.segment} role="radiogroup" aria-label="Customer type">
          {(["organization", "person"] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={d.kind === k} onClick={() => set("kind", k)}>{k === "organization" ? "Business or organization" : "Individual"}</button>
          ))}
        </div>
        <label className={styles.full}>{d.kind === "organization" ? "Business or organization name" : "Full name"}<input autoFocus value={d.name} onChange={(e) => set("name", e.target.value)} /></label>
        <label className={styles.full}>Status
          <span className={styles.statusPick}>
            {crmAccountStatuses.map((s) => (
              <button key={s.key} type="button" data-tone={s.tone} aria-pressed={d.status === s.key} onClick={() => set("status", s.key)}>{s.label}</button>
            ))}
          </span>
        </label>
        {d.kind === "organization" && <label>Industry<input value={d.industry} onChange={(e) => set("industry", e.target.value)} placeholder="optional" /></label>}
        <label>City<input value={d.city} onChange={(e) => set("city", e.target.value)} placeholder="optional" /></label>
        <label>Phone<input value={d.phone} onChange={(e) => set("phone", e.target.value)} placeholder="optional" /></label>
        <label>Email<input value={d.email} onChange={(e) => set("email", e.target.value)} placeholder="optional" /></label>
        {d.kind === "organization" && (
          <>
            <label>Main contact<input value={d.person} onChange={(e) => set("person", e.target.value)} placeholder="optional" /></label>
            <label>Their title<input value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="optional" /></label>
          </>
        )}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.formActions}>
          <button type="button" className={styles.ghost} onClick={onCancel}>Cancel</button>
          <button type="submit" className={styles.primary}>Add customer</button>
        </div>
      </form>
    </Dialog>
  );
}

// ------------------------------------------------------------------ profile

type Tab = "overview" | "activity" | "people" | "tasks" | "deals";

function Profile({ row, workspace, today, onClose, onPatch, onWorkspace, onDelete }: {
  row: CrmAccountRow; workspace: CrmWorkspace; today: string;
  onClose: () => void; onPatch: (patch: Partial<CrmAccount>) => void;
  onWorkspace: (fn: (ws: CrmWorkspace) => CrmWorkspace) => void; onDelete: () => void;
}) {
  const { account } = row;
  const [tab, setTab] = useState<Tab>("overview");
  const [logging, setLogging] = useState(false);
  const tasks = workspace.tasks.filter((t) => t.accountId === account.id);
  const deals = workspace.opportunities.filter((o) => o.accountId === account.id && !o.archivedAt);
  const people = row.people;
  const timeline = [
    ...account.activities.map((a) => ({ ...a, who: "" })),
    ...people.flatMap((p) => p.activities.map((a) => ({ ...a, who: p.name })))
  ].sort((a, b) => b.date.localeCompare(a.date));
  const tone = crmAccountStatuses.find((s) => s.key === account.status)?.tone;

  const logActivity = (activity: CrmActivity, followUp?: { title: string; dueDate: string }) =>
    onWorkspace((ws) => ({
      ...ws,
      accounts: ws.accounts.map((a) => (a.id === account.id ? { ...a, activities: [...a.activities, activity], status: a.status === "lead" ? "prospect" : activity.type === "sale" ? "customer" : a.status } : a)),
      tasks: followUp ? [...ws.tasks, { id: createCrmId("task"), title: followUp.title, dueDate: followUp.dueDate, accountId: account.id, createdAt: Date.now() }] : ws.tasks
    }));

  const tabs: Array<[Tab, string, number?]> = [
    ["overview", "Overview"],
    ["activity", "Activity", timeline.length],
    ["people", "People", people.length],
    ["tasks", "Tasks", tasks.filter((t) => !t.completedAt).length],
    ["deals", "Deals", deals.length]
  ];

  return (
    <Dialog title={account.name} onClose={onClose} wide>
      <header className={styles.profileHead}>
        <span className={styles.avatar} data-tone={tone} data-kind={account.kind} aria-hidden>{initials(account.name)}</span>
        <div className={styles.profileTitle}>
          <h3>{account.name}</h3>
          <small>
            {[account.kind === "person" ? "Individual" : account.industry || "Organization", account.city].filter(Boolean).join(" · ")}
            {" · "}
            <span className={styles.last}><i className={styles.health} data-health={row.health} aria-hidden />{row.lastContact ? `Last contact ${ago(row.lastContact, today).toLowerCase()}` : "Never contacted"}</span>
          </small>
        </div>
        <button type="button" className={styles.iconBtn} aria-label="Close" onClick={onClose}>{I.close}</button>
      </header>

      <div className={styles.profileBar}>
        <span className={styles.statusPick} role="group" aria-label="Status">
          {crmAccountStatuses.map((s) => (
            <button key={s.key} type="button" data-tone={s.tone} aria-pressed={account.status === s.key} onClick={() => onPatch({ status: s.key })}>{s.label}</button>
          ))}
        </span>
        <span className={styles.quick}>
          {account.phone && <a className={styles.iconBtn} href={`tel:${account.phone}`} aria-label={`Call ${account.name}`} title={account.phone}>{I.phone}</a>}
          {account.email && <a className={styles.iconBtn} href={`mailto:${account.email}`} aria-label={`Email ${account.name}`} title={account.email}>{I.mail}</a>}
          <button type="button" className={styles.primary} onClick={() => { setTab("activity"); setLogging(true); }}>{I.plus} Log activity</button>
        </span>
      </div>

      <nav className={styles.tabs} role="tablist" aria-label="Customer sections">
        {tabs.map(([key, label, n]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
            {label}{n !== undefined && n > 0 && <span>{n}</span>}
          </button>
        ))}
      </nav>

      <div className={styles.profileBody}>
        {tab === "overview" && (
          <Overview account={account} row={row} timeline={timeline} deals={deals} today={today} onPatch={onPatch} onDelete={onDelete} onTab={setTab} />
        )}

        {tab === "activity" && (
          <>
            {logging ? (
              <LogForm today={today} onCancel={() => setLogging(false)} onSave={(a, f) => { logActivity(a, f); setLogging(false); }} />
            ) : (
              <button type="button" className={styles.addLine} onClick={() => setLogging(true)}>{I.plus} Log a call, email, meeting, quote or sale</button>
            )}
            <Timeline items={timeline} today={today} onDelete={(id) => onWorkspace((ws) => ({
              ...ws,
              accounts: ws.accounts.map((a) => (a.id === account.id ? { ...a, activities: a.activities.filter((x) => x.id !== id) } : a)),
              contacts: ws.contacts.map((c) => (c.accountId === account.id ? { ...c, activities: c.activities.filter((x) => x.id !== id) } : c))
            }))} />
          </>
        )}

        {tab === "people" && (
          <People people={people}
            onAdd={(p) => onWorkspace((ws) => ({ ...ws, contacts: [...ws.contacts, normalizeCrmContact({ ...p, company: account.kind === "organization" ? account.name : "", accountId: account.id })] }))}
            onRemove={(id) => onWorkspace((ws) => ({ ...ws, contacts: ws.contacts.filter((c) => c.id !== id) }))} />
        )}

        {tab === "tasks" && (
          <Tasks tasks={tasks} today={today}
            onAdd={(t) => onWorkspace((ws) => ({ ...ws, tasks: [...ws.tasks, { ...t, accountId: account.id }] }))}
            onToggle={(id) => onWorkspace((ws) => ({ ...ws, tasks: ws.tasks.map((t) => (t.id === id ? { ...t, completedAt: t.completedAt ? undefined : today } : t)) }))}
            onRemove={(id) => onWorkspace((ws) => ({ ...ws, tasks: ws.tasks.filter((t) => t.id !== id) }))} />
        )}

        {tab === "deals" && (
          <Deals deals={deals}
            onAdd={(d) => onWorkspace((ws) => ({ ...ws, opportunities: [...ws.opportunities, { ...d, accountId: account.id }] }))}
            onStage={(id, stage) => onWorkspace((ws) => ({
              ...ws,
              accounts: stage === "won" ? ws.accounts.map((a) => (a.id === account.id ? { ...a, status: "customer" } : a)) : ws.accounts,
              opportunities: ws.opportunities.map((o) => (o.id === id ? { ...o, stage, updatedAt: Date.now(), stageHistory: [...o.stageHistory, { id: createCrmId("stage"), from: o.stage, to: stage, changedAt: new Date().toISOString() }] } : o))
            }))}
            onRemove={(id) => onWorkspace((ws) => ({ ...ws, opportunities: ws.opportunities.filter((o) => o.id !== id) }))} />
        )}
      </div>
    </Dialog>
  );
}

type TimelineItem = CrmActivity & { who: string };

function Overview({ account, row, timeline, deals, today, onPatch, onDelete, onTab }: {
  account: CrmAccount; row: CrmAccountRow; timeline: TimelineItem[]; deals: CrmOpportunity[]; today: string;
  onPatch: (patch: Partial<CrmAccount>) => void; onDelete: () => void; onTab: (tab: Tab) => void;
}) {
  const [d, setD] = useState({ name: account.name, industry: account.industry, city: account.city, phone: account.phone, email: account.email, website: account.website, tags: account.tags.join(", "), note: account.note });
  const dirty = d.name !== account.name || d.industry !== account.industry || d.city !== account.city || d.phone !== account.phone || d.email !== account.email || d.website !== account.website || d.tags !== account.tags.join(", ") || d.note !== account.note;
  const set = (k: keyof typeof d, v: string) => setD((x) => ({ ...x, [k]: v }));
  const won = deals.filter((x) => x.stage === "won").reduce((s, x) => s + (x.value ?? 0), 0);
  const open = deals.filter((x) => x.stage !== "won" && x.stage !== "lost");
  return (
    <div className={styles.overview}>
      <div className={styles.summary}>
        <button type="button" onClick={() => onTab("tasks")}>
          <small>Next step</small>
          <b>{row.nextTask ? row.nextTask.title : "None set"}</b>
          <span>{row.nextTask ? due(row.nextTask.dueDate, today) : "Add a follow-up"}</span>
        </button>
        <button type="button" onClick={() => onTab("activity")}>
          <small>Last activity</small>
          <b>{timeline[0] ? ACTIVITY[timeline[0].type] : "Nothing logged"}</b>
          <span>{timeline[0] ? ago(timeline[0].date, today) : "Log your first conversation"}</span>
        </button>
        <button type="button" onClick={() => onTab("deals")}>
          <small>Deals</small>
          <b>{won ? `${money(won)} won` : `${open.length} open`}</b>
          <span>{open.length ? `${money(open.reduce((s, x) => s + (x.value ?? 0), 0))} in progress` : "No open deals"}</span>
        </button>
      </div>
      <form className={styles.form} onSubmit={(e) => {
        e.preventDefault();
        if (!d.name.trim()) return;
        onPatch({ name: d.name.trim(), industry: d.industry.trim(), city: d.city.trim(), phone: d.phone.trim(), email: d.email.trim(), website: d.website.trim(), tags: d.tags.split(",").map((t) => t.trim()).filter(Boolean), note: d.note });
      }}>
        <label className={styles.full}>Name<input value={d.name} onChange={(e) => set("name", e.target.value)} /></label>
        {account.kind === "organization" && <label>Industry<input value={d.industry} onChange={(e) => set("industry", e.target.value)} /></label>}
        <label>City<input value={d.city} onChange={(e) => set("city", e.target.value)} /></label>
        <label>Phone<input value={d.phone} onChange={(e) => set("phone", e.target.value)} /></label>
        <label>Email<input value={d.email} onChange={(e) => set("email", e.target.value)} /></label>
        <label>Website<input value={d.website} onChange={(e) => set("website", e.target.value)} /></label>
        <label>Tags<input value={d.tags} onChange={(e) => set("tags", e.target.value)} placeholder="comma separated" /></label>
        <label className={styles.full}>Notes<textarea rows={3} value={d.note} onChange={(e) => set("note", e.target.value)} /></label>
        <div className={styles.formActions}>
          <button type="button" className={styles.danger} onClick={onDelete}>{I.trash} Delete</button>
          <button type="submit" className={styles.primary} disabled={!dirty}>Save changes</button>
        </div>
      </form>
    </div>
  );
}

function LogForm({ today, onCancel, onSave }: { today: string; onCancel: () => void; onSave: (a: CrmActivity, followUp?: { title: string; dueDate: string }) => void }) {
  const [type, setType] = useState<CrmActivityType>("call");
  const [date, setDate] = useState(today);
  const [text, setText] = useState("");
  const [follow, setFollow] = useState(true);
  const [followDate, setFollowDate] = useState(addDays(today, 7));
  const [followTitle, setFollowTitle] = useState("Follow up");
  return (
    <form className={styles.logForm} onSubmit={(e) => {
      e.preventDefault();
      if (!text.trim()) return;
      onSave({ id: createCrmId("activity"), type, date, text: text.trim() }, follow && followDate ? { title: followTitle.trim() || "Follow up", dueDate: followDate } : undefined);
    }}>
      <div className={styles.typePick} role="radiogroup" aria-label="Activity type">
        {LOG_TYPES.map((t) => <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => setType(t)}>{ACTIVITY[t]}</button>)}
      </div>
      <textarea autoFocus rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="What happened? What did they need?" aria-label="What happened" />
      <div className={styles.logRow}>
        <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className={styles.toggle}><input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> Set a follow-up</label>
        {follow && (
          <>
            <label>Follow up on<input type="date" value={followDate} onChange={(e) => setFollowDate(e.target.value)} /></label>
            <label className={styles.grow}>Next step<input value={followTitle} onChange={(e) => setFollowTitle(e.target.value)} /></label>
          </>
        )}
      </div>
      <div className={styles.formActions}>
        <button type="button" className={styles.ghost} onClick={onCancel}>Cancel</button>
        <button type="submit" className={styles.primary} disabled={!text.trim()}>Save activity</button>
      </div>
    </form>
  );
}

function Timeline({ items, today, onDelete }: { items: TimelineItem[]; today: string; onDelete: (id: string) => void }) {
  if (!items.length) return <p className={styles.quiet}>No activity yet. Log the first conversation above.</p>;
  return (
    <ol className={styles.timeline}>
      {items.map((a) => (
        <li key={a.id} data-type={a.type}>
          <span className={styles.tlDot} aria-hidden />
          <div>
            <small><b>{ACTIVITY[a.type]}</b> · {fmt(a.date)} · {ago(a.date, today)}{a.who && ` · with ${a.who}`}</small>
            <p>{a.text}</p>
          </div>
          <button type="button" className={styles.iconBtn} aria-label="Delete activity" onClick={() => onDelete(a.id)}>{I.trash}</button>
        </li>
      ))}
    </ol>
  );
}

function People({ people, onAdd, onRemove }: { people: CrmContact[]; onAdd: (p: Partial<CrmContact>) => void; onRemove: (id: string) => void }) {
  const [adding, setAdding] = useState(false);
  const [d, setD] = useState({ name: "", title: "", email: "", phone: "" });
  return (
    <>
      {people.length > 0 && (
        <ul className={styles.mini}>
          {people.map((p) => (
            <li key={p.id}>
              <span className={styles.avatar} data-kind="person" aria-hidden>{initials(p.name)}</span>
              <span className={styles.rowMain}><b>{p.name}</b><small>{[p.title, p.email, p.phone].filter(Boolean).join(" · ") || "No details yet"}</small></span>
              {p.phone && <a className={styles.iconBtn} href={`tel:${p.phone}`} aria-label={`Call ${p.name}`}>{I.phone}</a>}
              {p.email && <a className={styles.iconBtn} href={`mailto:${p.email}`} aria-label={`Email ${p.name}`}>{I.mail}</a>}
              <button type="button" className={styles.iconBtn} aria-label={`Remove ${p.name}`} onClick={() => onRemove(p.id)}>{I.trash}</button>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <form className={styles.form} onSubmit={(e) => { e.preventDefault(); if (!d.name.trim()) return; onAdd({ ...d, name: d.name.trim() }); setD({ name: "", title: "", email: "", phone: "" }); setAdding(false); }}>
          <label>Name<input autoFocus value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></label>
          <label>Title<input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="optional" /></label>
          <label>Email<input value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} placeholder="optional" /></label>
          <label>Phone<input value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} placeholder="optional" /></label>
          <div className={styles.formActions}>
            <button type="button" className={styles.ghost} onClick={() => setAdding(false)}>Cancel</button>
            <button type="submit" className={styles.primary}>Add person</button>
          </div>
        </form>
      ) : (
        <button type="button" className={styles.addLine} onClick={() => setAdding(true)}>{I.plus} Add a person</button>
      )}
    </>
  );
}

function Tasks({ tasks, today, onAdd, onToggle, onRemove }: { tasks: CrmTask[]; today: string; onAdd: (t: CrmTask) => void; onToggle: (id: string) => void; onRemove: (id: string) => void }) {
  const [d, setD] = useState({ title: "", dueDate: addDays(today, 7) });
  const sorted = [...tasks].sort((a, b) => Number(Boolean(a.completedAt)) - Number(Boolean(b.completedAt)) || a.dueDate.localeCompare(b.dueDate));
  return (
    <>
      <form className={styles.inlineForm} onSubmit={(e) => { e.preventDefault(); if (!d.title.trim()) return; onAdd({ id: createCrmId("task"), title: d.title.trim(), dueDate: d.dueDate, createdAt: Date.now() }); setD({ title: "", dueDate: addDays(today, 7) }); }}>
        <input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="Add a follow-up or task" aria-label="New task" />
        <div>
          <input type="date" value={d.dueDate} onChange={(e) => setD({ ...d, dueDate: e.target.value })} aria-label="Due date" />
          <button type="submit" className={styles.primary}>Add</button>
        </div>
      </form>
      {sorted.length ? (
        <ul className={styles.tasks}>
          {sorted.map((t) => (
            <li key={t.id} data-done={Boolean(t.completedAt) || undefined} data-late={(!t.completedAt && t.dueDate < today) || undefined}>
              <button type="button" className={styles.check} aria-pressed={Boolean(t.completedAt)} aria-label={t.completedAt ? `Reopen ${t.title}` : `Complete ${t.title}`} onClick={() => onToggle(t.id)}>{I.check}</button>
              <span className={styles.taskText}><b>{t.title}</b><small><span>{t.completedAt ? `Done ${fmt(t.completedAt)}` : due(t.dueDate, today)}</span></small></span>
              <button type="button" className={styles.iconBtn} aria-label={`Delete ${t.title}`} onClick={() => onRemove(t.id)}>{I.trash}</button>
            </li>
          ))}
        </ul>
      ) : <p className={styles.quiet}>No tasks for this customer.</p>}
    </>
  );
}

function Deals({ deals, onAdd, onStage, onRemove }: { deals: CrmOpportunity[]; onAdd: (d: CrmOpportunity) => void; onStage: (id: string, stage: CrmOpportunityStage) => void; onRemove: (id: string) => void }) {
  const [d, setD] = useState({ title: "", value: "" });
  return (
    <>
      <form className={styles.inlineForm} onSubmit={(e) => {
        e.preventDefault();
        if (!d.title.trim()) return;
        const value = d.value ? Number(d.value.replace(/[$,]/g, "")) : null;
        onAdd({ id: createCrmId("opportunity"), contactId: "", title: d.title.trim(), stage: "new", value: value !== null && Number.isFinite(value) && value >= 0 ? value : null, expectedClose: "", source: "manual", note: "", stageHistory: [], createdAt: Date.now(), updatedAt: Date.now() });
        setD({ title: "", value: "" });
      }}>
        <input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="Add a deal, e.g. “Spring service contract”" aria-label="Deal name" />
        <div>
          <input inputMode="decimal" value={d.value} onChange={(e) => setD({ ...d, value: e.target.value })} placeholder="$ value" aria-label="Deal value" />
          <button type="submit" className={styles.primary}>Add</button>
        </div>
      </form>
      {deals.length ? (
        <ul className={styles.mini}>
          {deals.map((o) => (
            <li key={o.id} data-stage={o.stage}>
              <span className={styles.rowMain}><b>{o.title}</b><small>{o.value !== null ? money(o.value) : "No value"}{o.source === "referral" ? " · from a referral" : ""}</small></span>
              <select className={styles.select} value={o.stage} onChange={(e) => onStage(o.id, e.target.value as CrmOpportunityStage)} aria-label={`Stage for ${o.title}`}>
                {crmOpportunityStages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
              <button type="button" className={styles.iconBtn} aria-label={`Delete ${o.title}`} onClick={() => onRemove(o.id)}>{I.trash}</button>
            </li>
          ))}
        </ul>
      ) : <p className={styles.quiet}>No deals yet.</p>}
    </>
  );
}

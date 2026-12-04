import type { Referral } from "@/lib/types";
import { stem, words } from "./directory-search";

export type CrmContactStage = "new" | "connected" | "nurturing" | "active" | "dormant";
export type CrmActivityType = "note" | "call" | "email" | "meeting" | "referral" | "quote" | "sale";
export type CrmAccountStatus = "customer" | "prospect" | "lead" | "inactive";

/** A customer or organization: the main record, like a church in Engage. */
export type CrmAccount = {
  id: string;
  name: string;
  kind: "organization" | "person";
  status: CrmAccountStatus;
  industry: string;
  city: string;
  email: string;
  phone: string;
  website: string;
  note: string;
  tags: string[];
  activities: CrmActivity[];
  createdAt: number;
};
export type CrmOpportunityStage = "new" | "contacted" | "proposal" | "won" | "lost";

export type CrmActivity = {
  id: string;
  type: CrmActivityType;
  date: string;
  text: string;
};

export type CrmContact = {
  id: string;
  name: string;
  company: string;
  title: string;
  email: string;
  phone: string;
  metAt: string;
  tags: string[];
  stage: CrmContactStage;
  priority: boolean;
  note: string;
  activities: CrmActivity[];
  createdAt: number;
  /** The customer or organization this person belongs to. */
  accountId?: string;
};

export type CrmOpportunity = {
  id: string;
  contactId: string;
  accountId?: string;
  title: string;
  stage: CrmOpportunityStage;
  value: number | null;
  expectedClose: string;
  source: "manual" | "referral";
  referralId?: string;
  note: string;
  archivedAt?: string;
  stageHistory: CrmOpportunityStageChange[];
  createdAt: number;
  updatedAt: number;
};

export type CrmOpportunityStageChange = {
  id: string;
  from: CrmOpportunityStage;
  to: CrmOpportunityStage;
  changedAt: string;
};

export type CrmTask = {
  id: string;
  title: string;
  dueDate: string;
  contactId?: string;
  accountId?: string;
  opportunityId?: string;
  completedAt?: string;
  createdAt: number;
};

export type CrmWorkspace = {
  businessId: string;
  accounts: CrmAccount[];
  contacts: CrmContact[];
  opportunities: CrmOpportunity[];
  tasks: CrmTask[];
};

export type CrmStore = {
  version: 2;
  workspaces: Record<string, CrmWorkspace>;
};

type LegacyContact = Partial<CrmContact> & { done?: boolean; followUp?: string };

export const crmContactStages: { key: CrmContactStage; label: string }[] = [
  { key: "new", label: "New" },
  { key: "connected", label: "Connected" },
  { key: "nurturing", label: "Nurturing" },
  { key: "active", label: "Active" },
  { key: "dormant", label: "Dormant" }
];

export const crmOpportunityStages: { key: CrmOpportunityStage; label: string }[] = [
  { key: "new", label: "New" },
  { key: "contacted", label: "Contacted" },
  { key: "proposal", label: "Proposal" },
  { key: "won", label: "Won" },
  { key: "lost", label: "Lost" }
];

export function crmContactStageLabel(stage: CrmContactStage) {
  return crmContactStages.find(item => item.key === stage)?.label ?? stage;
}

export function crmOpportunityStageLabel(stage: CrmOpportunityStage) {
  return crmOpportunityStages.find(item => item.key === stage)?.label ?? stage;
}

export function createCrmId(prefix: string) {
  const suffix = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  return `${prefix}-${suffix}`;
}

export function normalizeCrmContact(raw: LegacyContact): CrmContact {
  const stage = crmContactStages.some(item => item.key === raw.stage)
    ? raw.stage as CrmContactStage
    : raw.done ? "connected" : "new";
  return {
    id: raw.id ?? createCrmId("contact"),
    name: raw.name ?? "",
    company: raw.company ?? "",
    title: raw.title ?? "",
    email: raw.email ?? "",
    phone: raw.phone ?? "",
    metAt: raw.metAt ?? "",
    tags: Array.isArray(raw.tags) ? raw.tags.filter((tag): tag is string => typeof tag === "string") : [],
    stage,
    priority: Boolean(raw.priority),
    note: raw.note ?? "",
    activities: Array.isArray(raw.activities) ? raw.activities.filter(activity => Boolean(activity?.id)) : [],
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : Date.now(),
    ...(typeof raw.accountId === "string" && raw.accountId ? { accountId: raw.accountId } : {})
  };
}

export const crmAccountStatuses: { key: CrmAccountStatus; label: string; tone: "green" | "amber" | "gray" | "red" }[] = [
  { key: "customer", label: "Customer", tone: "green" },
  { key: "prospect", label: "Prospect", tone: "amber" },
  { key: "lead", label: "Not contacted", tone: "gray" },
  { key: "inactive", label: "Past customer", tone: "red" }
];

export function crmAccountStatusLabel(status: CrmAccountStatus) {
  return crmAccountStatuses.find(item => item.key === status)?.label ?? status;
}

export function normalizeCrmAccount(raw: Partial<CrmAccount>): CrmAccount {
  return {
    id: raw.id || createCrmId("account"),
    name: raw.name ?? "",
    kind: raw.kind === "person" ? "person" : "organization",
    status: crmAccountStatuses.some(item => item.key === raw.status) ? raw.status as CrmAccountStatus : "lead",
    industry: raw.industry ?? "",
    city: raw.city ?? "",
    email: raw.email ?? "",
    phone: raw.phone ?? "",
    website: raw.website ?? "",
    note: raw.note ?? "",
    tags: Array.isArray(raw.tags) ? raw.tags.filter((tag): tag is string => typeof tag === "string") : [],
    activities: Array.isArray(raw.activities) ? raw.activities.filter(activity => Boolean(activity?.id)) : [],
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : Date.now()
  };
}

const CONTACT_TO_ACCOUNT: Record<CrmContactStage, CrmAccountStatus> = { new: "lead", connected: "prospect", nurturing: "prospect", active: "customer", dormant: "inactive" };

/**
 * Workspaces saved before customers existed only had people. Group them under their
 * company (or make the person their own customer record) so nothing is lost.
 */
function linkAccounts(workspace: Omit<CrmWorkspace, "accounts">, existing: CrmAccount[]): CrmWorkspace {
  const accounts = [...existing];
  const byName = new Map(accounts.map(account => [account.name.trim().toLowerCase(), account]));
  const contacts = workspace.contacts.map(contact => {
    if (contact.accountId && accounts.some(account => account.id === contact.accountId)) return contact;
    const company = contact.company.trim();
    const key = (company || contact.name).trim().toLowerCase();
    if (!key) return contact;
    let account = company ? byName.get(key) : undefined;
    if (!account) {
      account = normalizeCrmAccount({
        name: company || contact.name,
        kind: company ? "organization" : "person",
        status: CONTACT_TO_ACCOUNT[contact.stage],
        email: company ? "" : contact.email,
        phone: company ? "" : contact.phone,
        tags: contact.tags,
        createdAt: contact.createdAt
      });
      accounts.push(account);
      if (company) byName.set(key, account);
    }
    return { ...contact, accountId: account.id };
  });
  const accountOf = new Map(contacts.map(contact => [contact.id, contact.accountId]));
  return {
    ...workspace,
    accounts,
    contacts,
    opportunities: workspace.opportunities.map(item => item.accountId ? item : { ...item, accountId: accountOf.get(item.contactId) }),
    tasks: workspace.tasks.map(task => task.accountId || !task.contactId ? task : { ...task, accountId: accountOf.get(task.contactId) })
  };
}

function emptyWorkspace(businessId: string): CrmWorkspace {
  return { businessId, accounts: [], contacts: [], opportunities: [], tasks: [] };
}

export function normalizeCrmWorkspace(raw: Partial<CrmWorkspace> | undefined, businessId: string): CrmWorkspace {
  return linkAccounts({
    businessId,
    contacts: Array.isArray(raw?.contacts) ? raw.contacts.map(normalizeCrmContact) : [],
    opportunities: Array.isArray(raw?.opportunities) ? raw.opportunities.map(item => ({
      ...item,
      note: typeof item.note === "string" ? item.note : "",
      stageHistory: Array.isArray(item.stageHistory) ? item.stageHistory : []
    })) : [],
    tasks: Array.isArray(raw?.tasks) ? raw.tasks : []
  }, Array.isArray(raw?.accounts) ? raw.accounts.map(normalizeCrmAccount) : []);
}

// Version 1 stored one bare contact array and allowed only one follow-up date per
// contact. Version 2 keeps one workspace per member business and migrates each
// old follow-up into an open task.
export function normalizeCrmStore(raw: unknown, businessId: string): CrmStore {
  if (Array.isArray(raw)) {
    const legacy = raw as LegacyContact[];
    const contacts = legacy.map(normalizeCrmContact);
    const tasks = legacy.flatMap((contact, index) => contact.followUp ? [{
      id: createCrmId("task"),
      title: `Follow up with ${contacts[index].name || "contact"}`,
      dueDate: contact.followUp,
      contactId: contacts[index].id,
      createdAt: contacts[index].createdAt
    }] : []);
    return { version: 2, workspaces: { [businessId]: linkAccounts({ businessId, contacts, opportunities: [], tasks }, []) } };
  }

  if (raw && typeof raw === "object" && "workspaces" in raw) {
    const candidate = raw as { workspaces?: Record<string, Partial<CrmWorkspace>> };
    const workspaces = Object.fromEntries(Object.entries(candidate.workspaces ?? {}).map(([id, workspace]) => [id, normalizeCrmWorkspace(workspace, id)]));
    if (!workspaces[businessId]) workspaces[businessId] = emptyWorkspace(businessId);
    return { version: 2, workspaces };
  }

  return { version: 2, workspaces: { [businessId]: emptyWorkspace(businessId) } };
}

export function crmWorkspace(store: CrmStore, businessId: string): CrmWorkspace {
  return store.workspaces[businessId] ?? emptyWorkspace(businessId);
}

export function updateCrmWorkspace(store: CrmStore, workspace: CrmWorkspace): CrmStore {
  return { ...store, workspaces: { ...store.workspaces, [workspace.businessId]: workspace } };
}

export function crmDaysUntil(date: string, today: string) {
  const milliseconds = new Date(`${date}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime();
  return Math.round(milliseconds / 86_400_000);
}

export function crmDashboard(workspace: CrmWorkspace, today: string) {
  const openTasks = workspace.tasks.filter(task => !task.completedAt);
  return {
    contacts: workspace.contacts.length,
    dueToday: openTasks.filter(task => task.dueDate === today).length,
    overdue: openTasks.filter(task => task.dueDate < today).length,
    openOpportunities: workspace.opportunities.filter(opportunity => !opportunity.archivedAt && opportunity.stage !== "won" && opportunity.stage !== "lost").length,
    wonOpportunities: workspace.opportunities.filter(opportunity => !opportunity.archivedAt && opportunity.stage === "won").length
  };
}

export type CrmCsvPreviewRow = {
  row: number;
  contact: Partial<CrmContact>;
  status: "ready" | "duplicate" | "invalid";
  reason: string;
};

function csvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"' && quoted && text[index + 1] === '"') { cell += '"'; index += 1; }
    else if (character === '"') quoted = !quoted;
    else if (character === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell); if (row.some(value => value.trim())) rows.push(row); row = []; cell = "";
    } else cell += character;
  }
  row.push(cell); if (row.some(value => value.trim())) rows.push(row);
  return rows;
}

function normalizedPhone(value: string) { return value.replace(/\D/g, ""); }

export function previewCrmCsv(text: string, existing: CrmContact[]): CrmCsvPreviewRow[] {
  const rows = csvRows(text.replace(/^\uFEFF/, ""));
  if (rows.length < 2) return [];
  const aliases: Record<string, keyof CrmContact> = { name: "name", company: "company", organization: "company", title: "title", email: "email", phone: "phone", tags: "tags", "met at": "metAt", metat: "metAt", note: "note" };
  const headers = rows[0].map(value => aliases[value.trim().toLowerCase()]);
  const knownEmails = new Set(existing.map(item => item.email.trim().toLowerCase()).filter(Boolean));
  const knownPhones = new Set(existing.map(item => normalizedPhone(item.phone)).filter(Boolean));
  return rows.slice(1, 501).map((values, index) => {
    const contact: Partial<CrmContact> = {};
    headers.forEach((header, column) => {
      if (!header) return;
      const value = (values[column] ?? "").trim();
      if (header === "tags") contact.tags = value.split(/[;,]/).map(tag => tag.trim()).filter(Boolean);
      else (contact as Record<string, unknown>)[header] = value;
    });
    const email = contact.email?.trim().toLowerCase() ?? "";
    const phone = normalizedPhone(contact.phone ?? "");
    if (!contact.name?.trim()) return { row: index + 2, contact, status: "invalid" as const, reason: "Name is required" };
    if (email && !/^\S+@\S+\.\S+$/.test(email)) return { row: index + 2, contact, status: "invalid" as const, reason: "Email is not valid" };
    if ((email && knownEmails.has(email)) || (phone && knownPhones.has(phone))) return { row: index + 2, contact, status: "duplicate" as const, reason: email && knownEmails.has(email) ? "Email already exists" : "Phone already exists" };
    if (email) knownEmails.add(email); if (phone) knownPhones.add(phone);
    return { row: index + 2, contact, status: "ready" as const, reason: "Ready to import" };
  });
}

export function validateCrmWorkspace(workspace: CrmWorkspace) {
  if (!workspace.businessId || workspace.businessId.length > 200) throw new Error("Invalid CRM business.");
  if (!Array.isArray(workspace.contacts) || !Array.isArray(workspace.opportunities) || !Array.isArray(workspace.tasks)) throw new Error("Invalid CRM workspace.");
  if (workspace.accounts !== undefined && (!Array.isArray(workspace.accounts) || workspace.accounts.length > 10_000)) throw new Error("Invalid CRM customers.");
  if (workspace.contacts.length > 10_000 || workspace.opportunities.length > 10_000 || workspace.tasks.length > 20_000) throw new Error("CRM workspace is too large.");
  const strings = (values: unknown[]) => values.every(value => typeof value === "string" && value.length <= 10_000);
  if (!(workspace.accounts ?? []).every(account => account && strings([account.id, account.name, account.industry, account.city, account.email, account.phone, account.website, account.note]) && crmAccountStatuses.some(status => status.key === account.status) && Array.isArray(account.tags) && Array.isArray(account.activities))) throw new Error("Invalid CRM customer.");
  if (!workspace.contacts.every(contact => contact && strings([contact.id, contact.name, contact.company, contact.title, contact.email, contact.phone, contact.metAt, contact.note]) && Array.isArray(contact.tags) && Array.isArray(contact.activities))) throw new Error("Invalid CRM contact.");
  if (!workspace.opportunities.every(opportunity => opportunity && strings([opportunity.id, opportunity.contactId, opportunity.title, opportunity.expectedClose, opportunity.note]) && crmOpportunityStages.some(stage => stage.key === opportunity.stage) && Array.isArray(opportunity.stageHistory))) throw new Error("Invalid CRM opportunity.");
  if (!workspace.tasks.every(task => task && strings([task.id, task.title, task.dueDate]) && (!task.contactId || typeof task.contactId === "string") && (!task.opportunityId || typeof task.opportunityId === "string"))) throw new Error("Invalid CRM task.");
  const payload = JSON.stringify(workspace);
  if (payload.length > 2_000_000) throw new Error("CRM workspace is too large.");
  return payload;
}

export function receivedReferralCandidates(referrals: Referral[], memberId: string, workspace: CrmWorkspace) {
  const converted = new Set(workspace.opportunities.map(opportunity => opportunity.referralId).filter(Boolean));
  return referrals.filter(referral => referral.receiverId === memberId && referral.status === "sent" && !converted.has(referral.id));
}

// ---------------------------------------------------------------- customer list helpers

export type CrmContactHealth = "recent" | "due" | "stale" | "never";

/** Most recent logged activity for a customer, including activity logged on its people. */
export function crmLastContact(account: CrmAccount, workspace: CrmWorkspace): string {
  const dates = [
    ...account.activities.map(activity => activity.date),
    ...workspace.contacts.filter(contact => contact.accountId === account.id).flatMap(contact => contact.activities.map(activity => activity.date))
  ].filter(Boolean);
  return dates.sort().at(-1) ?? "";
}

/** Green within 30 days, amber within 90, red after that: the same signal as Engage's contact dot. */
export function crmContactHealth(lastContact: string, today: string): CrmContactHealth {
  if (!lastContact) return "never";
  const days = -crmDaysUntil(lastContact, today);
  return days <= 30 ? "recent" : days <= 90 ? "due" : "stale";
}

export type CrmAccountRow = {
  account: CrmAccount;
  lastContact: string;
  health: CrmContactHealth;
  people: CrmContact[];
  nextTask?: CrmTask;
  openDeals: CrmOpportunity[];
  wonValue: number;
};

export function crmAccountRows(workspace: CrmWorkspace, today: string): CrmAccountRow[] {
  return workspace.accounts.map(account => {
    const lastContact = crmLastContact(account, workspace);
    const deals = workspace.opportunities.filter(item => item.accountId === account.id && !item.archivedAt);
    return {
      account,
      lastContact,
      health: crmContactHealth(lastContact, today),
      people: workspace.contacts.filter(contact => contact.accountId === account.id),
      nextTask: workspace.tasks.filter(task => task.accountId === account.id && !task.completedAt).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0],
      openDeals: deals.filter(item => item.stage !== "won" && item.stage !== "lost"),
      wonValue: deals.filter(item => item.stage === "won").reduce((sum, item) => sum + (item.value ?? 0), 0)
    };
  });
}

export type CrmAttention = { id: string; accountId?: string; title: string; reason: string; level: "urgent" | "soon" };

/** What needs doing: overdue follow-ups, customers going quiet, prospects nobody has called. */
export function crmAttention(workspace: CrmWorkspace, today: string): CrmAttention[] {
  const names = new Map(workspace.accounts.map(account => [account.id, account.name]));
  const items: CrmAttention[] = workspace.tasks
    .filter(task => !task.completedAt && task.dueDate && task.dueDate < today)
    .map(task => ({ id: `task-${task.id}`, accountId: task.accountId, title: task.accountId ? names.get(task.accountId) ?? task.title : task.title, reason: `${task.title} · overdue ${-crmDaysUntil(task.dueDate, today)}d`, level: "urgent" as const }));
  const hasOpenTask = new Set(workspace.tasks.filter(task => !task.completedAt && task.accountId).map(task => task.accountId));
  for (const row of crmAccountRows(workspace, today)) {
    if (hasOpenTask.has(row.account.id)) continue;
    if (row.account.status === "customer" && (row.health === "stale" || row.health === "never")) {
      items.push({ id: `quiet-${row.account.id}`, accountId: row.account.id, title: row.account.name, reason: row.lastContact ? `Customer, no contact in ${-crmDaysUntil(row.lastContact, today)} days` : "Customer with no contact logged", level: "soon" });
    } else if (row.account.status === "prospect" && row.health !== "recent") {
      items.push({ id: `prospect-${row.account.id}`, accountId: row.account.id, title: row.account.name, reason: row.lastContact ? `Prospect, last contact ${-crmDaysUntil(row.lastContact, today)} days ago` : "Prospect with no contact logged", level: "soon" });
    }
  }
  return items;
}

/** Search customers by name, industry, city, tags, notes and the people who work there. */
export function crmSearchAccounts(rows: CrmAccountRow[], query: string): CrmAccountRow[] {
  const terms = words(query);
  if (!terms.length) return rows;
  return rows.filter(row => {
    const haystack = words([row.account.name, row.account.industry, row.account.city, row.account.email, row.account.phone, row.account.tags.join(" "), row.account.note, ...row.people.map(person => `${person.name} ${person.title} ${person.email}`)].join(" "));
    const stems = haystack.map(stem);
    return terms.every(term => haystack.some((w, i) => w.startsWith(term) || stems[i] === stem(term)));
  });
}

/** Rows ready to import, grouped into customers by their Company column. */
export function crmImportPlan(rows: CrmCsvPreviewRow[], workspace: CrmWorkspace) {
  const ready = rows.filter(row => row.status === "ready");
  const byName = new Map(workspace.accounts.map(account => [account.name.trim().toLowerCase(), account.id]));
  const accounts: CrmAccount[] = [];
  const contacts: CrmContact[] = ready.map(row => {
    const contact = normalizeCrmContact(row.contact);
    const name = (contact.company || contact.name).trim();
    const key = name.toLowerCase();
    let accountId = contact.company ? byName.get(key) : undefined;
    if (!accountId) {
      const account = normalizeCrmAccount({ name, kind: contact.company ? "organization" : "person", status: "lead", email: contact.company ? "" : contact.email, phone: contact.company ? "" : contact.phone, tags: contact.tags });
      accounts.push(account);
      accountId = account.id;
      if (contact.company) byName.set(key, accountId);
    }
    return { ...contact, accountId };
  });
  return { accounts, contacts };
}

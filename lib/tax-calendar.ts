// Tax & Compliance Calendar: common federal, Pennsylvania and local deadlines
// generated for any year, filtered to the kind of business, plus calendar export.
// Planning dates only, not tax advice.

export type TaxScope = "Federal" | "PA" | "Local";
export type Entity = "sole" | "llc" | "partnership" | "scorp" | "ccorp";
export type TaxProfile = { entity?: Entity; employees?: boolean };
export type CustomDeadline = { id: string; date: string; title: string; detail: string; scope: TaxScope };
export type TaxStore = { done: string[]; custom: CustomDeadline[]; profile?: TaxProfile };
export type Deadline = { id: string; date: string; title: string; detail: string; scope: TaxScope; custom: boolean; who?: string };

export const ENTITY_LABEL: Record<Entity, string> = {
  sole: "Sole proprietor",
  llc: "LLC",
  partnership: "Partnership",
  scorp: "S-corp",
  ccorp: "C-corp"
};

type Rule = {
  key: string;
  month: number; // 1-12
  day: number;
  title: (y: number) => string;
  detail: string;
  scope: TaxScope;
  /** Entities it applies to; all when absent. */
  entities?: Entity[];
  employers?: boolean;
  who?: string;
};

const ALL_PASS: Entity[] = ["llc", "partnership", "scorp"];

export const TAX_RULES: Rule[] = [
  { key: "q4-est", month: 1, day: 15, title: (y) => `Q4 ${y - 1} estimated tax`, detail: "Last estimated income tax payment for the prior year.", scope: "Federal" },
  { key: "w2-1099", month: 1, day: 31, title: () => "W-2s and 1099-NECs due", detail: "Send wage and contractor statements and file them with the SSA and IRS. Applies if you paid employees or contractors $600 or more.", scope: "Federal" },
  { key: "941-q4", month: 1, day: 31, title: (y) => `Q4 ${y - 1} payroll return (Form 941)`, detail: "Quarterly federal payroll tax return.", scope: "Federal", employers: true, who: "Employers" },
  { key: "pass-through", month: 3, day: 15, title: () => "S-corp and partnership returns", detail: "Form 1120-S or 1065 due, or file for an extension. Send K-1s to owners.", scope: "Federal", entities: ALL_PASS, who: "S-corps, partnerships, multi-member LLCs" },
  { key: "individual", month: 4, day: 15, title: () => "Personal and C-corp returns · Q1 estimate", detail: "Form 1040 or 1120, or an extension, and the first estimated tax payment of the year.", scope: "Federal" },
  { key: "pa-40", month: 4, day: 15, title: () => "PA personal income tax", detail: "PA-40 return and any balance due.", scope: "PA" },
  { key: "local", month: 4, day: 15, title: () => "Local business privilege / mercantile tax", detail: "Local business taxes vary by municipality. Check with your township or the City of Reading.", scope: "Local" },
  { key: "941-q1", month: 4, day: 30, title: (y) => `Q1 ${y} payroll return (Form 941)`, detail: "Quarterly federal payroll tax return.", scope: "Federal", employers: true, who: "Employers" },
  { key: "q2-est", month: 6, day: 15, title: (y) => `Q2 ${y} estimated tax`, detail: "Second estimated income tax payment.", scope: "Federal" },
  { key: "pa-annual-corp", month: 6, day: 30, title: () => "PA annual report · corporations", detail: "Annual report to the PA Department of State for corporations.", scope: "PA", entities: ["scorp", "ccorp"], who: "Corporations" },
  { key: "941-q2", month: 7, day: 31, title: (y) => `Q2 ${y} payroll return (Form 941)`, detail: "Quarterly federal payroll tax return.", scope: "Federal", employers: true, who: "Employers" },
  { key: "q3-est", month: 9, day: 15, title: (y) => `Q3 ${y} estimated tax · extended S-corp and partnership returns`, detail: "Third estimated payment. Extended 1120-S and 1065 returns are due.", scope: "Federal" },
  { key: "pa-annual-llc", month: 9, day: 30, title: () => "PA annual report · LLCs", detail: "Annual report to the PA Department of State for LLCs.", scope: "PA", entities: ["llc"], who: "LLCs" },
  { key: "extended", month: 10, day: 15, title: () => "Extended personal and C-corp returns", detail: "Final deadline for returns on extension.", scope: "Federal" },
  { key: "941-q3", month: 10, day: 31, title: (y) => `Q3 ${y} payroll return (Form 941)`, detail: "Quarterly federal payroll tax return.", scope: "Federal", employers: true, who: "Employers" }
];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** A deadline on a Saturday or Sunday moves to the next Monday. */
export function businessDay(year: number, month: number, day: number) {
  const d = new Date(year, month - 1, day, 12);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return iso(d);
}

export function appliesTo(rule: Rule, profile: TaxProfile = {}) {
  if (rule.employers && profile.employees === false) return false;
  if (rule.entities && profile.entity && !rule.entities.includes(profile.entity)) return false;
  return true;
}

export function deadlinesFor(years: number[], profile: TaxProfile = {}): Deadline[] {
  return years.flatMap((y) =>
    TAX_RULES.filter((r) => appliesTo(r, profile)).map((r) => ({
      id: `${y}-${r.key}`,
      date: businessDay(y, r.month, r.day),
      title: r.title(y),
      detail: r.detail,
      scope: r.scope,
      custom: false,
      who: r.who
    }))
  );
}

// Earlier versions stored done items by position in a fixed 2026 list.
const OLD_2026 = ["q4-est", "w2-1099", "pass-through", "individual", "pa-40", "q2-est", "pa-annual-corp", "q3-est", "extended", "local"];

export function normalizeTaxStore(raw: Partial<TaxStore> | null | undefined): TaxStore {
  const done = Array.isArray(raw?.done) ? raw!.done.map((id) => {
    const m = /^s-(\d+)$/.exec(id);
    return m && OLD_2026[Number(m[1])] ? `2026-${OLD_2026[Number(m[1])]}` : id;
  }) : [];
  return { done, custom: Array.isArray(raw?.custom) ? raw!.custom : [], profile: raw?.profile ?? {} };
}

export function daysBetween(from: string, to: string) {
  return Math.round((new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86_400_000);
}

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

/** An iCalendar file with an all-day event and a reminder a week before for each deadline. */
export function toIcs(items: Array<Pick<Deadline, "id" | "date" | "title" | "detail">>, stamp = new Date()) {
  const ts = stamp.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Berks County Collab//Tax Calendar//EN", "CALSCALE:GREGORIAN"];
  for (const d of items) {
    const start = d.date.replace(/-/g, "");
    const next = new Date(`${d.date}T12:00:00`);
    next.setDate(next.getDate() + 1);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${d.id}@berkscollab`,
      `DTSTAMP:${ts}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${iso(next).replace(/-/g, "")}`,
      `SUMMARY:${icsText(d.title)}`,
      ...(d.detail ? [`DESCRIPTION:${icsText(d.detail)}`] : []),
      "BEGIN:VALARM",
      "TRIGGER:-P7D",
      "ACTION:DISPLAY",
      `DESCRIPTION:${icsText(d.title)}`,
      "END:VALARM",
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

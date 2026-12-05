"use client";

import { useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import type {
  Business,
  Comment,
  CommunityPost,
  Member,
  MembershipTier,
  Reaction,
  Referral,
  ReferralStatus,
  Rsvp,
  CommunityEvent,
  SupportRequest,
  SupportStatus,
  UserRole
} from "@/lib/types";
import { eventTypeLabels, referralStatusLabels, supportStatuses, tierLabels } from "@/lib/types";
import { REFERRAL_SENT_POINTS, REFERRAL_WON_BONUS_POINTS } from "@/lib/referral-points";
import {
  ANNOUNCEMENT_TEMPLATES,
  attentionItems,
  buildCsv,
  canonicalSupportStatus,
  correctReferralStatus,
  countBy,
  DAY_MS,
  duplicateEvent,
  filterModerationPosts,
  isStaleReferral,
  MODERATION_REASONS,
  pct,
  QUICK_REPLIES,
  recordModerationAction,
  sectorFor,
  timeAgo,
  updateBusinessProfile,
  validateEventCapacity,
  validateEventTiming,
  type AttentionItem,
  type ModerationFilter
} from "@/lib/admin-console";
import s from "./admin/admin.module.css";

// Best-effort unique id for records created in the admin console.
function newId(prefix: string): string {
  const rand = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
  return `${prefix}-${rand}`;
}

export type AdminTab = "today" | "reports" | "members" | "referrals" | "events" | "moderation" | "support" | "broadcast";
const ADMIN_TABS: { key: AdminTab; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "members", label: "Members" },
  { key: "referrals", label: "Referrals" },
  { key: "events", label: "Events" },
  { key: "moderation", label: "Feed" },
  { key: "support", label: "Support" },
  { key: "broadcast", label: "Announce" },
  { key: "reports", label: "Reports" }
];

const BROADCAST_DRAFT_KEY = "sbra.admin.broadcast-draft";

type RangeKey = "30" | "90" | "365";
const RANGES: { key: RangeKey; label: string }[] = [
  { key: "30", label: "30 days" },
  { key: "90", label: "90 days" },
  { key: "365", label: "12 months" }
];

const PALETTE = ["#2f8fdc", "#e0343a", "#f7d744", "#c9cfd7", "#7d8fd6", "#6f7884"];

const shortDate = (ts: number) => new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const dateTime = (ts: number) => new Date(ts).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");

function toDateTimeLocal(ts?: number): string {
  if (!ts) return "";
  const offset = new Date(ts).getTimezoneOffset() * 60_000;
  return new Date(ts - offset).toISOString().slice(0, 16);
}

// Builds a CSV file from rows and hands it to the browser as a download.
function downloadCsv(filename: string, rows: (string | number)[][]) {
  const blob = new Blob([buildCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking synchronously can turn a valid export into a silent no-op.
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

// ---------------------------------------------------------------------------
// Small building blocks
// ---------------------------------------------------------------------------

const ico = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const Icon = {
  search: <svg {...ico}><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></svg>,
  download: <svg {...ico}><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>,
  plus: <svg {...ico}><path d="M12 5v14M5 12h14" /></svg>,
  check: <svg {...ico}><path d="m5 12 5 5 9-10" /></svg>,
  x: <svg {...ico}><path d="M6 6l12 12M18 6 6 18" /></svg>,
  trash: <svg {...ico}><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg>,
  edit: <svg {...ico}><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>,
  copy: <svg {...ico}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></svg>,
  users: <svg {...ico}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" /></svg>,
  arrow: <svg {...ico}><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
  chevron: <svg {...ico}><path d="m9 6 6 6-6 6" /></svg>,
  user: <svg {...ico}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>,
  help: <svg {...ico}><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01" /></svg>,
  swap: <svg {...ico}><path d="M7 7h11l-3-3M17 17H6l3 3" /></svg>,
  calendar: <svg {...ico}><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></svg>,
  megaphone: <svg {...ico}><path d="M4 10v4h3l7 4V6L7 10zM17 9a4 4 0 0 1 0 6" /></svg>,
  print: <svg {...ico}><path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2M7 14h10v6H7z" /></svg>
};

function Search({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <label className={s.search}>
      {Icon.search}
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} />
      {value && <button type="button" aria-label="Clear search" onClick={() => onChange("")}>{Icon.x}</button>}
    </label>
  );
}

function Pills<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { key: T; label: string; count?: number; tone?: string }[]; label: string }) {
  return (
    <div className={s.pills} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.key} type="button" aria-pressed={value === o.key} data-tone={o.tone} onClick={() => onChange(o.key)}>
          {o.label}{o.count !== undefined && <span>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

function Head({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className={s.head}>
      <div>
        <h3>{title}</h3>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className={s.headActions}>{children}</div>}
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className={s.stat} data-tone={tone}>
      <small>{label}</small>
      <b>{value}</b>
      {sub && <span>{sub}</span>}
    </div>
  );
}

function Card({ title, sub, action, children, className }: { title?: string; sub?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`${s.card} ${className ?? ""}`} aria-label={title}>
      {(title || action) && (
        <div className={s.cardHead}>
          <div>{title && <h4>{title}</h4>}{sub && <small>{sub}</small>}</div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function CsvButton({ onClick }: { onClick: () => void }) {
  return <button type="button" className={s.iconText} onClick={onClick} title="Download as CSV">{Icon.download}CSV</button>;
}

function Bars({ rows, max, suffix = "" }: { rows: { label: string; value: number; sub?: string; color?: string }[]; max?: number; suffix?: string }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className={s.bars}>
      {rows.map((r, i) => (
        <div key={r.label} className={s.bar}>
          <span title={r.label}>{r.label}</span>
          <i><em style={{ width: `${(r.value / top) * 100}%`, background: r.color ?? PALETTE[i % PALETTE.length] }} /></i>
          <b>{r.value}{suffix}</b>
          {r.sub !== undefined && <small>{r.sub}</small>}
        </div>
      ))}
    </div>
  );
}

function Donut({ segments, centerLabel, centerValue }: { segments: { label: string; value: number; color: string }[]; centerLabel: string; centerValue: string }) {
  const total = segments.reduce((sum, seg) => sum + seg.value, 0);
  const r = 42, c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg viewBox="0 0 120 120" className={s.donut} role="img" aria-label={`${centerLabel}: ${centerValue}`}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="14" />
      {segments.map((seg) => {
        const len = total === 0 ? 0 : (seg.value / total) * c;
        const el = <circle key={seg.label} cx="60" cy="60" r={r} fill="none" stroke={seg.color} strokeWidth="14" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} transform="rotate(-90 60 60)" />;
        offset += len;
        return el;
      })}
      <text x="60" y="58" textAnchor="middle" className={s.donutValue}>{centerValue}</text>
      <text x="60" y="74" textAnchor="middle" className={s.donutLabel}>{centerLabel}</text>
    </svg>
  );
}

function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <ul className={s.legend}>
      {items.map((item) => (
        <li key={item.label}><i style={{ background: item.color }} /><span>{item.label}</span>{item.value && <b>{item.value}</b>}</li>
      ))}
    </ul>
  );
}

function Columns({ points }: { points: { label: string; value: number }[] }) {
  const max = Math.max(1, ...points.map((p) => p.value));
  return (
    <div className={s.columns} role="img" aria-label={points.map((p) => `${p.label}: ${p.value}`).join(", ")}>
      {points.map((p, i) => (
        <div key={p.label}>
          <i style={{ height: `${(p.value / max) * 100}%` }} data-last={i === points.length - 1 || undefined} data-empty={p.value === 0 || undefined}>{p.value > 0 && <b>{p.value}</b>}</i>
          <small>{p.label}</small>
        </div>
      ))}
    </div>
  );
}

function Trend({ points }: { points: { label: string; value: number }[] }) {
  const W = 320, H = 110, P = 8;
  const max = Math.max(1, ...points.map((p) => p.value));
  const min = Math.min(...points.map((p) => p.value));
  const step = (W - P * 2) / Math.max(1, points.length - 1);
  const xy = points.map((p, i) => [P + i * step, P + (H - 2 * P) * (1 - (p.value - min) / Math.max(1, max - min))] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.trend} preserveAspectRatio="none" role="img" aria-label="Trend chart">
        <path d={`${line} L${xy[xy.length - 1][0]},${H} L${P},${H} Z`} fill="rgba(47,143,220,0.14)" />
        <path d={line} fill="none" stroke="#2f8fdc" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className={s.axis}><span>{points[0]?.label}</span><span>{points[points.length - 1]?.label}</span></div>
    </>
  );
}

const SUPPORT_TONE: Record<SupportStatus, string> = { Open: "red", "In progress": "amber", Resolved: "green" };

// ---------------------------------------------------------------------------
// The view
// ---------------------------------------------------------------------------

export function AdminView({
  businesses,
  members,
  referrals,
  events,
  rsvps,
  requests,
  posts,
  comments,
  reactions,
  importNote,
  adminNote,
  onAdminAction,
  onImport,
  currentMember,
  onUpdateMembers,
  onUpdateBusinesses,
  onUpdatePosts,
  onUpdateComments,
  onUpdateReactions,
  onUpdateRequests,
  onUpdateEvents,
  onUpdateRsvps,
  onUpdateReferrals,
  persistEnabled,
  onResetData,
  initialTab
}: {
  businesses: Business[];
  members: Member[];
  referrals: Referral[];
  events: CommunityEvent[];
  rsvps: Rsvp[];
  requests: SupportRequest[];
  posts: CommunityPost[];
  comments: Comment[];
  reactions: Reaction[];
  importNote: string;
  adminNote: string;
  onAdminAction: (note: string) => void;
  onImport: (file: File | undefined) => void;
  currentMember?: Member;
  onUpdateMembers: Dispatch<SetStateAction<Member[]>>;
  onUpdateBusinesses: Dispatch<SetStateAction<Business[]>>;
  onUpdatePosts: Dispatch<SetStateAction<CommunityPost[]>>;
  onUpdateComments: Dispatch<SetStateAction<Comment[]>>;
  onUpdateReactions: Dispatch<SetStateAction<Reaction[]>>;
  onUpdateRequests: Dispatch<SetStateAction<SupportRequest[]>>;
  onUpdateEvents: Dispatch<SetStateAction<CommunityEvent[]>>;
  onUpdateRsvps: Dispatch<SetStateAction<Rsvp[]>>;
  onUpdateReferrals: Dispatch<SetStateAction<Referral[]>>;
  persistEnabled: boolean;
  onResetData: () => void;
  initialTab?: AdminTab;
}) {
  const [tab, setTab] = useState<AdminTab>(initialTab ?? "today");
  const [memberFilter, setMemberFilter] = useState<"all" | "pending" | "staff" | "owners">(initialTab === "members" ? "pending" : "all");
  const [range, setRange] = useState<RangeKey>("90");
  // The note the app starts with is a placeholder; show notes only once an action sets one.
  const firstNote = useRef(adminNote);
  const showNote = adminNote && adminNote !== firstNote.current;

  useEffect(() => {
    if (!initialTab) return;
    setTab(initialTab);
    if (initialTab === "members") setMemberFilter("pending");
  }, [initialTab]);

  function go(next: AdminTab) {
    setTab(next);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const now = Date.now();
  const rangeStart = now - Number(range) * DAY_MS;
  const rangeLabel = RANGES.find((entry) => entry.key === range)?.label ?? "";

  const memberById = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);
  const businessById = useMemo(() => new Map(businesses.map((business) => [business.id, business])), [businesses]);
  const nameOf = (id?: string) => (id ? memberById.get(id)?.name : undefined);
  const bizOfMember = (id?: string) => {
    const m = id ? memberById.get(id) : undefined;
    return m ? businessById.get(m.businessId)?.name : undefined;
  };
  const goingFor = (eventId: string) => rsvps.filter((rsvp) => rsvp.eventId === eventId && rsvp.status === "going").length;

  // --- Reports data -----------------------------------------------------------
  const sectors = useMemo(() => {
    const counts = countBy(businesses, (business) => sectorFor(business.category));
    return [...counts.entries()].map(([sector, count]) => ({ sector, count })).sort((a, b) => b.count - a.count);
  }, [businesses]);
  const distinctCategories = new Set(businesses.map((business) => business.category)).size;

  const tiers = useMemo(() => {
    const counts = countBy(businesses, (business) => business.tier);
    return (Object.keys(tierLabels) as MembershipTier[]).map((tier, index) => ({ label: tierLabels[tier], value: counts.get(tier) ?? 0, color: PALETTE[index] }));
  }, [businesses]);

  const rangedReferrals = referrals.filter((referral) => referral.createdAt >= rangeStart);
  const pipeline = {
    sent: rangedReferrals.length,
    won: rangedReferrals.filter((referral) => referral.status === "won").length,
    notWon: rangedReferrals.filter((referral) => referral.status === "not_won").length
  };
  const referralPoints = pipeline.sent * REFERRAL_SENT_POINTS + pipeline.won * REFERRAL_WON_BONUS_POINTS;
  const openReferrals = referrals.filter((referral) => referral.status === "sent");
  const staleReferrals = openReferrals.filter((referral) => isStaleReferral(referral, now));

  const weeklyReferrals = useMemo(() => {
    const weeks = 8;
    return Array.from({ length: weeks }, (_, index) => {
      const end = now - (weeks - 1 - index) * 7 * DAY_MS;
      const start = end - 7 * DAY_MS;
      const value = referrals.filter((referral) => referral.createdAt > start && referral.createdAt <= end).length;
      return { label: index === weeks - 1 ? "This wk" : `${weeks - 1 - index}w`, value };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [referrals]);

  const topGivers = useMemo(() => {
    const stats = new Map<string, { sent: number; won: number; points: number }>();
    for (const referral of rangedReferrals) {
      const entry = stats.get(referral.giverId) ?? { sent: 0, won: 0, points: 0 };
      entry.sent += 1;
      entry.points += REFERRAL_SENT_POINTS;
      if (referral.status === "won") {
        entry.won += 1;
        entry.points += REFERRAL_WON_BONUS_POINTS;
      }
      stats.set(referral.giverId, entry);
    }
    return [...stats.entries()].map(([giverId, entry]) => ({ giverId, ...entry })).sort((a, b) => b.points - a.points || b.sent - a.sent).slice(0, 5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [referrals, range]);

  const attendance = useMemo(
    () =>
      [...events]
        .sort((a, b) => a.startsAt - b.startsAt)
        .map((event) => {
          const responses = rsvps.filter((rsvp) => rsvp.eventId === event.id);
          const going = responses.filter((rsvp) => rsvp.status === "going").length;
          const maybe = responses.filter((rsvp) => rsvp.status === "maybe").length;
          const checkedIn = responses.filter((rsvp) => rsvp.checkedIn).length;
          return { event, going, maybe, checkedIn, fill: event.capacity ? pct(going, event.capacity) : null };
        }),
    [events, rsvps]
  );
  const scheduledEventCount = events.filter((event) => event.status !== "canceled").length;
  const totalGoing = attendance.filter((row) => row.event.status !== "canceled").reduce((sum, row) => sum + row.going, 0);

  const openRequests = requests.filter((request) => canonicalSupportStatus(request.status) !== "Resolved");
  const newRequests = requests.filter((request) => canonicalSupportStatus(request.status) === "Open");
  const supportByCategory = [...countBy(requests, (request) => request.category).entries()].sort((a, b) => b[1] - a[1]);

  const reactionMix = (["celebrate", "support", "insightful"] as const).map((type, index) => ({
    label: type[0].toUpperCase() + type.slice(1),
    value: reactions.filter((reaction) => reaction.type === type).length,
    color: PALETTE[index]
  }));
  const engagementPerPost = posts.length === 0 ? "0" : ((comments.length + reactions.length) / posts.length).toFixed(1);
  const activeMembers = new Set([
    ...comments.map((comment) => comment.authorId),
    ...reactions.map((reaction) => reaction.memberId),
    ...rsvps.map((rsvp) => rsvp.memberId),
    ...referrals.map((referral) => referral.giverId)
  ]).size;

  const completeness = [
    { label: "Logo uploaded", value: businesses.filter((business) => business.logo).length },
    { label: "Website listed", value: businesses.filter((business) => business.website).length },
    { label: "Member offer", value: businesses.filter((business) => business.memberOffer).length },
    { label: "Ideal referral set", value: businesses.filter((business) => business.referralsWanted.trim()).length },
    { label: "Owner login claimed", value: members.filter((member) => member.isOwner).length }
  ].map((row) => ({ ...row, pct: pct(row.value, businesses.length) }));

  // Sample trend until the backend records join dates; the last point is the live count.
  const growth = useMemo(() => {
    const shape = [0.52, 0.55, 0.58, 0.63, 0.66, 0.71, 0.74, 0.8, 0.85, 0.9, 0.95, 1];
    return shape.map((factor, index) => {
      const date = new Date(now);
      date.setDate(1);
      date.setMonth(date.getMonth() - (11 - index));
      return { label: date.toLocaleDateString(undefined, { month: "short" }), value: Math.round(businesses.length * factor) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businesses.length]);
  const growthFirst = growth[0].value;
  const growthLast = growth[growth.length - 1].value;

  // --- Today ------------------------------------------------------------------
  const attention = attentionItems({
    members,
    businessName: (id) => businessById.get(id)?.name,
    memberName: nameOf,
    requests,
    referrals,
    events,
    going: goingFor,
    now
  });
  const eventsThisWeek = attention.filter((item) => item.kind === "event").length;

  // --- Members & businesses ---------------------------------------------------
  const [memberQuery, setMemberQuery] = useState("");
  const [panel, setPanel] = useState<null | "addMember" | "addBusiness" | "editBusiness">(null);
  const [newMember, setNewMember] = useState({ name: "", title: "", email: "", phone: "", businessId: "" });
  const [newBusiness, setNewBusiness] = useState({ name: "", category: "", city: "Berks County, PA" });
  const [businessDraft, setBusinessDraft] = useState<Business | null>(null);

  const pendingCount = members.filter((member) => member.pending).length;
  const staffCount = members.filter((member) => member.role === "admin" || member.role === "staff").length;
  const ownerCount = members.filter((member) => member.isOwner).length;
  const memberRows = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    return members
      .map((member) => ({ member, business: businessById.get(member.businessId) }))
      .filter(({ member }) =>
        memberFilter === "all" ? true
          : memberFilter === "pending" ? member.pending
            : memberFilter === "staff" ? member.role === "admin" || member.role === "staff"
              : member.isOwner)
      .filter(({ member, business }) => !q || `${member.name} ${member.email} ${member.title} ${business?.name ?? ""} ${business?.category ?? ""}`.toLowerCase().includes(q))
      .sort((a, b) => Number(Boolean(b.member.pending)) - Number(Boolean(a.member.pending)) || a.member.name.localeCompare(b.member.name));
  }, [members, memberQuery, memberFilter, businessById]);
  const [memberLimit, setMemberLimit] = useState(40);
  const sortedBusinesses = useMemo(() => [...businesses].sort((a, b) => a.name.localeCompare(b.name)), [businesses]);

  function setMemberRole(memberId: string, role: UserRole) {
    onUpdateMembers((prev) => prev.map((member) => (member.id === memberId ? { ...member, role } : member)));
    onAdminAction(`Role updated to ${role}.`);
  }
  function toggleOwner(memberId: string) {
    onUpdateMembers((prev) => prev.map((member) => (member.id === memberId ? { ...member, isOwner: !member.isOwner } : member)));
  }
  function approveMember(memberId: string) {
    onUpdateMembers((prev) => prev.map((member) => (member.id === memberId ? { ...member, pending: false } : member)));
    onAdminAction(`${nameOf(memberId) ?? "Member"} approved and activated.`);
  }
  function approveAll() {
    if (!window.confirm(`Approve all ${pendingCount} people waiting?`)) return;
    onUpdateMembers((prev) => prev.map((member) => (member.pending ? { ...member, pending: false } : member)));
    onAdminAction(`${pendingCount} members approved and activated.`);
  }
  function removeMember(memberId: string) {
    const member = members.find((entry) => entry.id === memberId);
    if (!member) return;
    if (!window.confirm(`Remove ${member.name}? This cannot be undone.`)) return;
    onUpdateMembers((prev) => prev.filter((entry) => entry.id !== memberId));
    onAdminAction(`${member.name} removed.`);
  }
  function setTier(businessId: string, tier: MembershipTier) {
    onUpdateBusinesses((prev) => prev.map((business) => (business.id === businessId ? { ...business, tier } : business)));
    onAdminAction(`Membership tier set to ${tierLabels[tier]}.`);
  }
  function handleReset() {
    if (!window.confirm("Reset all demo data to the original seed? This clears every saved admin and member edit on this device.")) return;
    onResetData();
  }
  function addPendingMember() {
    const name = newMember.name.trim();
    if (!name || !newMember.businessId) {
      onAdminAction("A name and a business are required to add a member.");
      return;
    }
    const member: Member = {
      id: newId("mem"),
      businessId: newMember.businessId,
      name,
      title: newMember.title.trim() || "Team member",
      email: newMember.email.trim(),
      phone: newMember.phone.trim(),
      bio: "",
      isOwner: false,
      role: "member",
      pending: true
    };
    onUpdateMembers((prev) => [member, ...prev]);
    setNewMember({ name: "", title: "", email: "", phone: "", businessId: "" });
    setPanel(null);
    setMemberFilter("pending");
    onAdminAction(`${name} added to the approval queue.`);
  }
  function addBusiness() {
    const name = newBusiness.name.trim();
    if (!name) {
      onAdminAction("A business name is required.");
      return;
    }
    if (businesses.some((business) => business.name.localeCompare(name, undefined, { sensitivity: "base" }) === 0)) {
      onAdminAction(`${name} is already in the directory.`);
      return;
    }
    const business: Business = {
      id: newId("biz"),
      name,
      category: newBusiness.category.trim() || "Uncategorized",
      city: newBusiness.city.trim() || "Berks County, PA",
      description: "",
      servicesOffered: "",
      referralsWanted: "",
      website: "",
      address: "",
      tier: "solo"
    };
    onUpdateBusinesses((prev) => [...prev, business]);
    setNewMember((prev) => ({ ...prev, businessId: business.id }));
    setNewBusiness({ name: "", category: "", city: "Berks County, PA" });
    setPanel("addMember");
    onAdminAction(`${name} added. Add a person to place the business in the approval queue.`);
  }
  function openBusinessEditor(businessId: string) {
    const business = businessById.get(businessId);
    setBusinessDraft(business ? { ...business } : null);
    setPanel("editBusiness");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function saveBusinessProfile() {
    if (!businessDraft) return;
    if (!businessDraft.name.trim()) {
      onAdminAction("A business name is required.");
      return;
    }
    const duplicate = businesses.some((business) => business.id !== businessDraft.id && business.name.localeCompare(businessDraft.name, undefined, { sensitivity: "base" }) === 0);
    if (duplicate) {
      onAdminAction(`${businessDraft.name.trim()} is already in the directory.`);
      return;
    }
    const updated = updateBusinessProfile(businessById.get(businessDraft.id) ?? businessDraft, businessDraft);
    onUpdateBusinesses((prev) => prev.map((business) => (business.id === updated.id ? updated : business)));
    setBusinessDraft(updated);
    onAdminAction(`${updated.name} directory profile updated.`);
  }

  // --- Events -------------------------------------------------------------------
  const [eventView, setEventView] = useState<"upcoming" | "past" | "canceled">("upcoming");
  const [eventDraft, setEventDraft] = useState<CommunityEvent | null>(null);
  const [expandedAttendanceId, setExpandedAttendanceId] = useState<string | null>(null);
  const eventCapacityError = eventDraft ? validateEventCapacity(eventDraft.capacity, goingFor(eventDraft.id)) : null;
  const eventRows = attendance.filter(({ event }) =>
    eventView === "canceled" ? event.status === "canceled"
      : event.status !== "canceled" && (eventView === "upcoming" ? event.startsAt >= now - 6 * 3600_000 : event.startsAt < now - 6 * 3600_000));
  if (eventView === "past") eventRows.reverse();

  function saveEvent() {
    if (!eventDraft) return;
    if (!eventDraft.title.trim()) {
      onAdminAction("An event title is required.");
      return;
    }
    const error = validateEventTiming(eventDraft.startsAt, eventDraft.endsAt) ?? validateEventCapacity(eventDraft.capacity, goingFor(eventDraft.id));
    if (error) {
      onAdminAction(error);
      return;
    }
    onUpdateEvents((prev) => prev.map((event) => (event.id === eventDraft.id ? { ...eventDraft, title: eventDraft.title.trim() } : event)));
    setEventDraft(null);
    onAdminAction(`${eventDraft.title.trim()} updated.`);
  }
  function cancelEvent(event: CommunityEvent) {
    if (!window.confirm(`Cancel ${event.title}? Members will see it as canceled and RSVP controls will be disabled.`)) return;
    onUpdateEvents((prev) => prev.map((entry) => (entry.id === event.id ? { ...entry, status: "canceled" } : entry)));
    onAdminAction(`${event.title} canceled. Existing attendance records were kept.`);
  }
  function duplicateSelectedEvent(event: CommunityEvent) {
    if (!window.confirm(`Duplicate ${event.title} one week later?`)) return;
    const copy = duplicateEvent(event, newId("event"), event.startsAt + 7 * DAY_MS);
    onUpdateEvents((prev) => [...prev, copy]);
    onAdminAction(`${copy.title} created one week later. Use Edit to adjust its details.`);
  }
  function toggleCheckIn(eventId: string, memberId: string) {
    onUpdateRsvps((prev) => prev.map((rsvp) => (rsvp.eventId === eventId && rsvp.memberId === memberId ? { ...rsvp, checkedIn: !rsvp.checkedIn } : rsvp)));
    onAdminAction("Check-in updated.");
  }
  function checkInAll(eventId: string) {
    onUpdateRsvps((prev) => prev.map((rsvp) => (rsvp.eventId === eventId && rsvp.status === "going" ? { ...rsvp, checkedIn: true } : rsvp)));
    onAdminAction("Everyone going is checked in.");
  }

  // --- Referrals -----------------------------------------------------------------
  const [referralView, setReferralView] = useState<"all" | "open" | "stale" | "won" | "not_won">("all");
  const [referralQuery, setReferralQuery] = useState("");
  const [referralCorrection, setReferralCorrection] = useState<{ id: string; status: ReferralStatus; reason: string } | null>(null);
  const referralRows = useMemo(() => {
    const q = referralQuery.trim().toLowerCase();
    return [...referrals]
      .filter((r) =>
        referralView === "all" ? true
          : referralView === "open" ? r.status === "sent"
            : referralView === "stale" ? isStaleReferral(r, now)
              : r.status === referralView)
      .filter((r) => !q || `${nameOf(r.giverId) ?? ""} ${nameOf(r.receiverId) ?? ""} ${bizOfMember(r.giverId) ?? ""} ${bizOfMember(r.receiverId) ?? ""}`.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt - a.createdAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [referrals, referralView, referralQuery, memberById, businessById]);
  const decidedInRange = pipeline.won + pipeline.notWon;

  function applyReferralCorrection() {
    if (!referralCorrection?.reason.trim()) return;
    const referral = referrals.find((entry) => entry.id === referralCorrection.id);
    if (!referral || referral.status === referralCorrection.status) return;
    const label = referralStatusLabels[referralCorrection.status];
    if (!window.confirm(`Change this referral from ${referralStatusLabels[referral.status]} to ${label}? This adds an audit note.`)) return;
    const at = Date.now();
    onUpdateReferrals((prev) => prev.map((entry) => (entry.id === referral.id ? correctReferralStatus(entry, referralCorrection.status, currentMember?.name ?? "SBRA admin", at, referralCorrection.reason) : entry)));
    setReferralCorrection(null);
    onAdminAction(`Referral changed to ${label}; an audit note was recorded.`);
  }
  function exportReferrals() {
    downloadCsv("referrals.csv", [
      ["Created", "From", "To", "Kind", "Status", "Waiting 7+ days", "Last admin correction"],
      ...referrals.map((referral) => [
        new Date(referral.createdAt).toISOString(),
        nameOf(referral.giverId) ?? "Unknown person",
        nameOf(referral.receiverId) ?? "Unknown person",
        referral.kind === "intro" ? "Introduction" : "Lead",
        referralStatusLabels[referral.status],
        isStaleReferral(referral, now) ? "Yes" : "No",
        referral.adminAudit?.at(-1)?.note ?? ""
      ])
    ]);
    onAdminAction("Referrals exported as CSV.");
  }

  // --- Feed moderation -------------------------------------------------------------
  const commentsByPost = useMemo(() => {
    const map = new Map<string, Comment[]>();
    for (const comment of comments) map.set(comment.postId, [...(map.get(comment.postId) ?? []), comment]);
    return map;
  }, [comments]);
  const [moderationFilter, setModerationFilter] = useState<ModerationFilter | "pinned">("all");
  const [moderationQuery, setModerationQuery] = useState("");
  const [moderationReasons, setModerationReasons] = useState<Record<string, string>>({});
  const [deletedModerationHistory, setDeletedModerationHistory] = useState<{ at: number; actor: string; target: string; reason: string }[]>([]);
  const moderatedPosts = useMemo(() => {
    const base = filterModerationPosts(posts, moderationFilter === "pinned" ? "all" : moderationFilter, moderationQuery);
    return moderationFilter === "pinned" ? base.filter((post) => post.pinned) : base;
  }, [posts, moderationFilter, moderationQuery]);
  const hiddenCount = posts.filter((post) => post.hidden).length;

  function togglePostHidden(postId: string) {
    const post = posts.find((entry) => entry.id === postId);
    const reason = (moderationReasons[postId] ?? "").trim();
    if (!post || !reason) {
      onAdminAction("Pick or type a reason before hiding or restoring a post.");
      return;
    }
    const action = post.hidden ? "restored" : "hidden";
    if (!window.confirm(`${action === "hidden" ? "Hide" : "Restore"} ${post.author}'s post for: ${reason}?`)) return;
    onUpdatePosts((prev) => prev.map((entry) => (entry.id === postId ? recordModerationAction(entry, action, reason, currentMember?.name ?? "SBRA admin", Date.now()) : entry)));
    setModerationReasons((prev) => ({ ...prev, [postId]: "" }));
    onAdminAction(`Post ${action}; the reason is saved in its history.`);
  }
  function togglePinned(postId: string) {
    const post = posts.find((entry) => entry.id === postId);
    if (!post) return;
    onUpdatePosts((prev) => prev.map((entry) => (entry.id === postId ? { ...entry, pinned: !entry.pinned } : entry)));
    onAdminAction(post.pinned ? "Post unpinned." : "Post pinned to the top of the feed.");
  }
  function deletePost(postId: string) {
    const post = posts.find((entry) => entry.id === postId);
    const reason = (moderationReasons[postId] ?? "").trim();
    if (!post || !reason) {
      onAdminAction("Pick or type a reason before deleting a post.");
      return;
    }
    if (!window.confirm(`Delete ${post.author}'s post and its comments and reactions for: ${reason}? This cannot be undone.`)) return;
    onUpdatePosts((prev) => prev.filter((entry) => entry.id !== postId));
    onUpdateComments((prev) => prev.filter((comment) => comment.postId !== postId));
    onUpdateReactions((prev) => prev.filter((reaction) => reaction.postId !== postId));
    setDeletedModerationHistory((prev) => [{ at: Date.now(), actor: currentMember?.name ?? "SBRA admin", target: `${post.author}: ${post.body.slice(0, 80)}`, reason }, ...prev]);
    onAdminAction("Post deleted; a record is kept for this session.");
  }
  function deleteComment(commentId: string) {
    const comment = comments.find((entry) => entry.id === commentId);
    if (!comment) return;
    const reason = window.prompt(`Reason for deleting ${comment.authorName}'s comment:`)?.trim();
    if (!reason || !window.confirm(`Delete ${comment.authorName}'s comment for: ${reason}? This cannot be undone.`)) return;
    onUpdateComments((prev) => prev.filter((entry) => entry.id !== commentId));
    onUpdatePosts((prev) => prev.map((post) => (post.id === comment.postId ? { ...post, comments: Math.max(0, post.comments - 1) } : post)));
    setDeletedModerationHistory((prev) => [{ at: Date.now(), actor: currentMember?.name ?? "SBRA admin", target: `${comment.authorName} comment: ${comment.body.slice(0, 80)}`, reason }, ...prev]);
    onAdminAction("Comment deleted; a record is kept for this session.");
  }

  // --- Support ---------------------------------------------------------------------
  const [supportView, setSupportView] = useState<"active" | SupportStatus | "all">("active");
  const [supportQuery, setSupportQuery] = useState("");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const supportRows = requests
    .filter((request) => {
      const status = canonicalSupportStatus(request.status);
      return supportView === "all" ? true : supportView === "active" ? status !== "Resolved" : status === supportView;
    })
    .filter((request) => {
      const q = supportQuery.trim().toLowerCase();
      return !q || `${request.title} ${request.detail} ${request.category} ${nameOf(request.authorId) ?? ""}`.toLowerCase().includes(q);
    })
    .sort((a, b) => supportStatuses.indexOf(canonicalSupportStatus(a.status)) - supportStatuses.indexOf(canonicalSupportStatus(b.status)) || (a.createdAt ?? 0) - (b.createdAt ?? 0));

  function setRequestStatus(id: string, status: string) {
    onUpdateRequests((prev) => prev.map((request) => (request.id === id ? { ...request, status, resolvedAt: /resolved|closed/i.test(status) ? Date.now() : undefined } : request)));
  }
  function sendReply(id: string) {
    const reply = (replyDrafts[id] ?? "").trim();
    if (!reply) return;
    const request = requests.find((entry) => entry.id === id);
    const moveToProgress = request && canonicalSupportStatus(request.status) === "Open";
    onUpdateRequests((prev) => prev.map((entry) => (entry.id === id ? { ...entry, adminReply: reply, ...(moveToProgress ? { status: "In progress" } : {}) } : entry)));
    setReplyDrafts((drafts) => ({ ...drafts, [id]: "" }));
    onAdminAction(moveToProgress ? "Reply sent. The request moved to In progress." : "Reply sent to the member.");
  }

  // --- Announcements -----------------------------------------------------------------
  const [broadcastBody, setBroadcastBody] = useState("");
  const [broadcastPinned, setBroadcastPinned] = useState(false);

  useEffect(() => {
    if (!persistEnabled) return;
    try {
      const stored = window.localStorage.getItem(BROADCAST_DRAFT_KEY);
      if (stored) setBroadcastBody(stored);
    } catch {
      // Storage is best effort in the seed demo.
    }
  }, [persistEnabled]);

  function saveBroadcastDraft() {
    if (!broadcastBody.trim() || !persistEnabled) return;
    try {
      window.localStorage.setItem(BROADCAST_DRAFT_KEY, broadcastBody);
      onAdminAction("Announcement draft saved on this device.");
    } catch {
      onAdminAction("This browser could not save the announcement draft.");
    }
  }
  function clearBroadcastDraft() {
    setBroadcastBody("");
    try { window.localStorage.removeItem(BROADCAST_DRAFT_KEY); } catch { /* best effort */ }
    onAdminAction("Announcement draft cleared.");
  }
  function postBroadcast() {
    const body = broadcastBody.trim();
    if (!body) return;
    if (/\[[A-Z][A-Z' ]+\]/.test(body) && !window.confirm("The announcement still has [BLANKS] in it. Publish anyway?")) return;
    if (!window.confirm(`Publish this announcement to every member${broadcastPinned ? " and pin it to the top of the feed" : ""}?`)) return;
    const post: CommunityPost = {
      id: newId("post"),
      authorId: currentMember?.id,
      author: currentMember?.name ?? "SBRA Team",
      businessName: "Berks County Collab",
      timeAgo: "Just now",
      category: "Announcement",
      tone: "blue",
      body,
      reactions: 0,
      comments: 0,
      createdAt: Date.now(),
      pinned: broadcastPinned
    };
    onUpdatePosts((prev) => [post, ...prev]);
    setBroadcastBody("");
    try { window.localStorage.removeItem(BROADCAST_DRAFT_KEY); } catch { /* best effort */ }
    onAdminAction(broadcastPinned ? "Announcement posted and pinned to the feed." : "Announcement posted to the feed.");
  }

  function exportSummary() {
    downloadCsv("sbra-admin-summary.csv", [
      ["Metric", "Value", "Range"],
      ["Member businesses", businesses.length, "all time"],
      ["People", members.length, "all time"],
      ["Referrals sent", pipeline.sent, rangeLabel],
      ["Referrals won", pipeline.won, rangeLabel],
      ["Referral points", referralPoints, rangeLabel],
      ["Open support requests", openRequests.length, "now"],
      ["Event RSVPs (going)", totalGoing, "all events"],
      ["Active members", activeMembers, "all time"]
    ]);
    onAdminAction("Admin summary exported as CSV.");
  }

  // ---------------------------------------------------------------------------------
  const counts: Partial<Record<AdminTab, number>> = { today: attention.length, members: pendingCount, referrals: staleReferrals.length, support: newRequests.length };

  function openAttention(item: AttentionItem) {
    if (item.kind === "approval") { setMemberFilter("pending"); go("members"); }
    else if (item.kind === "support") { setSupportView("Open"); go("support"); }
    else if (item.kind === "referral") { setReferralView("stale"); go("referrals"); }
    else { setEventView("upcoming"); setExpandedAttendanceId(item.id); go("events"); }
  }

  const rangePills = <Pills label="Time range" value={range} onChange={setRange} options={RANGES.map((r) => ({ key: r.key, label: r.label }))} />;
  const readOnlyNote = !persistEnabled && <p className={s.note}>A live backend is connected. Edits that need an audit trail are turned off here until the server supports them.</p>;

  return (
    <section className={s.adm}>
      <nav className={s.tabs} role="tablist" aria-label="Admin sections">
        {ADMIN_TABS.map((entry) => (
          <button key={entry.key} type="button" role="tab" aria-selected={tab === entry.key} onClick={() => go(entry.key)}>
            {entry.label}
            {!!counts[entry.key] && <span data-tone={entry.key === "today" ? undefined : "red"}>{counts[entry.key]}</span>}
          </button>
        ))}
      </nav>

      {showNote && (
        <p className={s.toast} role="status" aria-live="polite">
          {Icon.check}<span>{adminNote}</span>
        </p>
      )}

      {/* ------------------------------------------------------------------ TODAY */}
      {tab === "today" && (
        <>
          <div className={s.stats}>
            <button type="button" className={s.stat} data-tone={pendingCount ? "red" : undefined} onClick={() => { setMemberFilter("pending"); go("members"); }}>
              <small>Waiting for approval</small><b>{pendingCount}</b><span>{pendingCount ? "Review new members" : "No one waiting"}</span>
            </button>
            <button type="button" className={s.stat} data-tone={newRequests.length ? "red" : undefined} onClick={() => { setSupportView("Open"); go("support"); }}>
              <small>New support requests</small><b>{newRequests.length}</b><span>{openRequests.length - newRequests.length} in progress</span>
            </button>
            <button type="button" className={s.stat} data-tone={staleReferrals.length ? "amber" : undefined} onClick={() => { setReferralView("stale"); go("referrals"); }}>
              <small>Referrals stuck 7+ days</small><b>{staleReferrals.length}</b><span>{openReferrals.length} open in total</span>
            </button>
            <button type="button" className={s.stat} onClick={() => { setEventView("upcoming"); go("events"); }}>
              <small>Events this week</small><b>{eventsThisWeek}</b><span>{scheduledEventCount} scheduled</span>
            </button>
          </div>

          <div className={s.split}>
            <Card title="Needs your attention" sub={attention.length ? `${attention.length} item${attention.length === 1 ? "" : "s"}` : undefined}
              action={pendingCount > 1 ? <button type="button" className={s.ghost} onClick={approveAll}>Approve all {pendingCount}</button> : undefined}>
              {attention.length === 0 ? (
                <div className={s.empty}><strong>All caught up</strong><p>No approvals, new requests, stuck referrals or events this week.</p></div>
              ) : (
                <ul className={s.rows}>
                  {attention.map((item) => (
                    <li key={`${item.kind}-${item.id}`} className={s.row}>
                      <span className={s.kindIcon} data-kind={item.kind}>
                        {item.kind === "approval" ? Icon.user : item.kind === "support" ? Icon.help : item.kind === "referral" ? Icon.swap : Icon.calendar}
                      </span>
                      <span className={s.rowMain}>
                        <b>{item.title}</b>
                        <small>{item.detail}</small>
                      </span>
                      <span className={s.rowEnd}>
                        {item.kind === "approval" && <button type="button" className={s.primary} aria-label={`Approve ${nameOf(item.id) ?? "member"}`} onClick={() => approveMember(item.id)}>Approve</button>}
                        <button type="button" className={s.ghost} onClick={() => openAttention(item)}>
                          {item.kind === "approval" ? "Review" : item.kind === "support" ? "Reply" : item.kind === "referral" ? "View" : "Attendance"}
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <div className={s.stack}>
              <Card title="Quick actions">
                <div className={s.quick}>
                  <button type="button" onClick={() => go("broadcast")}>{Icon.megaphone}<span><b>Post an announcement</b><small>To every member's feed</small></span></button>
                  <button type="button" onClick={() => { setPanel("addMember"); setMemberFilter("all"); go("members"); }}>{Icon.users}<span><b>Add a member</b><small>Goes to the approval queue</small></span></button>
                  <button type="button" onClick={() => { setEventView("upcoming"); go("events"); }}>{Icon.calendar}<span><b>Check people in</b><small>At today's event</small></span></button>
                  <button type="button" onClick={exportSummary}>{Icon.download}<span><b>Export a summary</b><small>Key numbers as a CSV</small></span></button>
                </div>
              </Card>
              <Card title="Referrals per week" sub={`${referrals.filter((r) => r.createdAt > now - 7 * DAY_MS).length} this week`} action={<button type="button" className={s.link} onClick={() => go("reports")}>All reports</button>}>
                <Columns points={weeklyReferrals} />
              </Card>
            </div>
          </div>
        </>
      )}

      {/* ------------------------------------------------------------------ MEMBERS */}
      {tab === "members" && (
        <>
          <Head title="Members" sub={`${members.length} people · ${businesses.length} businesses${pendingCount ? ` · ${pendingCount} waiting for approval` : ""}`}>
            <button type="button" className={s.primary} onClick={() => setPanel(panel === "addMember" ? null : "addMember")}>{Icon.plus}Add member</button>
            <button type="button" className={s.ghost} onClick={() => setPanel(panel === "addBusiness" ? null : "addBusiness")}>Add business</button>
            <button type="button" className={s.ghost} onClick={() => { setPanel(panel === "editBusiness" ? null : "editBusiness"); }}>Edit a business</button>
            <label className={s.ghost}>
              Import roster
              <input type="file" accept=".csv,.xlsx,.xls" className={s.fileInput} onChange={(event) => onImport(event.target.files?.[0])} />
            </label>
          </Head>
          {importNote && <p className={s.note}>{importNote}</p>}

          {panel === "addMember" && (
            <Card title="Add a member" sub="They join the approval queue until you approve them." action={<button type="button" className={s.iconBtn} aria-label="Close" onClick={() => setPanel(null)}>{Icon.x}</button>}>
              <form className={s.form} onSubmit={(e) => { e.preventDefault(); addPendingMember(); }}>
                <label className={s.field}>Name*<input value={newMember.name} onChange={(e) => setNewMember((p) => ({ ...p, name: e.target.value }))} /></label>
                <label className={s.field}>Business*
                  <select value={newMember.businessId} onChange={(e) => setNewMember((p) => ({ ...p, businessId: e.target.value }))}>
                    <option value="">Choose a business…</option>
                    {sortedBusinesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </label>
                <label className={s.field}>Title<input value={newMember.title} onChange={(e) => setNewMember((p) => ({ ...p, title: e.target.value }))} placeholder="Owner, Sales lead…" /></label>
                <label className={s.field}>Email<input type="email" value={newMember.email} onChange={(e) => setNewMember((p) => ({ ...p, email: e.target.value }))} /></label>
                <label className={s.field}>Phone<input value={newMember.phone} onChange={(e) => setNewMember((p) => ({ ...p, phone: e.target.value }))} /></label>
                <div className={s.formActions}>
                  <button type="button" className={s.link} onClick={() => setPanel("addBusiness")}>Business not listed? Add it first</button>
                  <button type="submit" className={s.primary} disabled={!newMember.name.trim() || !newMember.businessId}>Add to queue</button>
                </div>
              </form>
            </Card>
          )}

          {panel === "addBusiness" && (
            <Card title="Add a business" sub="Then add the people who work there." action={<button type="button" className={s.iconBtn} aria-label="Close" onClick={() => setPanel(null)}>{Icon.x}</button>}>
              <form className={s.form} onSubmit={(e) => { e.preventDefault(); addBusiness(); }}>
                <label className={s.field}>Business name*<input value={newBusiness.name} onChange={(e) => setNewBusiness((p) => ({ ...p, name: e.target.value }))} /></label>
                <label className={s.field}>Category<input value={newBusiness.category} onChange={(e) => setNewBusiness((p) => ({ ...p, category: e.target.value }))} placeholder="e.g. Accounting" /></label>
                <label className={s.field}>City or service area<input value={newBusiness.city} onChange={(e) => setNewBusiness((p) => ({ ...p, city: e.target.value }))} /></label>
                <div className={s.formActions}>
                  <span />
                  <button type="submit" className={s.primary} disabled={!newBusiness.name.trim()}>Add business</button>
                </div>
              </form>
            </Card>
          )}

          {panel === "editBusiness" && (
            <Card title="Edit a business profile" sub="Changes the public directory listing." action={<button type="button" className={s.iconBtn} aria-label="Close" onClick={() => { setPanel(null); setBusinessDraft(null); }}>{Icon.x}</button>}>
              <label className={s.field}>Business
                <select value={businessDraft?.id ?? ""} onChange={(e) => setBusinessDraft(businessById.get(e.target.value) ? { ...businessById.get(e.target.value)! } : null)}>
                  <option value="">Choose a business…</option>
                  {sortedBusinesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </label>
              {businessDraft && (
                <form className={s.form} onSubmit={(e) => { e.preventDefault(); saveBusinessProfile(); }}>
                  {([
                    ["name", "Business name"], ["category", "Category"], ["website", "Website"], ["city", "City or service area"],
                    ["address", "Address"], ["servicesOffered", "Services offered"], ["referralsWanted", "Ideal referrals"], ["description", "Description"]
                  ] as const).map(([field, label]) => (
                    <label key={field} className={`${s.field} ${field === "description" || field === "referralsWanted" ? s.wide : ""}`}>
                      {label}
                      {field === "description"
                        ? <textarea rows={3} value={businessDraft[field]} onChange={(e) => setBusinessDraft((d) => (d ? { ...d, [field]: e.target.value } : d))} />
                        : <input value={businessDraft[field]} onChange={(e) => setBusinessDraft((d) => (d ? { ...d, [field]: e.target.value } : d))} />}
                    </label>
                  ))}
                  <div className={s.formActions}>
                    <span className={s.hint}>{!persistEnabled ? "Saving needs a server-side audit trail and is off for now." : ""}</span>
                    <button type="submit" className={s.primary} disabled={!persistEnabled || !businessDraft.name.trim()}>Save profile</button>
                  </div>
                </form>
              )}
            </Card>
          )}

          <Card>
            <div className={s.toolbar}>
              <Pills label="Show" value={memberFilter} onChange={(v) => { setMemberFilter(v); setMemberLimit(40); }} options={[
                { key: "all", label: "Everyone", count: members.length },
                { key: "pending", label: "Waiting", count: pendingCount, tone: pendingCount ? "red" : undefined },
                { key: "staff", label: "Staff & admins", count: staffCount },
                { key: "owners", label: "Owners", count: ownerCount }
              ]} />
              <Search value={memberQuery} onChange={(v) => { setMemberQuery(v); setMemberLimit(40); }} placeholder="Search name, email, business or category" label="Search members" />
              {memberFilter === "pending" && pendingCount > 1 && <button type="button" className={s.primary} onClick={approveAll}>Approve all {pendingCount}</button>}
            </div>
            {memberRows.length === 0 ? (
              <div className={s.empty}><strong>{memberFilter === "pending" ? "No one is waiting" : "No one matches"}</strong><p>{memberFilter === "pending" ? "You're all caught up." : "Try another name or clear the search."}</p></div>
            ) : (
              <ul className={s.rows}>
                {memberRows.slice(0, memberLimit).map(({ member, business }) => (
                  <li key={member.id} className={`${s.row} ${s.memberRow}`} data-pending={member.pending || undefined}>
                    <span className={s.avatar}>{initials(member.name)}</span>
                    <span className={s.rowMain}>
                      <b>{member.name} {member.pending ? <em className={s.badge} data-tone="amber">Waiting</em> : null}</b>
                      <small>{[member.title, member.email].filter(Boolean).join(" · ")}</small>
                    </span>
                    <span className={s.memberBiz}>
                      {business ? <button type="button" className={s.link} onClick={() => openBusinessEditor(business.id)} title="Edit business profile">{business.name}</button> : <em>No business</em>}
                      {business && <small>{business.category}</small>}
                    </span>
                    <span className={s.memberControls}>
                      {business && (
                        <select className={s.select} aria-label={`Membership tier for ${business.name}`} value={business.tier} onChange={(e) => setTier(business.id, e.target.value as MembershipTier)}>
                          {(Object.keys(tierLabels) as MembershipTier[]).map((tier) => <option key={tier} value={tier}>{tierLabels[tier]}</option>)}
                        </select>
                      )}
                      <select className={s.select} aria-label={`Community role for ${member.name}`} value={member.role ?? "member"} onChange={(e) => setMemberRole(member.id, e.target.value as UserRole)}>
                        <option value="member">Member</option>
                        <option value="staff">Staff</option>
                        <option value="admin">Admin</option>
                      </select>
                      <button type="button" className={s.toggle} aria-pressed={member.isOwner} aria-label={`Mark ${member.name} as owner`} onClick={() => toggleOwner(member.id)}>Owner</button>
                    </span>
                    <span className={s.rowEnd}>
                      {member.pending && <button type="button" className={s.primary} aria-label={`Approve ${member.name}`} onClick={() => approveMember(member.id)}>Approve</button>}
                      <button type="button" className={s.iconBtn} aria-label={`Remove ${member.name}`} title="Remove" onClick={() => removeMember(member.id)}>{Icon.trash}</button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {memberRows.length > memberLimit && (
              <button type="button" className={s.more} onClick={() => setMemberLimit((n) => n + 60)}>Show more · {memberRows.length - memberLimit} left</button>
            )}
          </Card>
          <div className={s.footer}>
            <span>{persistEnabled ? "Changes are saved on this device." : "Changes are saved to the live backend."}</span>
            {persistEnabled && <button type="button" className={s.link} onClick={handleReset}>Reset demo data</button>}
          </div>
        </>
      )}

      {/* ------------------------------------------------------------------ REFERRALS */}
      {tab === "referrals" && (
        <>
          <Head title="Referrals" sub="Status only. Prospect contact details stay with the two members involved.">
            {rangePills}
            <button type="button" className={s.ghost} onClick={exportReferrals}>{Icon.download}Export</button>
          </Head>
          <div className={s.stats}>
            <Stat label={`Sent · ${rangeLabel}`} value={pipeline.sent} sub={`${referralPoints.toLocaleString()} points earned`} />
            <Stat label={`Won · ${rangeLabel}`} value={pipeline.won} sub={decidedInRange ? `${pct(pipeline.won, decidedInRange)}% of decided` : "None decided yet"} tone={pipeline.won ? "green" : undefined} />
            <Stat label="Open now" value={openReferrals.length} sub="Waiting for Won or Not Won" />
            <Stat label="Stuck 7+ days" value={staleReferrals.length} sub="Worth a nudge" tone={staleReferrals.length ? "amber" : undefined} />
          </div>
          <Card>
            <div className={s.toolbar}>
              <Pills label="Status" value={referralView} onChange={setReferralView} options={[
                { key: "all", label: "All", count: referrals.length },
                { key: "open", label: "Open", count: openReferrals.length },
                { key: "stale", label: "Stuck 7+ days", count: staleReferrals.length, tone: staleReferrals.length ? "red" : undefined },
                { key: "won", label: "Won", count: referrals.filter((r) => r.status === "won").length },
                { key: "not_won", label: "Not won", count: referrals.filter((r) => r.status === "not_won").length }
              ]} />
              <Search value={referralQuery} onChange={setReferralQuery} placeholder="Search people or businesses" label="Search referrals" />
            </div>
            {referralRows.length === 0 ? (
              <div className={s.empty}><strong>No referrals here</strong><p>Try another filter.</p></div>
            ) : (
              <ul className={s.rows}>
                {referralRows.map((referral) => {
                  const stale = isStaleReferral(referral, now);
                  const audit = referral.adminAudit?.at(-1);
                  const editing = referralCorrection?.id === referral.id;
                  return (
                    <li key={referral.id} className={s.rowWrap}>
                      <div className={s.row}>
                        <span className={s.dateBox}><b>{new Date(referral.createdAt).getDate()}</b><small>{new Date(referral.createdAt).toLocaleDateString(undefined, { month: "short" })}</small></span>
                        <span className={s.rowMain}>
                          <b className={s.flow}><span>{nameOf(referral.giverId) ?? "Unknown person"}</span>{Icon.arrow}<span>{nameOf(referral.receiverId) ?? "Unknown person"}</span></b>
                          <small>{[bizOfMember(referral.giverId), bizOfMember(referral.receiverId)].filter(Boolean).join(" → ")} · {referral.kind === "intro" ? "Introduction" : "Lead"}</small>
                          {audit && <small className={s.audit}>Changed {shortDate(audit.at)} by {audit.actor}: {audit.note}</small>}
                        </span>
                        <span className={s.rowEnd}>
                          {stale && <em className={s.badge} data-tone="amber">{Math.floor((now - referral.createdAt) / DAY_MS)} days</em>}
                          <em className={s.badge} data-tone={referral.status === "won" ? "green" : referral.status === "sent" ? "blue" : undefined}>{referral.status === "sent" ? "Open" : referralStatusLabels[referral.status]}</em>
                          <button type="button" className={s.ghost} disabled={!persistEnabled} onClick={() => setReferralCorrection(editing ? null : { id: referral.id, status: referral.status, reason: "" })}>{editing ? "Close" : "Change"}</button>
                        </span>
                      </div>
                      {editing && referralCorrection && (
                        <form className={s.inlineForm} onSubmit={(e) => { e.preventDefault(); applyReferralCorrection(); }}>
                          <select aria-label="New status" value={referralCorrection.status} onChange={(e) => setReferralCorrection((d) => (d ? { ...d, status: e.target.value as ReferralStatus } : d))}>
                            {(Object.keys(referralStatusLabels) as ReferralStatus[]).map((status) => <option key={status} value={status}>{referralStatusLabels[status]}</option>)}
                          </select>
                          <input aria-label="Correction reason" placeholder="Why? (required, saved in the audit note)" value={referralCorrection.reason} onChange={(e) => setReferralCorrection((d) => (d ? { ...d, reason: e.target.value } : d))} />
                          <button type="submit" className={s.primary} disabled={!referralCorrection.reason.trim() || referralCorrection.status === referral.status}>Save change</button>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          {readOnlyNote}
        </>
      )}

      {/* ------------------------------------------------------------------ EVENTS */}
      {tab === "events" && (
        <>
          <Head title="Events" sub={`${scheduledEventCount} scheduled · ${events.length - scheduledEventCount} canceled · ${totalGoing} going in total`}>
            <button type="button" className={s.ghost} onClick={() => {
              downloadCsv("events.csv", [
                ["Event", "Type", "Status", "Starts", "Ends", "Host", "Going", "Maybe", "Checked in", "Capacity"],
                ...attendance.map(({ event, going, maybe, checkedIn }) => [
                  event.title, eventTypeLabels[event.type], event.status === "canceled" ? "Canceled" : "Scheduled",
                  new Date(event.startsAt).toISOString(), event.endsAt ? new Date(event.endsAt).toISOString() : "",
                  event.hostMemberId ? nameOf(event.hostMemberId) ?? "Unknown person" : "Unassigned", going, maybe, checkedIn, event.capacity ?? "Unlimited"
                ])
              ]);
              onAdminAction("Events exported as CSV.");
            }}>{Icon.download}Export</button>
          </Head>

          {eventDraft && (
            <Card title={`Edit · ${eventDraft.title || "event"}`} sub="Leave capacity blank for no limit. It can't go below the number already going." action={<button type="button" className={s.iconBtn} aria-label="Close" onClick={() => setEventDraft(null)}>{Icon.x}</button>}>
              {eventCapacityError && <p className={s.warn} role="alert">{eventCapacityError}</p>}
              <form className={s.form} onSubmit={(e) => { e.preventDefault(); saveEvent(); }}>
                <label className={`${s.field} ${s.wide}`}>Title*<input value={eventDraft.title} onChange={(e) => setEventDraft((d) => (d ? { ...d, title: e.target.value } : d))} /></label>
                <label className={s.field}>Starts*<input type="datetime-local" value={toDateTimeLocal(eventDraft.startsAt)} onChange={(e) => setEventDraft((d) => (d ? { ...d, startsAt: new Date(e.target.value).getTime() } : d))} /></label>
                <label className={s.field}>Ends<input type="datetime-local" value={toDateTimeLocal(eventDraft.endsAt)} onChange={(e) => setEventDraft((d) => (d ? { ...d, endsAt: e.target.value ? new Date(e.target.value).getTime() : undefined } : d))} /></label>
                <label className={s.field}>Venue<input value={eventDraft.venueName} onChange={(e) => setEventDraft((d) => (d ? { ...d, venueName: e.target.value } : d))} /></label>
                <label className={s.field}>Address<input value={eventDraft.venueAddress} onChange={(e) => setEventDraft((d) => (d ? { ...d, venueAddress: e.target.value } : d))} /></label>
                <label className={s.field}>Capacity<input type="number" min="1" value={eventDraft.capacity ?? ""} onChange={(e) => setEventDraft((d) => (d ? { ...d, capacity: e.target.value ? Number(e.target.value) : undefined } : d))} /></label>
                <div className={s.formActions}>
                  <button type="button" className={s.ghost} onClick={() => setEventDraft(null)}>Discard</button>
                  <button type="submit" className={s.primary} disabled={!persistEnabled || !eventDraft.title.trim()}>Save event</button>
                </div>
              </form>
            </Card>
          )}

          <Card>
            <div className={s.toolbar}>
              <Pills label="Which events" value={eventView} onChange={setEventView} options={[
                { key: "upcoming", label: "Coming up", count: attendance.filter(({ event }) => event.status !== "canceled" && event.startsAt >= now - 6 * 3600_000).length },
                { key: "past", label: "Past", count: attendance.filter(({ event }) => event.status !== "canceled" && event.startsAt < now - 6 * 3600_000).length },
                { key: "canceled", label: "Canceled", count: events.length - scheduledEventCount }
              ]} />
            </div>
            {eventRows.length === 0 ? (
              <div className={s.empty}><strong>No events here</strong></div>
            ) : (
              <ul className={s.rows}>
                {eventRows.map(({ event, going, maybe, checkedIn, fill }) => {
                  const canceled = event.status === "canceled";
                  const open = expandedAttendanceId === event.id;
                  const eventRsvps = rsvps.filter((rsvp) => rsvp.eventId === event.id);
                  const soon = !canceled && event.startsAt >= now && event.startsAt - now < DAY_MS;
                  return (
                    <li key={event.id} className={s.rowWrap}>
                      <div className={`${s.row} ${s.eventRow}`} data-canceled={canceled || undefined}>
                        <span className={s.dateBox} data-soon={soon || undefined}><b>{new Date(event.startsAt).getDate()}</b><small>{new Date(event.startsAt).toLocaleDateString(undefined, { month: "short" })}</small></span>
                        <span className={s.rowMain}>
                          <b>{event.title} {canceled && <em className={s.badge} data-tone="red">Canceled</em>}</b>
                          <small>{dateTime(event.startsAt)} · {event.venueName}</small>
                          <small>{eventTypeLabels[event.type]} · Host: {event.hostMemberId ? nameOf(event.hostMemberId) ?? "Unknown person" : "unassigned"}</small>
                        </span>
                        <span className={s.fillBox}>
                          <span className={s.fillNums}><b>{going}</b> going{maybe ? ` · ${maybe} maybe` : ""}{checkedIn ? ` · ${checkedIn} in` : ""}</span>
                          <i className={s.fill} data-full={fill !== null && fill >= 90 || undefined}><em style={{ width: `${fill ?? Math.min(100, going * 5)}%` }} /></i>
                          <small>{event.capacity ? `${fill}% of ${event.capacity}` : "No limit"}</small>
                        </span>
                        <span className={s.rowEnd}>
                          <button type="button" className={s.ghost} aria-expanded={open} onClick={() => setExpandedAttendanceId(open ? null : event.id)}>Attendance</button>
                          <button type="button" className={s.iconBtn} aria-label={`Edit ${event.title}`} title="Edit" disabled={!persistEnabled} onClick={() => setEventDraft({ ...event })}>{Icon.edit}</button>
                          <button type="button" className={s.iconBtn} aria-label={`Duplicate ${event.title}`} title="Duplicate a week later" disabled={!persistEnabled} onClick={() => duplicateSelectedEvent(event)}>{Icon.copy}</button>
                          {!canceled && <button type="button" className={s.iconBtn} data-danger aria-label={`Cancel ${event.title}`} title="Cancel event" disabled={!persistEnabled} onClick={() => cancelEvent(event)}>{Icon.x}</button>}
                        </span>
                      </div>
                      {open && (
                        <div className={s.attendees}>
                          <div className={s.attendeesHead}>
                            <span>{eventRsvps.length} response{eventRsvps.length === 1 ? "" : "s"} · {checkedIn} of {going} checked in</span>
                            {!canceled && going > checkedIn && <button type="button" className={s.ghost} disabled={!persistEnabled} onClick={() => checkInAll(event.id)}>Check in everyone going</button>}
                          </div>
                          {eventRsvps.length === 0 ? <p className={s.hint}>No responses yet.</p> : (
                            <ul>
                              {eventRsvps.map((rsvp) => (
                                <li key={rsvp.memberId}>
                                  <span className={s.avatar} data-small>{initials(nameOf(rsvp.memberId) ?? "?")}</span>
                                  <span className={s.rowMain}><b>{nameOf(rsvp.memberId) ?? "Unknown person"}</b><small>{bizOfMember(rsvp.memberId) ?? ""}</small></span>
                                  <em className={s.badge} data-tone={rsvp.status === "going" ? "blue" : undefined}>{rsvp.status === "going" ? "Going" : rsvp.status === "maybe" ? "Maybe" : "Not going"}</em>
                                  <button type="button" className={s.toggle} aria-pressed={rsvp.checkedIn} disabled={!persistEnabled || canceled || rsvp.status !== "going"} onClick={() => toggleCheckIn(event.id, rsvp.memberId)} aria-label={`Check in ${nameOf(rsvp.memberId) ?? "attendee"}`}>
                                    {rsvp.checkedIn ? "Checked in" : "Check in"}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          {readOnlyNote}
        </>
      )}

      {/* ------------------------------------------------------------------ FEED */}
      {tab === "moderation" && (
        <>
          <Head title="Feed" sub={`${posts.length} posts · ${hiddenCount} hidden · ${comments.length} comments. A reason is required to hide, restore or delete.`} />
          <Card>
            <div className={s.toolbar}>
              <Pills label="Show posts" value={moderationFilter} onChange={setModerationFilter} options={[
                { key: "all", label: "All", count: posts.length },
                { key: "visible", label: "Visible", count: posts.length - hiddenCount },
                { key: "hidden", label: "Hidden", count: hiddenCount },
                { key: "pinned", label: "Pinned", count: posts.filter((p) => p.pinned).length }
              ]} />
              <Search value={moderationQuery} onChange={setModerationQuery} placeholder="Search author, business or text" label="Search posts for moderation" />
            </div>
          </Card>
          {moderatedPosts.length === 0 ? (
            <div className={s.empty}><strong>No posts here</strong></div>
          ) : (
            <div className={s.posts}>
              {moderatedPosts.map((post) => {
                const postComments = commentsByPost.get(post.id) ?? [];
                const reason = moderationReasons[post.id] ?? "";
                return (
                  <article key={post.id} className={s.post} data-hidden={post.hidden || undefined}>
                    <header>
                      <span className={s.avatar} data-small>{initials(post.author)}</span>
                      <span className={s.rowMain}><b>{post.author}</b><small>{post.businessName} · {post.category} · {post.createdAt ? timeAgo(post.createdAt, now) : post.timeAgo}</small></span>
                      {post.pinned && <em className={s.badge} data-tone="blue">Pinned</em>}
                      {post.hidden && <em className={s.badge} data-tone="red">Hidden</em>}
                    </header>
                    <p className={s.postBody}>{post.body}</p>
                    <small className={s.hint}>{post.reactions} reactions · {postComments.length} comments{post.hidden && post.moderationReason ? ` · Hidden for: ${post.moderationReason}` : ""}</small>
                    <div className={s.reasons} role="group" aria-label="Common reasons">
                      {MODERATION_REASONS.map((r) => <button key={r} type="button" aria-pressed={reason === r} onClick={() => setModerationReasons((prev) => ({ ...prev, [post.id]: reason === r ? "" : r }))}>{r}</button>)}
                    </div>
                    <div className={s.inlineForm}>
                      <input aria-label={`Moderation reason for post by ${post.author}`} placeholder="Reason (required to hide, restore or delete)" value={reason} onChange={(e) => setModerationReasons((prev) => ({ ...prev, [post.id]: e.target.value }))} />
                      <button type="button" className={s.ghost} aria-label={`${post.pinned ? "Unpin" : "Pin"} post by ${post.author}`} onClick={() => togglePinned(post.id)}>{post.pinned ? "Unpin" : "Pin"}</button>
                      <button type="button" className={s.ghost} aria-label={`${post.hidden ? "Unhide" : "Hide"} post by ${post.author}`} onClick={() => togglePostHidden(post.id)}>{post.hidden ? "Restore" : "Hide"}</button>
                      <button type="button" className={s.danger} aria-label={`Delete post by ${post.author}`} onClick={() => deletePost(post.id)}>Delete</button>
                    </div>
                    {(postComments.length > 0 || (post.moderationHistory?.length ?? 0) > 0) && (
                      <details className={s.details}>
                        <summary>{[postComments.length ? `${postComments.length} comment${postComments.length === 1 ? "" : "s"}` : "", post.moderationHistory?.length ? `${post.moderationHistory.length} moderation note${post.moderationHistory.length === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ")}</summary>
                        <ul>
                          {postComments.map((comment) => (
                            <li key={comment.id}>
                              <span className={s.rowMain}><b>{comment.authorName}</b><small className={s.wrap}>{comment.body}</small></span>
                              <button type="button" className={s.iconBtn} aria-label={`Delete comment by ${comment.authorName}`} onClick={() => deleteComment(comment.id)}>{Icon.trash}</button>
                            </li>
                          ))}
                          {[...(post.moderationHistory ?? [])].reverse().map((entry, index) => (
                            <li key={`${entry.at}-${index}`} className={s.audit}>{shortDate(entry.at)} · {entry.actor} {entry.action === "hidden" ? "hid" : "restored"} it: {entry.reason}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </article>
                );
              })}
            </div>
          )}
          {deletedModerationHistory.length > 0 && (
            <Card title="Deleted this session" sub="Kept until the page reloads; a lasting log needs the backend.">
              <ul className={s.log}>
                {deletedModerationHistory.map((entry, index) => <li key={`${entry.at}-${index}`}>{dateTime(entry.at)} · {entry.actor} · {entry.target} · {entry.reason}</li>)}
              </ul>
            </Card>
          )}
        </>
      )}

      {/* ------------------------------------------------------------------ SUPPORT */}
      {tab === "support" && (
        <>
          <Head title="Support" sub={`${newRequests.length} new · ${openRequests.length - newRequests.length} in progress · ${requests.length - openRequests.length} resolved`} />
          <Card>
            <div className={s.toolbar}>
              <Pills label="Show requests" value={supportView} onChange={setSupportView} options={[
                { key: "active", label: "To do", count: openRequests.length },
                { key: "Open", label: "New", count: newRequests.length, tone: newRequests.length ? "red" : undefined },
                { key: "In progress", label: "In progress", count: openRequests.length - newRequests.length },
                { key: "Resolved", label: "Resolved", count: requests.length - openRequests.length },
                { key: "all", label: "All", count: requests.length }
              ]} />
              <Search value={supportQuery} onChange={setSupportQuery} placeholder="Search requests" label="Search support requests" />
            </div>
          </Card>
          {supportRows.length === 0 ? (
            <div className={s.empty}><strong>{supportView === "active" ? "Nothing to do" : "No requests here"}</strong><p>{supportView === "active" ? "Every request is resolved." : "Try another filter."}</p></div>
          ) : (
            <div className={s.posts}>
              {supportRows.map((request) => {
                const status = canonicalSupportStatus(request.status);
                const draft = replyDrafts[request.id] ?? "";
                return (
                  <article key={request.id} className={s.post} data-resolved={status === "Resolved" || undefined}>
                    <header>
                      <span className={s.kindIcon} data-kind="support">{Icon.help}</span>
                      <span className={s.rowMain}>
                        <b>{request.title}</b>
                        <small>{[request.category, nameOf(request.authorId) && `from ${nameOf(request.authorId)}`, timeAgo(request.createdAt, now)].filter(Boolean).join(" · ")}</small>
                      </span>
                      <em className={s.badge} data-tone={SUPPORT_TONE[status]}>{status === "Open" ? "New" : status}</em>
                    </header>
                    <p className={s.postBody}>{request.detail}</p>
                    {request.adminReply && <p className={s.reply}><b>Your reply</b>{request.adminReply}</p>}
                    <div className={s.segment} role="group" aria-label={`Status for ${request.title}`}>
                      {supportStatuses.map((option) => (
                        <button key={option} type="button" aria-pressed={status === option} onClick={() => { setRequestStatus(request.id, option); onAdminAction(`“${request.title}” marked ${option}.`); }}>{option === "Open" ? "New" : option}</button>
                      ))}
                    </div>
                    {status !== "Resolved" && (
                      <>
                        <div className={s.reasons} role="group" aria-label="Quick replies">
                          {QUICK_REPLIES.map((r) => <button key={r} type="button" aria-pressed={draft === r} onClick={() => setReplyDrafts((d) => ({ ...d, [request.id]: r }))}>{r.split(/[.!?]/)[0]}</button>)}
                        </div>
                        <form className={s.inlineForm} onSubmit={(e) => { e.preventDefault(); sendReply(request.id); }}>
                          <input placeholder="Reply to the member…" aria-label={`Reply to ${request.title}`} value={draft} onChange={(e) => setReplyDrafts((d) => ({ ...d, [request.id]: e.target.value }))} />
                          <button type="submit" className={s.primary} aria-label={`Send reply for ${request.title}`} disabled={!draft.trim()}>Send</button>
                        </form>
                      </>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ------------------------------------------------------------------ ANNOUNCE */}
      {tab === "broadcast" && (
        <>
          <Head title="Announce" sub={`Posts to every member's feed as ${currentMember?.name ?? "SBRA Team"}.`} />
          <div className={s.split}>
            <Card title="Write it">
              <div className={s.reasons} role="group" aria-label="Start from a template">
                {ANNOUNCEMENT_TEMPLATES.map((t) => (
                  <button key={t.label} type="button" onClick={() => { if (!broadcastBody.trim() || window.confirm("Replace what you've written with this template?")) setBroadcastBody(t.body); }}>{t.label}</button>
                ))}
              </div>
              <textarea className={s.textarea} rows={8} maxLength={2000} aria-label="Announcement" placeholder="A program update, a deadline, an event reminder…" value={broadcastBody} onChange={(e) => setBroadcastBody(e.target.value)} />
              <div className={s.composeBar}>
                <span className={s.hint}>{broadcastBody.length}/2000{/\[[A-Z][A-Z' ]+\]/.test(broadcastBody) ? " · fill in the [BLANKS]" : ""}</span>
                <button type="button" className={s.toggle} aria-pressed={broadcastPinned} onClick={() => setBroadcastPinned((v) => !v)}>Pin to top of feed</button>
              </div>
              <div className={s.formActions}>
                <span className={s.actionsLeft}>
                  <button type="button" className={s.ghost} onClick={saveBroadcastDraft} disabled={!persistEnabled || !broadcastBody.trim()}>Save draft</button>
                  <button type="button" className={s.ghost} onClick={clearBroadcastDraft} disabled={!broadcastBody}>Clear</button>
                </span>
                <button type="button" className={s.primary} onClick={postBroadcast} disabled={!broadcastBody.trim()}>{Icon.megaphone}Publish now</button>
              </div>
              <p className={s.hint}>Scheduling for later needs a server-side scheduler, so for now announcements publish right away. A saved draft is not scheduled.</p>
            </Card>
            <Card title="Preview">
              <article className={s.post} data-preview>
                <header>
                  <span className={s.avatar} data-small>{initials(currentMember?.name ?? "SBRA Team")}</span>
                  <span className={s.rowMain}><b>{currentMember?.name ?? "SBRA Team"}</b><small>Berks County Collab · Announcement · just now</small></span>
                  {broadcastPinned && <em className={s.badge} data-tone="blue">Pinned</em>}
                </header>
                <p className={s.postBody}>{broadcastBody.trim() || <span className={s.hint}>Your announcement will look like this in the feed.</span>}</p>
              </article>
            </Card>
          </div>
        </>
      )}

      {/* ------------------------------------------------------------------ REPORTS */}
      {tab === "reports" && (
        <>
          <Head title="Reports" sub="Live numbers from the directory, referrals, events, support and the feed.">
            {rangePills}
            <button type="button" className={s.ghost} onClick={() => window.print()}>{Icon.print}Print</button>
            <button type="button" className={s.primary} onClick={exportSummary}>{Icon.download}Export summary</button>
          </Head>
          <div className={s.stats}>
            <Stat label="Member businesses" value={businesses.length} sub={`${distinctCategories} categories · ${sectors.length} sectors`} />
            <Stat label="People" value={members.length} sub={`${activeMembers} active in referrals, events or the feed`} />
            <Stat label={`Referrals · ${rangeLabel}`} value={pipeline.sent} sub={`${pipeline.won} won · ${referralPoints.toLocaleString()} points`} />
            <Stat label="Support" value={openRequests.length} sub={`open · ${requests.length - openRequests.length} resolved`} />
          </div>
          <div className={s.grid}>
            <Card title="Businesses by sector" sub={`${distinctCategories} categories grouped into ${sectors.length} sectors`} action={<CsvButton onClick={() => downloadCsv("businesses-by-sector.csv", [["Sector", "Businesses", "Share"], ...sectors.map((e) => [e.sector, e.count, `${pct(e.count, businesses.length)}%`])])} />}>
              <Bars rows={sectors.map((e) => ({ label: e.sector, value: e.count, sub: `${pct(e.count, businesses.length)}%` }))} />
            </Card>
            <Card title="Membership growth" sub="Sample trend until join dates are recorded; the last point is live" action={<CsvButton onClick={() => downloadCsv("membership-growth.csv", [["Month", "Member businesses"], ...growth.map((p) => [p.label, p.value])])} />}>
              <Trend points={growth} />
              <div className={s.miniStats}>
                <div><small>Net new · 12 mo</small><b>+{growthLast - growthFirst}</b></div>
                <div><small>Growth</small><b>{pct(growthLast - growthFirst, growthFirst)}%</b></div>
                <div><small>Per month</small><b>{((growthLast - growthFirst) / 11).toFixed(1)}</b></div>
              </div>
            </Card>
            <Card title={`Referral outcomes · ${rangeLabel}`} sub={`Win rate ${pct(pipeline.won, pipeline.sent)}% · ${referralPoints.toLocaleString()} points`} action={<CsvButton onClick={() => downloadCsv("referral-outcomes.csv", [["Stage", "Count"], ["Sent", pipeline.sent], ["Won", pipeline.won], ["Not Won", pipeline.notWon], ["Points", referralPoints]])} />}>
              <Bars max={Math.max(1, pipeline.sent)} rows={[
                { label: "Sent", value: pipeline.sent, color: PALETTE[0], sub: "100%" },
                { label: "Won", value: pipeline.won, color: "#4fd18b", sub: `${pct(pipeline.won, pipeline.sent)}%` },
                { label: "Not won", value: pipeline.notWon, color: PALETTE[5], sub: `${pct(pipeline.notWon, pipeline.sent)}%` },
                { label: "Still open", value: pipeline.sent - pipeline.won - pipeline.notWon, color: PALETTE[2], sub: `${pct(pipeline.sent - pipeline.won - pipeline.notWon, pipeline.sent)}%` }
              ]} />
            </Card>
            <Card title="Referrals per week" sub={`${openReferrals.length} open · ${staleReferrals.length} stuck 7+ days`} action={<CsvButton onClick={() => downloadCsv("weekly-referrals.csv", [["Week", "Referrals"], ...weeklyReferrals.map((p) => [p.label, p.value])])} />}>
              <Columns points={weeklyReferrals} />
            </Card>
            <Card title="Event attendance" sub={`${scheduledEventCount} scheduled · ${totalGoing} going`} action={<CsvButton onClick={() => downloadCsv("event-attendance.csv", [["Event", "Date", "Type", "Going", "Maybe", "Checked in", "Capacity"], ...attendance.map((r) => [r.event.title, shortDate(r.event.startsAt), r.event.type, r.going, r.maybe, r.checkedIn, r.event.capacity ?? ""])])} />}>
              <Bars max={Math.max(1, ...attendance.map((r) => r.event.capacity ?? r.going))} rows={attendance.filter((r) => r.event.status !== "canceled").slice(0, 8).map((r) => ({ label: `${shortDate(r.event.startsAt)} · ${r.event.title}`, value: r.going, color: PALETTE[0], sub: r.event.capacity ? `of ${r.event.capacity}` : "" }))} />
            </Card>
            <Card title="Support by topic" sub={`${openRequests.length} open · ${requests.length - openRequests.length} resolved`} action={<CsvButton onClick={() => downloadCsv("support-requests.csv", [["Title", "Category", "Status"], ...requests.map((r) => [r.title, r.category, r.status])])} />}>
              <Bars rows={supportByCategory.map(([category, count]) => ({ label: category, value: count }))} />
            </Card>
            <Card title="Feed engagement" sub={`${posts.length} posts · ${comments.length} comments · ${reactions.length} reactions`} action={<CsvButton onClick={() => downloadCsv("feed-engagement.csv", [["Post", "Author", "Category", "Reactions", "Comments"], ...posts.map((p) => [p.body.slice(0, 80), p.author, p.category, reactions.filter((r) => r.postId === p.id).length, comments.filter((c) => c.postId === p.id).length])])} />}>
              <div className={s.donutRow}>
                <Donut segments={reactionMix} centerLabel="reactions" centerValue={String(reactions.length)} />
                <div className={s.stack}>
                  <Legend items={reactionMix.map((seg) => ({ ...seg, value: String(seg.value) }))} />
                  <div className={s.miniStats}>
                    <div><small>Per post</small><b>{engagementPerPost}</b></div>
                    <div><small>Commenters</small><b>{new Set(comments.map((c) => c.authorId)).size}</b></div>
                  </div>
                </div>
              </div>
            </Card>
            <Card title="Membership plans" sub="Businesses by tier" action={<CsvButton onClick={() => downloadCsv("plan-mix.csv", [["Tier", "Businesses"], ...tiers.map((t) => [t.label, t.value])])} />}>
              <div className={s.donutRow}>
                <Donut segments={tiers} centerLabel="businesses" centerValue={String(businesses.length)} />
                <Legend items={tiers.map((t) => ({ ...t, value: `${t.value} · ${pct(t.value, businesses.length)}%` }))} />
              </div>
            </Card>
            <Card title="Profile completeness" sub="Share of businesses with each item" action={<CsvButton onClick={() => downloadCsv("profile-completeness.csv", [["Item", "Businesses", "Share"], ...completeness.map((r) => [r.label, r.value, `${r.pct}%`])])} />}>
              <Bars max={100} suffix="%" rows={completeness.map((r) => ({ label: r.label, value: r.pct, sub: `${r.value}`, color: r.pct < 50 ? "#e0343a" : "#4fd18b" }))} />
            </Card>
            <Card title={`Top connectors · ${rangeLabel}`} sub="Most referral points" action={<CsvButton onClick={() => downloadCsv("top-connectors.csv", [["Member", "Business", "Sent", "Won", "Points"], ...topGivers.map((r) => [nameOf(r.giverId) ?? r.giverId, bizOfMember(r.giverId) ?? "", r.sent, r.won, r.points])])} />}>
              {topGivers.length === 0 ? <p className={s.hint}>No referrals in this range yet.</p> : (
                <ol className={s.leaders}>
                  {topGivers.map((row, index) => (
                    <li key={row.giverId}>
                      <span className={s.rank} data-rank={index + 1}>{index + 1}</span>
                      <span className={s.rowMain}><b>{nameOf(row.giverId) ?? "Member"}</b><small>{bizOfMember(row.giverId) ?? ""}</small></span>
                      <span className={s.leaderNums}><b>{row.points}</b><small>{row.sent} sent · {row.won} won</small></span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>
        </>
      )}
    </section>
  );
}


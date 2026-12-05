"use client";

import { useEffect, useState, type RefObject } from "react";
import type { Business, Member, Referral, ReferralKind } from "@/lib/types";
import { initials } from "@/lib/seed-data";
import { REFERRAL_SENT_POINTS, REFERRAL_WON_BONUS_POINTS } from "@/lib/referral-points";
import { eligibleReferralMembers } from "@/lib/ui-state";
import { hasLeadContact } from "@/lib/member-validation";
import styles from "./referrals-page.module.css";

const ico = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Icon = {
  send: <svg viewBox="0 0 24 24" {...ico}><path d="M4 12 20 4l-6 16-3-7z" /><path d="m11 13 9-9" /></svg>,
  out: <svg viewBox="0 0 24 24" {...ico}><path d="M7 17 17 7M9 7h8v8" /></svg>,
  in: <svg viewBox="0 0 24 24" {...ico}><path d="M17 7 7 17M15 17H7V9" /></svg>,
  check: <svg viewBox="0 0 24 24" {...ico}><path d="m6 12.5 4 4 8-9" /></svg>,
  x: <svg viewBox="0 0 24 24" {...ico}><path d="M7 7l10 10M17 7 7 17" /></svg>,
  user: <svg viewBox="0 0 24 24" {...ico}><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></svg>,
  users: <svg viewBox="0 0 24 24" {...ico}><circle cx="8.5" cy="9" r="3" /><circle cx="16" cy="9" r="3" /><path d="M3 19a5.5 5.5 0 0 1 11 0M13 14.5a5.5 5.5 0 0 1 8 4.5" /></svg>,
  mail: <svg viewBox="0 0 24 24" {...ico}><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m4 7 8 6 8-6" /></svg>,
  phone: <svg viewBox="0 0 24 24" {...ico}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z" /></svg>,
  edit: <svg viewBox="0 0 24 24" {...ico}><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>,
  trophy: <svg viewBox="0 0 24 24" {...ico}><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8.5 20h7" /></svg>,
  chevron: <svg viewBox="0 0 24 24" {...ico}><path d="m6 9 6 6 6-6" /></svg>
};

const DAY = 86_400_000;
const STALE_DAYS = 7;
const BOARD_DAYS = 30;

function age(ms: number) {
  const days = Math.max(0, Math.round((Date.now() - ms) / DAY));
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

function firstName(m?: Member) {
  return m?.name.split(" ")[0] ?? "Member";
}

function Face({ member }: { member?: Member }) {
  return (
    <span className={styles.face} aria-hidden>
      {member?.photo ? <img src={member.photo} alt="" /> : initials(member?.name ?? "?")}
    </span>
  );
}

function ContactLink({ value }: { value: string }) {
  const isEmail = value.includes("@");
  const digits = value.replace(/[^\d+]/g, "");
  if (!isEmail && digits.length < 7) return <span>{value}</span>;
  return (
    <a href={isEmail ? `mailto:${value}` : `tel:${digits}`} className={styles.contact}>
      {isEmail ? Icon.mail : Icon.phone}{value}
    </a>
  );
}

/* ------------------------------------------------------------------ page */

export function ReferralsPage({
  referrals,
  memberById,
  businessById,
  currentMemberId,
  onGive,
  onEdit,
  onMarkWon,
  onMarkNotWon,
  initialTab
}: {
  referrals: Referral[];
  memberById: Map<string, Member>;
  businessById: Map<string, Business>;
  currentMemberId: string;
  onGive: () => void;
  onEdit: (referral: Referral) => void;
  onMarkWon: (referral: Referral) => void;
  onMarkNotWon: (referral: Referral) => void;
  initialTab?: string;
}) {
  const asTab = (value?: string) => (value === "sent" || value === "received" || value === "all" ? value : undefined);
  const [tab, setTab] = useState<"all" | "sent" | "received">(asTab(initialTab) ?? "all");
  useEffect(() => {
    const next = asTab(initialTab);
    if (next) setTab(next);
  }, [initialTab]);
  const now = Date.now();
  const bizName = (m?: Member) => (m ? businessById.get(m.businessId)?.name : undefined);

  const sent = referrals.filter((r) => r.giverId === currentMemberId);
  const received = referrals.filter((r) => r.receiverId === currentMemberId);
  const yourTurn = received.filter((r) => r.status === "sent").sort((a, b) => a.createdAt - b.createdAt);
  const won = sent.filter((r) => r.status === "won").length;
  const points = sent.length * REFERRAL_SENT_POINTS + won * REFERRAL_WON_BONUS_POINTS;

  const activity = (tab === "sent" ? sent : tab === "received" ? received.filter((r) => r.status !== "sent") : [...sent, ...received.filter((r) => r.status !== "sent")])
    .sort((a, b) => b.createdAt - a.createdAt);

  // Leaderboard: rolling 30 days, ranked by points.
  const stats = new Map<string, { id: string; sent: number; won: number; points: number }>();
  for (const r of referrals) {
    if (r.createdAt < now - BOARD_DAYS * DAY) continue;
    const s = stats.get(r.giverId) ?? { id: r.giverId, sent: 0, won: 0, points: 0 };
    s.sent += 1;
    s.points += REFERRAL_SENT_POINTS;
    if (r.status === "won") { s.won += 1; s.points += REFERRAL_WON_BONUS_POINTS; }
    stats.set(r.giverId, s);
  }
  const ranked = [...stats.values()].sort((a, b) => b.points - a.points || b.sent - a.sent);
  const myRank = ranked.findIndex((s) => s.id === currentMemberId);

  return (
    <div className={styles.page}>
      {/* ------------------------------------------------ hero */}
      <section className={styles.hero}>
        <div className={styles.heroText}>
          <h3>Send business to members. Get it back.</h3>
          <ol className={styles.steps}>
            <li><b>1</b>Send a lead or an intro</li>
            <li><b>2</b>The member follows up</li>
            <li><b>3</b>They mark it Won and you earn points</li>
          </ol>
        </div>
        <button type="button" className={styles.big} onClick={onGive}>{Icon.send}Send a referral</button>
      </section>

      {/* ------------------------------------------------ your turn */}
      <section className={styles.section} aria-labelledby="turn-h">
        <header className={styles.head}>
          <h4 id="turn-h">Your turn {yourTurn.length > 0 && <span className={styles.badge}>{yourTurn.length}</span>}</h4>
          <span className={styles.hint}>Referrals sent to you. Let the sender know how it went.</span>
        </header>
        {yourTurn.length ? (
          <ul className={styles.turnList}>
            {yourTurn.map((r) => {
              const giver = memberById.get(r.giverId);
              const introduced = r.introducedMemberId ? memberById.get(r.introducedMemberId) : undefined;
              const stale = now - r.createdAt >= STALE_DAYS * DAY;
              return (
                <li key={r.id} className={styles.turn}>
                  <div className={styles.turnTop}>
                    <Face member={giver} />
                    <p>
                      <span><b>{giver?.name ?? "A member"}</b> sent you {r.kind === "lead" ? "a lead" : "an intro"}</span>
                      <small>{bizName(giver) ? `${bizName(giver)} · ` : ""}{age(r.createdAt)}</small>
                    </p>
                    {stale && <span className={styles.late}>Waiting {Math.round((now - r.createdAt) / DAY)} days</span>}
                  </div>
                  <div className={styles.who}>
                    <span className={styles.kindIcon}>{r.kind === "lead" ? Icon.user : Icon.users}</span>
                    {r.kind === "lead" ? (
                      <div>
                        <b>{r.prospectName || "Prospect"}</b>
                        {r.prospectContact && <ContactLink value={r.prospectContact} />}
                      </div>
                    ) : (
                      <div>
                        <b>Meet {introduced?.name ?? "a member"}</b>
                        {bizName(introduced) && <span>{bizName(introduced)}</span>}
                      </div>
                    )}
                  </div>
                  <p className={styles.need}>{r.need}</p>
                  <div className={styles.ask}>
                    <span>Did it turn into business?</span>
                    <div className={styles.answer}>
                      <button type="button" className={styles.won} onClick={() => onMarkWon(r)}>{Icon.check}Yes, Won</button>
                      <button type="button" className={styles.lost} onClick={() => onMarkNotWon(r)}>Not this time</button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.clear}>{Icon.check}You&apos;re all caught up. Nothing needs an update.</p>
        )}
      </section>

      {/* ------------------------------------------------ activity */}
      <section className={styles.section} aria-labelledby="act-h">
        <header className={styles.head}>
          <h4 id="act-h">History</h4>
          <div className={styles.tabs} role="tablist" aria-label="Filter referrals">
            {([["all", "All"], ["sent", `Sent ${sent.length}`], ["received", "Received"]] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>
        </header>
        {activity.length ? (
          <ul className={styles.list}>
            {activity.map((r) => {
              const mineSent = r.giverId === currentMemberId;
              const other = memberById.get(mineSent ? r.receiverId : r.giverId);
              const introduced = r.introducedMemberId ? memberById.get(r.introducedMemberId) : undefined;
              const subject = r.kind === "lead" ? r.prospectName || "a prospect" : introduced?.name ?? "a member";
              const waiting = r.status === "sent";
              const stale = waiting && now - r.createdAt >= STALE_DAYS * DAY;
              return (
                <li key={r.id} className={styles.row}>
                  <span className={styles.dir} data-dir={mineSent ? "out" : "in"} title={mineSent ? "You sent this" : "Sent to you"}>{mineSent ? Icon.out : Icon.in}</span>
                  <div className={styles.rowText}>
                    <b>{mineSent ? <>To {other?.name ?? "a member"}</> : <>From {other?.name ?? "a member"}</>}<span>{bizName(other)}</span></b>
                    <small>{r.kind === "lead" ? "Lead" : "Intro"}: {subject} · {r.need}</small>
                  </div>
                  <span className={styles.when}>{age(r.createdAt)}</span>
                  <span className={styles.status} data-status={r.status}>
                    {r.status === "won" ? "Won" : r.status === "not_won" ? "Not won" : stale ? `Waiting on ${firstName(other)}` : "Waiting"}
                  </span>
                  {mineSent && waiting ? (
                    <button type="button" className={styles.edit} onClick={() => onEdit(r)} aria-label={`Edit referral to ${other?.name ?? "member"}`}>{Icon.edit}</button>
                  ) : <span className={styles.editSpacer} />}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className={styles.empty}>
            <p>{tab === "received" ? "No finished referrals from others yet." : "You haven't sent a referral yet."}</p>
            {tab !== "received" && <button type="button" className={styles.big} onClick={onGive}>{Icon.send}Send your first referral</button>}
          </div>
        )}
      </section>

      {/* ------------------------------------------------ score */}
      <section className={styles.score} aria-label="Your referral score">
        <div className={styles.stats}>
          <div><b>{sent.length}</b><span>Sent</span></div>
          <div><b>{received.length}</b><span>Received</span></div>
          <div><b>{won}</b><span>Won</span></div>
          <div><b>{points}</b><span>Points</span></div>
        </div>
        <p className={styles.rule}>+{REFERRAL_SENT_POINTS} points for every referral you send, +{REFERRAL_WON_BONUS_POINTS} more when it&apos;s Won.</p>
        {ranked.length > 0 && (
          <details className={styles.board}>
            <summary>
              {Icon.trophy}
              <span>Top connectors · last {BOARD_DAYS} days</span>
              {myRank >= 0 && <em>You&apos;re #{myRank + 1}</em>}
              <i className={styles.caret}>{Icon.chevron}</i>
            </summary>
            <ol>
              {ranked.slice(0, 5).map((s, i) => {
                const m = memberById.get(s.id);
                return (
                  <li key={s.id} data-you={s.id === currentMemberId || undefined}>
                    <span className={styles.rank}>{i + 1}</span>
                    <Face member={m} />
                    <span className={styles.boardName}>{m?.name ?? "SBRA member"}{s.id === currentMemberId && <em>You</em>}</span>
                    <small>{s.sent} sent · {s.won} won</small>
                    <b>{s.points} pts</b>
                  </li>
                );
              })}
            </ol>
          </details>
        )}
      </section>
    </div>
  );
}

/* -------------------------------------------------------------- composer */

export type ReferralComposerDraft = {
  kind: ReferralKind;
  receiverId: string;
  introducedMemberId: string;
  prospectName: string;
  prospectContact: string;
  need: string;
};

export function ReferralComposer({
  dialogRef,
  draft,
  editing,
  members,
  currentMemberId,
  businessById,
  onChange,
  onClose,
  onSubmit
}: {
  dialogRef: RefObject<HTMLDivElement | null>;
  draft: ReferralComposerDraft;
  editing: boolean;
  members: Member[];
  currentMemberId: string;
  businessById: Map<string, Business>;
  onChange: (draft: ReferralComposerDraft) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const others = eligibleReferralMembers(members, currentMemberId)
    .slice()
    .sort((a, b) => (businessById.get(a.businessId)?.name ?? a.name).localeCompare(businessById.get(b.businessId)?.name ?? b.name));
  const label = (m: Member) => {
    const biz = businessById.get(m.businessId)?.name;
    return biz ? `${biz} (${m.name})` : m.name;
  };
  const introOptions = others.filter((m) => m.id !== draft.receiverId);
  const isLead = draft.kind === "lead";
  const canSubmit =
    Boolean(draft.receiverId) &&
    draft.need.trim().length > 0 &&
    (isLead ? hasLeadContact(draft.prospectName, draft.prospectContact) : Boolean(draft.introducedMemberId));
  const set = (patch: Partial<ReferralComposerDraft>) => onChange({ ...draft, ...patch });

  return (
    <div className={styles.backdrop} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={dialogRef} tabIndex={-1} className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="give-referral">
        <header className={styles.dialogHead}>
          <h3 id="give-referral">{editing ? "Edit referral" : "Send a referral"}</h3>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close referral form">{Icon.x}</button>
        </header>

        <form className={styles.form} onSubmit={(e) => { e.preventDefault(); if (canSubmit) onSubmit(); }}>
          {!editing && (
            <fieldset className={styles.field}>
              <legend><b>1</b>What are you sending?</legend>
              <div className={styles.kinds} role="radiogroup" aria-label="Referral kind">
                <button type="button" role="radio" aria-checked={isLead} onClick={() => set({ kind: "lead" })}>
                  <span className={styles.kindIcon}>{Icon.user}</span>
                  <span><b>A lead</b><small>Someone outside SBRA who needs a member&apos;s service</small></span>
                </button>
                <button type="button" role="radio" aria-checked={!isLead} onClick={() => set({ kind: "intro" })}>
                  <span className={styles.kindIcon}>{Icon.users}</span>
                  <span><b>An intro</b><small>Two members who should know each other</small></span>
                </button>
              </div>
            </fieldset>
          )}

          <label className={styles.field}>
            <span className={styles.legend}><b>{editing ? 1 : 2}</b>Which member gets it?</span>
            <select disabled={editing} value={draft.receiverId} onChange={(e) => set({ receiverId: e.target.value })} aria-label="Refer to">
              <option value="">Choose a business…</option>
              {others.map((m) => <option key={m.id} value={m.id}>{label(m)}</option>)}
            </select>
          </label>

          {isLead ? (
            <div className={styles.field}>
              <span className={styles.legend}><b>{editing ? 2 : 3}</b>Who&apos;s the lead?</span>
              <div className={styles.pair}>
                <input aria-label="Contact name" placeholder="Their name" value={draft.prospectName} onChange={(e) => set({ prospectName: e.target.value })} />
                <input aria-label="Email or phone" placeholder="Email or phone" value={draft.prospectContact} onChange={(e) => set({ prospectContact: e.target.value })} />
              </div>
            </div>
          ) : (
            <label className={styles.field}>
              <span className={styles.legend}><b>{editing ? 2 : 3}</b>Who should they meet?</span>
              <select disabled={editing} value={draft.introducedMemberId} onChange={(e) => set({ introducedMemberId: e.target.value })} aria-label="Member to introduce">
                <option value="">Choose a business…</option>
                {introOptions.map((m) => <option key={m.id} value={m.id}>{label(m)}</option>)}
              </select>
            </label>
          )}

          <label className={styles.field}>
            <span className={styles.legend}><b>{editing ? 3 : 4}</b>{isLead ? "What do they need?" : "Why should they meet?"}</span>
            <textarea
              aria-label={isLead ? "What they need" : "Why connect them"}
              placeholder={isLead ? "e.g. Needs a new roof before winter, wants a quote this month." : "e.g. Both work with new homeowners and could send each other work."}
              value={draft.need}
              onChange={(e) => set({ need: e.target.value })}
            />
          </label>

          <footer className={styles.dialogFoot}>
            <span className={styles.earn}>{editing ? "Changes are sent to the member." : <>You earn <b>+{REFERRAL_SENT_POINTS}</b> now, <b>+{REFERRAL_WON_BONUS_POINTS}</b> if it&apos;s Won</>}</span>
            <button type="button" className={styles.cancel} onClick={onClose}>Cancel</button>
            <button type="submit" className={styles.big} disabled={!canSubmit}>{Icon.send}{editing ? "Save changes" : "Send referral"}</button>
          </footer>
        </form>
      </div>
    </div>
  );
}

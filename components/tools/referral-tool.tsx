"use client";

import { useMemo, useState } from "react";
import { REFERRAL_SENT_POINTS, REFERRAL_WON_BONUS_POINTS, referralPointsForStatus } from "@/lib/referral-points";
import { pointsByMonth, referralStats, topPartners } from "@/lib/referral-stats";
import type { Member, Referral, ReferralStatus } from "@/lib/types";
import styles from "./business-tools.module.css";

type Dir = "all" | "given" | "received";
type StatusView = "all" | ReferralStatus;
const MILESTONES = [50, 100, 250, 500, 1000, 2500];
const TONE: Record<ReferralStatus, string> = { sent: "blue", won: "green", not_won: "gray" };
const ico = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export function ReferralTool({ referrals, currentMemberId, memberById }: { referrals: Referral[]; currentMemberId: string; memberById: Map<string, Member> }) {
  const [dir, setDir] = useState<Dir>("all");
  const [status, setStatus] = useState<StatusView>("all");
  const [query, setQuery] = useState("");

  const stats = useMemo(() => referralStats(referrals, currentMemberId), [referrals, currentMemberId]);
  const months = useMemo(() => pointsByMonth(referrals, currentMemberId, 6), [referrals, currentMemberId]);
  const partners = useMemo(() => topPartners(referrals, currentMemberId), [referrals, currentMemberId]);
  const maxMonth = Math.max(...months.map((m) => m.points), 1);
  const next = MILESTONES.find((m) => m > stats.points) ?? null;
  const prev = [...MILESTONES].reverse().find((m) => m <= stats.points) ?? 0;
  const name = (id?: string) => (id ? memberById.get(id)?.name : undefined) ?? "A member";

  const mine = referrals
    .filter((r) => r.giverId === currentMemberId || r.receiverId === currentMemberId)
    .map((r) => {
      const given = r.giverId === currentMemberId;
      const other = name(given ? r.receiverId : r.giverId);
      const subject = r.kind === "intro" ? `Intro to ${name(r.introducedMemberId)}` : r.prospectName ? `Lead: ${r.prospectName}` : "Lead";
      return { r, given, other, subject };
    });
  const inDir = mine.filter((x) => dir === "all" || (dir === "given") === x.given);
  const q = query.trim().toLowerCase();
  const shown = inDir
    .filter((x) => status === "all" || x.r.status === status)
    .filter((x) => !q || `${x.other} ${x.subject} ${x.r.need}`.toLowerCase().includes(q))
    .sort((a, b) => b.r.createdAt - a.r.createdAt);
  const countStatus = (s: StatusView) => inDir.filter((x) => s === "all" || x.r.status === s).length;

  return (
    <div className={styles.bt}>
      <div className={styles.stats}>
        <div className={styles.stat} data-tone={stats.points ? "green" : undefined}><small>Referral Points</small><b>{stats.points.toLocaleString()}</b><span>From referrals you sent</span></div>
        <div className={styles.stat}><small>Given</small><b>{stats.given}</b><span>{stats.givenWon} won{stats.givenWinRate !== null ? ` · ${stats.givenWinRate}% win rate` : ""}</span></div>
        <div className={styles.stat}><small>Received</small><b>{stats.received}</b><span>{stats.receivedWon} won{stats.receivedWinRate !== null ? ` · ${stats.receivedWinRate}% win rate` : ""}</span></div>
        <div className={styles.stat} data-tone={stats.awaitingYou ? "red" : undefined}><small>Waiting on you</small><b>{stats.awaitingYou}</b><span>Mark these Won or Not Won</span></div>
      </div>

      <div className={styles.split}>
        <section className={styles.card} aria-label="Points by month">
          <div className={styles.cardHead}><h4>Points by month</h4><span className={styles.hint}>Last 6 months</span></div>
          <div className={styles.monthBars}>
            {months.map((m) => (
              <div key={m.key} title={`${m.label}: ${m.points} points`}>
                <i style={{ height: `${(m.points / maxMonth) * 100}%` }} data-empty={m.points === 0 || undefined}>{m.points > 0 && <b>{m.points}</b>}</i>
                <small>{m.label}</small>
              </div>
            ))}
          </div>
          {next && (
            <div className={styles.milestone}>
              <div className={styles.labelRow}><span className={styles.hint}>Next milestone: <b className={styles.strong}>{next} points</b></span><span className={styles.hint}>{next - stats.points} to go</span></div>
              <div className={styles.track} data-tone="blue"><span style={{ width: `${((stats.points - prev) / (next - prev)) * 100}%` }} /></div>
              <p className={styles.hint}>{(() => { const sent = Math.ceil((next - stats.points) / REFERRAL_SENT_POINTS); const won = Math.ceil((next - stats.points) / (REFERRAL_SENT_POINTS + REFERRAL_WON_BONUS_POINTS)); return `That's ${sent} more referral${sent === 1 ? "" : "s"} sent, or ${won} that ${won === 1 ? "is" : "are"} won.`; })()}</p>
            </div>
          )}
        </section>

        <section className={styles.card} aria-label="How points work">
          <div className={styles.cardHead}><h4>How points work</h4></div>
          <dl className={styles.facts}>
            <div><dt>Send a referral</dt><dd>{REFERRAL_SENT_POINTS} pts</dd></div>
            <div><dt>It's marked Won</dt><dd>+{REFERRAL_WON_BONUS_POINTS} pts</dd></div>
            <div><dt>Total for a win</dt><dd>{REFERRAL_SENT_POINTS + REFERRAL_WON_BONUS_POINTS} pts</dd></div>
          </dl>
          <p className={styles.hint}>The person who receives it marks it Won or Not Won. Points don't depend on deal size.</p>
          {partners.length > 0 && (
            <>
              <div className={styles.cardHead}><h4>Who you trade with most</h4></div>
              <ul className={styles.partners}>
                {partners.map((p) => (
                  <li key={p.id}><b>{name(p.id)}</b><span>{p.given} given · {p.received} received</span></li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      {mine.length === 0 ? (
        <div className={styles.empty}>
          <strong>No referrals yet</strong>
          <p>Send a referral from a member's profile in the Directory. Each one earns {REFERRAL_SENT_POINTS} points, and {REFERRAL_WON_BONUS_POINTS} more if it's won.</p>
        </div>
      ) : (
        <section className={styles.card} aria-label="Your referrals">
          <div className={styles.toolbar}>
            <div className={styles.segment} role="group" aria-label="Direction">
              {(["all", "given", "received"] as Dir[]).map((d) => (
                <button key={d} type="button" aria-pressed={dir === d} onClick={() => setDir(d)}>{d === "all" ? "All" : d === "given" ? "Given" : "Received"}</button>
              ))}
            </div>
            <label className={styles.search}>
              <svg {...ico} aria-hidden><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></svg>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people, leads or needs" aria-label="Search referrals" />
            </label>
          </div>
          <div className={styles.pills} role="group" aria-label="Status">
            {(["all", "sent", "won", "not_won"] as StatusView[]).map((s) => (
              <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}>
                {s === "all" ? "All" : s === "sent" ? "Open" : s === "won" ? "Won" : "Not won"} <span>{countStatus(s)}</span>
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className={styles.hint}>No referrals match.</p>
          ) : (
            <ul className={styles.rows}>
              {shown.map(({ r, given, other, subject }) => (
                <li key={r.id}>
                  <div className={styles.row}>
                    <span className={styles.dirIcon} data-given={given || undefined} aria-label={given ? "Given" : "Received"}>
                      <svg {...ico} aria-hidden>{given ? <path d="M7 17 17 7M9 7h8v8" /> : <path d="M17 7 7 17M15 17H7V9" />}</svg>
                    </span>
                    <span className={styles.rowMain}>
                      <b>{given ? `To ${other}` : `From ${other}`}</b>
                      <small>{subject} · {r.need} · {fmtDate(r.createdAt)}</small>
                    </span>
                    <span className={styles.rowEnd}>
                      <span className={styles.status} data-tone={!given && r.status === "sent" ? "amber" : TONE[r.status]}>
                        {r.status === "won" ? "Won" : r.status === "not_won" ? "Not won" : given ? "Open" : "Waiting on you"}
                      </span>
                      {given && <small className={styles.pts}>+{referralPointsForStatus(r.status)}</small>}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

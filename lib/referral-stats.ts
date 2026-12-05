// Referral Points: totals, a monthly history and top partners for one member.
import { referralPointsForStatus } from "./referral-points";
import type { Referral } from "./types";

export function referralStats(referrals: Referral[], memberId: string) {
  const given = referrals.filter((r) => r.giverId === memberId);
  const received = referrals.filter((r) => r.receiverId === memberId);
  const decided = (list: Referral[]) => list.filter((r) => r.status !== "sent");
  const rate = (list: Referral[]) => {
    const d = decided(list);
    return d.length ? Math.round((d.filter((r) => r.status === "won").length / d.length) * 100) : null;
  };
  return {
    given: given.length,
    received: received.length,
    givenWon: given.filter((r) => r.status === "won").length,
    receivedWon: received.filter((r) => r.status === "won").length,
    points: given.reduce((n, r) => n + referralPointsForStatus(r.status), 0),
    givenWinRate: rate(given),
    receivedWinRate: rate(received),
    /** Received referrals still waiting on a Won or Not Won. */
    awaitingYou: received.filter((r) => r.status === "sent").length
  };
}

const monthKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** Points earned in each of the last `months` months, oldest first. */
export function pointsByMonth(referrals: Referral[], memberId: string, months: number, now = Date.now()) {
  const out: Array<{ key: string; label: string; points: number }> = [];
  const d = new Date(now);
  d.setDate(1);
  for (let i = months - 1; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push({ key: monthKey(m.getTime()), label: m.toLocaleDateString("en-US", { month: "short" }), points: 0 });
  }
  for (const r of referrals) {
    if (r.giverId !== memberId) continue;
    const slot = out.find((o) => o.key === monthKey(r.createdAt));
    if (slot) slot.points += referralPointsForStatus(r.status);
  }
  return out;
}

/** The people this member trades referrals with most, both directions. */
export function topPartners(referrals: Referral[], memberId: string, limit = 3) {
  const map = new Map<string, { id: string; given: number; received: number }>();
  for (const r of referrals) {
    const other = r.giverId === memberId ? r.receiverId : r.receiverId === memberId ? r.giverId : null;
    if (!other) continue;
    const e = map.get(other) ?? { id: other, given: 0, received: 0 };
    if (r.giverId === memberId) e.given++;
    else e.received++;
    map.set(other, e);
  }
  return [...map.values()].sort((a, b) => b.given + b.received - (a.given + a.received)).slice(0, limit);
}

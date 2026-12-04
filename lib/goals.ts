// Goals for the Goal & KPI Tracker: progress, pace against the deadline, and a projected finish.

export type GoalCheckin = { date: string; value: number };
export type Goal = { id: string; label: string; unit: string; current: number; target: number; deadline: string; checkins: GoalCheckin[]; startDate?: string };
export type GoalStatus = "reached" | "ahead" | "on-track" | "behind" | "overdue" | "no-deadline";

const DAY = 86_400_000;
const days = (a: string, b: string) => Math.round((new Date(`${b}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime()) / DAY);

export function normalizeGoal(raw: Partial<Goal>, today = new Date().toISOString().slice(0, 10)): Goal {
  const checkins = Array.isArray(raw.checkins) ? raw.checkins.filter((c) => c && typeof c.date === "string").map((c) => ({ date: c.date, value: Number(c.value) || 0 })) : [];
  return {
    id: raw.id ?? `goal-${Date.now()}`,
    label: raw.label ?? "",
    unit: raw.unit ?? "",
    current: Number(raw.current) || 0,
    target: Number(raw.target) || 0,
    deadline: raw.deadline ?? "",
    checkins,
    startDate: raw.startDate ?? checkins[0]?.date ?? today
  };
}

/** Set today's value, keeping one check-in per day so the history shows a trend. */
export function recordProgress(goal: Goal, value: number, today: string): Goal {
  const v = Math.max(0, value);
  const checkins = [...goal.checkins.filter((c) => c.date !== today), { date: today, value: v }].sort((a, b) => a.date.localeCompare(b.date));
  return { ...goal, current: v, checkins };
}

export type GoalProgress = {
  pct: number;
  /** Where you would be today at an even pace, as a share of the target. Null without a deadline. */
  expectedPct: number | null;
  status: GoalStatus;
  daysLeft: number | null;
  /** Needed per week from now to hit the target by the deadline. */
  perWeekNeeded: number | null;
  /** Date the target would be reached at the recent pace. */
  projectedDate: string | null;
};

export function goalProgress(goal: Goal, today: string): GoalProgress {
  const pct = goal.target > 0 ? Math.min(100, (goal.current / goal.target) * 100) : 0;
  const reached = goal.target > 0 && goal.current >= goal.target;
  const daysLeft = goal.deadline ? days(today, goal.deadline) : null;
  let expectedPct: number | null = null;
  if (goal.deadline && goal.startDate) {
    const total = Math.max(1, days(goal.startDate, goal.deadline));
    expectedPct = Math.min(100, Math.max(0, (days(goal.startDate, today) / total) * 100));
  }
  const remaining = Math.max(0, goal.target - goal.current);
  const perWeekNeeded = daysLeft !== null && daysLeft > 0 && !reached ? (remaining / daysLeft) * 7 : null;

  // Recent pace: change between the first and last check-in.
  let projectedDate: string | null = null;
  const first = goal.checkins[0];
  const last = goal.checkins[goal.checkins.length - 1];
  if (!reached && first && last && last.date > first.date && last.value > first.value) {
    const perDay = (last.value - first.value) / days(first.date, last.date);
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() + Math.ceil(remaining / perDay));
    projectedDate = d.toISOString().slice(0, 10);
  }

  let status: GoalStatus;
  if (reached) status = "reached";
  else if (daysLeft === null || expectedPct === null) status = "no-deadline";
  else if (daysLeft < 0) status = "overdue";
  // Too early to judge the pace in the first week.
  else if (goal.startDate && days(goal.startDate, today) < 7) status = "on-track";
  else if (pct >= expectedPct + 10) status = "ahead";
  else if (pct >= expectedPct - 10) status = "on-track";
  else status = "behind";

  return { pct, expectedPct, status, daysLeft, perWeekNeeded, projectedDate };
}

export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  reached: "Reached",
  ahead: "Ahead",
  "on-track": "On track",
  behind: "Behind",
  overdue: "Past deadline",
  "no-deadline": "In progress"
};

/** Common small-business goals, to start from. */
export const GOAL_TEMPLATES: Array<{ label: string; unit: string; target: number; weeks: number }> = [
  { label: "New customers this quarter", unit: "customers", target: 15, weeks: 13 },
  { label: "Monthly revenue", unit: "$", target: 20000, weeks: 4 },
  { label: "Referrals given", unit: "referrals", target: 10, weeks: 13 },
  { label: "Google reviews", unit: "reviews", target: 25, weeks: 26 },
  { label: "Email list subscribers", unit: "subscribers", target: 500, weeks: 26 }
];

export function formatGoalValue(value: number, unit: string) {
  const n = Math.round(value * 100) / 100;
  if (unit.trim() === "$") return `$${n.toLocaleString()}`;
  return `${n.toLocaleString()}${unit ? ` ${unit}` : ""}`;
}

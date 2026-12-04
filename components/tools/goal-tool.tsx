"use client";

import { useState } from "react";
import { formatGoalValue, GOAL_STATUS_LABEL, GOAL_TEMPLATES, goalProgress, normalizeGoal, recordProgress, type Goal, type GoalStatus } from "@/lib/goals";
import { num } from "@/lib/pricing";
import { loadTool, saveTool, TOOL_KEYS } from "@/lib/tool-storage";
import styles from "./business-tools.module.css";

const TONE: Record<GoalStatus, string> = { reached: "green", ahead: "green", "on-track": "blue", behind: "amber", overdue: "red", "no-deadline": "gray" };
const ico = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const fmtDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const addDays = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

function Spark({ values, target }: { values: number[]; target: number }) {
  if (values.length < 2) return null;
  const W = 120, H = 32;
  const max = Math.max(target, ...values) || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * W).toFixed(1)},${(H - (v / max) * H).toFixed(1)}`).join(" ");
  return (
    <svg className={styles.spark} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
      <line x1="0" x2={W} y1={H - (target / max) * H} y2={H - (target / max) * H} stroke="rgba(255,255,255,0.18)" strokeDasharray="3 3" />
      <polyline points={pts} fill="none" stroke="#2f8fdc" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function GoalTool() {
  const today = new Date().toISOString().slice(0, 10);
  const [goals, setGoals] = useState<Goal[]>(() => loadTool<Partial<Goal>[]>(TOOL_KEYS.goals, []).map((g) => normalizeGoal(g, today)));
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ label: "", target: "", unit: "", deadline: "" });
  const [error, setError] = useState("");

  function persist(next: Goal[]) {
    setGoals(next);
    saveTool(TOOL_KEYS.goals, next);
  }
  const update = (id: string, fn: (g: Goal) => Goal) => persist(goals.map((g) => (g.id === id ? fn(g) : g)));

  const progress = goals.map((g) => ({ goal: g, p: goalProgress(g, today) }));
  const count = (s: GoalStatus[]) => progress.filter((x) => s.includes(x.p.status)).length;
  const order: GoalStatus[] = ["overdue", "behind", "on-track", "no-deadline", "ahead", "reached"];
  const sorted = [...progress].sort((a, b) => order.indexOf(a.p.status) - order.indexOf(b.p.status));

  const addForm = (
    <form className={styles.card} aria-label="Add a goal" onSubmit={(e) => {
      e.preventDefault();
      if (!draft.label.trim()) return setError("Name the goal.");
      if (!(num(draft.target) > 0)) return setError("Set a target above zero.");
      persist([...goals, normalizeGoal({ id: `goal-${Date.now()}`, label: draft.label.trim(), unit: draft.unit.trim(), target: num(draft.target), current: 0, deadline: draft.deadline, startDate: today }, today)]);
      setDraft({ label: "", target: "", unit: "", deadline: "" });
      setAdding(false);
      setError("");
    }}>
      <div className={styles.cardHead}><h4>New goal</h4></div>
      <div className={styles.chips} role="group" aria-label="Start from a common goal">
        {GOAL_TEMPLATES.map((t) => (
          <button key={t.label} type="button" aria-pressed={draft.label === t.label} onClick={() => setDraft({ label: t.label, target: String(t.target), unit: t.unit, deadline: addDays(today, t.weeks * 7) })}>{t.label}</button>
        ))}
      </div>
      <div className={styles.fields}>
        <label className={`${styles.field} ${styles.full}`}>Goal<span className={styles.input}><input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} placeholder="e.g. New clients this quarter" /></span></label>
        <label className={styles.field}>Target<span className={styles.input}><input inputMode="decimal" value={draft.target} onChange={(e) => setDraft({ ...draft, target: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="20" /></span></label>
        <label className={styles.field}>Counted in<span className={styles.input}><input value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} placeholder="clients, $, calls" /></span></label>
        <label className={`${styles.field} ${styles.full}`}>By when (optional)<span className={styles.input}><input type="date" value={draft.deadline} min={today} onChange={(e) => setDraft({ ...draft, deadline: e.target.value })} /></span></label>
      </div>
      {error && <p className={styles.warn} role="alert">{error}</p>}
      <div className={styles.actions}>
        <span className={styles.grow} />
        {goals.length > 0 && <button type="button" className={styles.ghost} onClick={() => { setAdding(false); setError(""); }}>Cancel</button>}
        <button type="submit" className={styles.primary}>Add goal</button>
      </div>
    </form>
  );

  if (!goals.length) {
    return (
      <div className={styles.bt}>
        <div className={styles.empty}>
          <strong>What are you working toward?</strong>
          <p>Set a target and a date. Update your number whenever it changes, and you'll see whether you're on pace and how much you need each week.</p>
        </div>
        {addForm}
      </div>
    );
  }

  return (
    <div className={styles.bt}>
      <div className={styles.stats}>
        <div className={styles.stat}><small>Goals</small><b>{goals.length}</b><span>{count(["no-deadline"])} without a deadline</span></div>
        <div className={styles.stat} data-tone={count(["on-track", "ahead"]) ? "green" : undefined}><small>On pace</small><b>{count(["on-track", "ahead"])}</b><span>On track or ahead</span></div>
        <div className={styles.stat} data-tone={count(["behind", "overdue"]) ? "red" : undefined}><small>Need a push</small><b>{count(["behind", "overdue"])}</b><span>Behind or past deadline</span></div>
        <div className={styles.stat} data-tone={count(["reached"]) ? "green" : undefined}><small>Reached</small><b>{count(["reached"])}</b><span>Done</span></div>
      </div>

      {adding ? addForm : (
        <button type="button" className={styles.addLine} onClick={() => setAdding(true)}>
          <svg {...ico}><path d="M12 5v14M5 12h14" /></svg> Add a goal
        </button>
      )}

      <ul className={styles.goals}>
        {sorted.map(({ goal, p }) => (
          <GoalCard key={goal.id} goal={goal} p={p} today={today}
            onSet={(v) => update(goal.id, (g) => recordProgress(g, v, today))}
            onRemove={() => { if (window.confirm(`Remove “${goal.label}”?`)) persist(goals.filter((g) => g.id !== goal.id)); }} />
        ))}
      </ul>
      <p className={styles.hint}>Goals are saved on this device. Each update is kept as a check-in so you can see the trend.</p>
    </div>
  );
}

function GoalCard({ goal, p, today, onSet, onRemove }: { goal: Goal; p: ReturnType<typeof goalProgress>; today: string; onSet: (v: number) => void; onRemove: () => void }) {
  const [value, setValue] = useState(String(goal.current));
  const step = goal.unit.trim() === "$" ? (goal.target >= 10000 ? 1000 : 100) : goal.target >= 200 ? 10 : 1;
  const commit = (v: number) => { setValue(String(v)); onSet(v); };
  const remaining = Math.max(0, goal.target - goal.current);
  const line =
    p.status === "reached" ? `Target reached${goal.checkins.length ? ` on ${fmtDate(goal.checkins.find((c) => c.value >= goal.target)?.date ?? today)}` : ""}.`
      : p.status === "overdue" ? `Deadline passed ${-p.daysLeft!} days ago with ${formatGoalValue(remaining, goal.unit)} to go.`
        : p.perWeekNeeded !== null ? `${formatGoalValue(remaining, goal.unit)} to go · about ${formatGoalValue(Math.ceil(p.perWeekNeeded * 10) / 10, goal.unit.trim() === "$" ? "$" : "")} a week to finish by ${fmtDate(goal.deadline)}.`
          : `${formatGoalValue(remaining, goal.unit)} to go.`;
  return (
    <li className={styles.goal}>
      <div className={styles.goalHead}>
        <div className={styles.rowMain}>
          <b>{goal.label}</b>
          <small>{goal.deadline ? (p.daysLeft! >= 0 ? `${p.daysLeft} days left · due ${fmtDate(goal.deadline)}` : `Was due ${fmtDate(goal.deadline)}`) : "No deadline"}</small>
        </div>
        <span className={styles.status} data-tone={TONE[p.status]}>{GOAL_STATUS_LABEL[p.status]}</span>
      </div>

      <div className={styles.goalNumbers}>
        <b>{formatGoalValue(goal.current, goal.unit.trim() === "$" ? "$" : "")}</b>
        <span>of {formatGoalValue(goal.target, goal.unit)}</span>
        <em>{Math.round(p.pct)}%</em>
      </div>
      <div className={styles.track} data-tone={TONE[p.status]}>
        <span style={{ width: `${p.pct}%` }} />
        {p.expectedPct !== null && p.status !== "reached" && <i style={{ left: `${p.expectedPct}%` }} title="Where an even pace would put you today" />}
      </div>
      <p className={styles.hint}>
        {line}
        {p.projectedDate && p.status !== "reached" && ` At your recent pace you'll get there around ${fmtDate(p.projectedDate)}.`}
      </p>

      <div className={styles.goalControls}>
        <div className={styles.stepper}>
          <button type="button" aria-label={`Subtract ${step}`} onClick={() => commit(Math.max(0, goal.current - step))}>−</button>
          <span className={styles.input}>
            <input inputMode="decimal" value={value} aria-label={`Current value for ${goal.label}`}
              onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, ""))}
              onBlur={() => num(value) !== goal.current && commit(num(value))}
              onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
          </span>
          <button type="button" aria-label={`Add ${step}`} onClick={() => commit(goal.current + step)}>+{step.toLocaleString()}</button>
        </div>
        <Spark values={goal.checkins.map((c) => c.value)} target={goal.target} />
        <span className={styles.grow} />
        <button type="button" className={styles.iconBtn} aria-label={`Remove ${goal.label}`} onClick={onRemove}>
          <svg {...ico}><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg>
        </button>
      </div>
    </li>
  );
}

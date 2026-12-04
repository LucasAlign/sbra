import assert from "node:assert/strict";
import test from "node:test";
import { affordability, amortize, byYear, loanSummary, monthlyPayment } from "./loan";
import { goalProgress, normalizeGoal, recordProgress } from "./goals";
import { scoreAnswers, scoreBand, SCORE_SECTIONS } from "./scorecard";

const r2 = (n: number) => Math.round(n * 100) / 100;

test("loan payment, schedule and totals", () => {
  assert.equal(r2(monthlyPayment(50000, 9, 60)), 1037.92);
  assert.equal(r2(monthlyPayment(12000, 0, 12)), 1000);
  const rows = amortize(50000, 9, 60);
  assert.equal(rows.length, 60);
  assert.ok(rows[59].balance < 0.01);
  assert.equal(byYear(rows).length, 5);
  const s = loanSummary(50000, 9, 60);
  assert.equal(Math.round(s.totalInterest), 12275);
});

test("extra payments shorten the loan and save interest", () => {
  const s = loanSummary(50000, 9, 60, 300);
  assert.ok(s.monthsWithExtra < 60);
  assert.ok(s.monthsSaved >= 12 && s.monthsSaved <= 15);
  assert.ok(s.interestSaved > 2000);
});

test("affordability compares the payment with monthly profit", () => {
  assert.equal(affordability(1000, 0, 0).verdict, "unknown");
  assert.equal(affordability(1000, 18000, 12000).verdict, "comfortable");
  assert.equal(affordability(1000, 13000, 12000.5).verdict, "short");
  assert.equal(affordability(1000, 13100, 12000).verdict, "tight");
  const short = affordability(1000, 12000, 12500, 9000);
  assert.equal(short.netAfterPayment, -1500);
  assert.equal(short.runwayMonths, 6);
});

test("goal pace: on track, behind, reached and projected finish", () => {
  const today = "2026-12-04";
  const g = normalizeGoal({ label: "Clients", target: 20, current: 0, startDate: "2026-11-04", deadline: "2027-01-03" }, today);
  assert.equal(goalProgress(recordProgress(g, 10, today), today).status, "on-track");
  assert.equal(goalProgress(recordProgress(g, 2, today), today).status, "behind");
  assert.equal(goalProgress(recordProgress(g, 18, today), today).status, "ahead");
  assert.equal(goalProgress(recordProgress(g, 25, today), today).status, "reached");
  const p = goalProgress(recordProgress(g, 10, today), today);
  assert.equal(Math.round(p.perWeekNeeded!), 2);
  const withTrend = recordProgress(recordProgress(g, 4, "2026-11-20"), 10, today);
  assert.equal(withTrend.checkins.length, 2);
  assert.ok(goalProgress(withTrend, today).projectedDate! > today);
  assert.equal(goalProgress(normalizeGoal({ target: 5, current: 1 }, today), today).status, "no-deadline");
  const fresh = normalizeGoal({ target: 10, startDate: today, deadline: "2027-03-01" }, today);
  assert.equal(goalProgress(recordProgress(fresh, 6, today), today).status, "on-track");
  assert.equal(normalizeGoal({ checkins: [{ date: "2026-01-01", value: 3 }] }).startDate, "2026-01-01");
});

test("scorecard scores only what was answered", () => {
  assert.equal(scoreAnswers({}).overall, null);
  const all3 = Object.fromEntries(SCORE_SECTIONS.flatMap((s) => s.items.map((_, i) => [`${s.key}-${i}`, 3])));
  assert.equal(scoreAnswers(all3).overall, 60);
  const mixed = { ...all3, "finance-0": 1, "finance-1": 1, "finance-2": 1 };
  const r = scoreAnswers(mixed);
  assert.equal(r.weakest?.key, "finance");
  assert.equal(r.answered, 12);
  assert.equal(scoreAnswers({ "sales-0": 5 }).sections.find((s) => s.key === "sales")?.pct, 100);
  assert.equal(scoreBand(85).label, "Thriving");
  assert.equal(scoreBand(30).tone, "red");
});

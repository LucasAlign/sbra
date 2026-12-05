import assert from "node:assert/strict";
import test from "node:test";
import { breakEven, profitAt, volumeSteps, whatIfs } from "./breakeven";
import { pointsByMonth, referralStats, topPartners } from "./referral-stats";
import { businessDay, deadlinesFor, normalizeTaxStore, toIcs } from "./tax-calendar";
import { normalizeTracking, RESOURCES, searchResources } from "./local-resources";
import { DOC_TEMPLATES, fillBlanks, findBlanks, prefill } from "./doc-templates";
import type { Referral } from "./types";

test("break-even units, revenue, target and safety margin", () => {
  const r = breakEven({ fixed: 4000, price: 100, variable: 40, targetProfit: 2000, currentUnits: 80 });
  assert.equal(r.perUnit, 60);
  assert.equal(r.marginPct, 60);
  assert.equal(r.units, 67);
  assert.equal(r.revenue, 6700);
  assert.equal(r.targetUnits, 100);
  assert.equal(r.currentProfit, 800);
  assert.equal(r.safetyPct, 16);
  assert.equal(breakEven({ fixed: 1000, price: 10, variable: 12 }).units, null);
  assert.equal(profitAt({ fixed: 100, price: 10, variable: 5 }, 20), 0);
  const w = whatIfs({ fixed: 4000, price: 100, variable: 40 });
  assert.ok(w[0].change! < 0, "raising price lowers break-even");
  assert.ok(w[3].change! > 0, "lowering price raises break-even");
  assert.deepEqual(volumeSteps(100, 130), [50, 75, 100, 125, 130, 150, 200]);
});

test("referral stats, monthly points and partners", () => {
  const now = new Date(2026, 11, 5).getTime();
  const at = (m: number) => new Date(2026, m, 10).getTime();
  const refs = [
    { id: "1", kind: "lead", giverId: "me", receiverId: "a", need: "x", status: "won", createdAt: at(11) },
    { id: "2", kind: "lead", giverId: "me", receiverId: "a", need: "x", status: "not_won", createdAt: at(10) },
    { id: "3", kind: "lead", giverId: "me", receiverId: "b", need: "x", status: "sent", createdAt: at(10) },
    { id: "4", kind: "lead", giverId: "b", receiverId: "me", need: "x", status: "sent", createdAt: at(9) }
  ] as Referral[];
  const s = referralStats(refs, "me");
  assert.equal(s.points, 70);
  assert.equal(s.given, 3);
  assert.equal(s.givenWinRate, 50);
  assert.equal(s.awaitingYou, 1);
  const months = pointsByMonth(refs, "me", 3, now);
  assert.deepEqual(months.map((m) => m.points), [0, 20, 50]);
  assert.deepEqual(topPartners(refs, "me").map((p) => p.id), ["a", "b"]);
});

test("tax deadlines move off weekends, follow the profile and migrate old ids", () => {
  assert.equal(businessDay(2026, 3, 15), "2026-03-16");
  assert.equal(businessDay(2027, 4, 15), "2027-04-15");
  const all = deadlinesFor([2027]);
  const sole = deadlinesFor([2027], { entity: "sole", employees: false });
  assert.ok(sole.length < all.length);
  assert.ok(!sole.some((d) => d.id.includes("941") || d.id.includes("pass-through")));
  assert.ok(deadlinesFor([2027], { entity: "llc" }).some((d) => d.id === "2027-pa-annual-llc"));
  assert.deepEqual(normalizeTaxStore({ done: ["s-2", "cd-1"], custom: [] }).done, ["2026-pass-through", "cd-1"]);
  const ics = toIcs([{ id: "x", date: "2027-04-15", title: "Taxes, due", detail: "" }]);
  assert.match(ics, /DTSTART;VALUE=DATE:20270415/);
  assert.match(ics, /DTEND;VALUE=DATE:20270416/);
  assert.match(ics, /SUMMARY:Taxes\\, due/);
});

test("resource search uses synonyms and needs", () => {
  const money = searchResources(RESOURCES, "money");
  assert.ok(money.length > 0 && money.every((r) => r.needs.includes("funding") || /loan|grant/i.test(r.type + r.detail)));
  assert.equal(searchResources(RESOURCES, "microloan")[0].name, "SBA Microloan");
  assert.ok(searchResources(RESOURCES, "", ["advice"]).every((r) => r.needs.includes("advice")));
  assert.equal(searchResources(RESOURCES, "zzzz").length, 0);
  assert.deepEqual(normalizeTracking({ a: { status: "applied" as const, note: "n" }, b: { status: "bogus" as never } }), { a: { status: "applied", note: "n" }, b: { status: "none", note: "" } });
});

test("template blanks are found, pre-filled and filled", () => {
  const body = DOC_TEMPLATES.find((t) => t.id === "proposal")!.body;
  const blanks = findBlanks(body);
  assert.equal(blanks[0], "CLIENT");
  assert.ok(blanks.includes("YOUR BUSINESS") && blanks.includes("CLIENT GOAL AND HOW YOU'LL HELP"));
  assert.equal(new Set(blanks).size, blanks.length);
  const pre = prefill(blanks, { business: "Acme", name: "Sam", today: "2026-12-05" });
  assert.equal(pre["YOUR BUSINESS"], "Acme");
  assert.equal(pre.DATE, "December 5, 2026");
  const out = fillBlanks("Hi [CLIENT], from [YOUR BUSINESS] [X]", { CLIENT: "Pat", "YOUR BUSINESS": " Acme " });
  assert.equal(out, "Hi Pat, from Acme [X]");
});

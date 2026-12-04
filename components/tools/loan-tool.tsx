"use client";

import { useMemo, useState } from "react";
import { addMonthsLabel, affordability, amortize, byYear, loanSummary, type LoanScenario } from "@/lib/loan";
import { money, num } from "@/lib/pricing";
import { loadTool, saveTool, TOOL_KEYS } from "@/lib/tool-storage";
import styles from "./business-tools.module.css";
import { NumberField } from "./pricing-tool";

const VERDICT = {
  comfortable: { label: "Comfortable", text: "Your monthly profit covers the payment with room to spare.", tone: "green" },
  tight: { label: "Tight", text: "You can make the payment, but there's little cushion. Lenders usually want profit of at least 1.25 times the payment.", tone: "amber" },
  short: { label: "Not covered", text: "Your monthly profit doesn't cover this payment. You'd be drawing down cash every month.", tone: "red" },
  unknown: { label: "", text: "", tone: "" }
} as const;

/** Balance over the life of the loan, with and without extra payments. */
function BalanceChart({ plain, extra }: { plain: number[]; extra?: number[] }) {
  const W = 600, H = 120;
  const max = plain[0] || 1;
  const n = plain.length;
  const path = (values: number[]) => values.map((v, i) => `${i ? "L" : "M"}${((i / Math.max(1, n - 1)) * W).toFixed(1)},${(H - (v / max) * H).toFixed(1)}`).join(" ");
  return (
    <svg className={styles.chart} viewBox={`0 0 ${W} ${H + 2}`} preserveAspectRatio="none" role="img" aria-label="Loan balance over time">
      <path d={`${path(plain)} L${W},${H} L0,${H} Z`} fill="rgba(47,143,220,0.18)" />
      <path d={path(plain)} fill="none" stroke="#2f8fdc" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      {extra && <path d={path(extra)} fill="none" stroke="#4fd18b" strokeWidth="2" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

export function LoanTool() {
  const [amount, setAmount] = useState("50000");
  const [rate, setRate] = useState("9");
  const [term, setTerm] = useState("60"); // months, as stored in saved scenarios
  const [termUnit, setTermUnit] = useState<"years" | "months">("years");
  const [extra, setExtra] = useState("");
  const [cash, setCash] = useState("");
  const [revenue, setRevenue] = useState("");
  const [expenses, setExpenses] = useState("");
  const [scenarios, setScenarios] = useState<LoanScenario[]>(() => loadTool<LoanScenario[]>(TOOL_KEYS.loan, []));
  const [name, setName] = useState("");
  const [schedule, setSchedule] = useState<"hidden" | "year" | "month">("hidden");

  const principal = num(amount);
  const months = Math.max(1, Math.round(num(term)) || 1);
  const annual = num(rate);
  const extraNum = num(extra);
  const s = useMemo(() => loanSummary(principal, annual, months, extraNum), [principal, annual, months, extraNum]);
  const rows = useMemo(() => amortize(principal, annual, months), [principal, annual, months]);
  const extraRows = useMemo(() => (extraNum > 0 ? amortize(principal, annual, months, extraNum) : undefined), [principal, annual, months, extraNum]);
  const fit = affordability(s.payment + extraNum, num(revenue), num(expenses), num(cash));
  const interestShare = s.totalRepaid > 0 ? (s.totalInterest / s.totalRepaid) * 100 : 0;
  const now = new Date();
  const termShown = termUnit === "years" ? String(Math.round((months / 12) * 100) / 100) : term;
  const bestPayment = scenarios.length > 1 ? Math.min(...scenarios.map((x) => x.payment)) : null;
  const bestInterest = scenarios.length > 1 ? Math.min(...scenarios.map((x) => x.totalInterest)) : null;

  function persist(next: LoanScenario[]) {
    setScenarios(next);
    saveTool(TOOL_KEYS.loan, next);
  }

  return (
    <div className={styles.bt}>
      <div className={styles.split}>
        <section className={styles.card} aria-label="Loan terms">
          <div className={styles.cardHead}><h4>The loan</h4></div>
          <NumberField label="How much you'd borrow" value={amount} onChange={setAmount} prefix="$" />
          <div className={styles.fields}>
            <NumberField label="Interest rate (APR)" value={rate} onChange={setRate} suffix="%" />
            <label className={styles.field}>
              <span className={styles.labelRow}>
                Term
                <span className={styles.miniToggle} role="group" aria-label="Term unit">
                  {(["years", "months"] as const).map((u) => <button key={u} type="button" aria-pressed={termUnit === u} onClick={() => setTermUnit(u)}>{u}</button>)}
                </span>
              </span>
              <span className={styles.input}>
                <input inputMode="decimal" value={termShown} aria-label={`Term in ${termUnit}`} onChange={(e) => {
                  const v = e.target.value.replace(/[^0-9.]/g, "");
                  setTerm(termUnit === "years" ? String(Math.round(num(v) * 12)) : v);
                }} />
                <span>{termUnit === "years" ? "yrs" : "mo"}</span>
              </span>
            </label>
          </div>
          <div className={styles.chips} role="group" aria-label="Common terms">
            {[12, 36, 60, 84, 120].map((m) => <button key={m} type="button" aria-pressed={months === m} onClick={() => setTerm(String(m))}>{m % 12 === 0 ? `${m / 12} yr` : `${m} mo`}</button>)}
          </div>
          <NumberField label="Extra paid each month (optional)" value={extra} onChange={setExtra} prefix="$" placeholder="0" />
        </section>

        <section className={styles.card} aria-label="Payment" aria-live="polite">
          <div className={styles.answer}>
            <small>Monthly payment</small>
            <b>{money(s.payment + extraNum, { cents: false })}</b>
            <span>{extraNum > 0 ? `${money(s.payment)} + ${money(extraNum)} extra · ` : ""}paid off {addMonthsLabel(now, s.monthsWithExtra)}</span>
          </div>
          <div className={styles.share} aria-label={`Interest is ${Math.round(interestShare)}% of what you repay`}>
            <span style={{ width: `${100 - interestShare}%` }} />
            <span style={{ width: `${interestShare}%` }} />
          </div>
          <dl className={styles.facts}>
            <div><dt><i className={styles.key} data-c="blue" />Borrowed</dt><dd>{money(principal)}</dd></div>
            <div><dt><i className={styles.key} data-c="red" />Interest</dt><dd>{money(s.totalInterest)}</dd></div>
            <div><dt>Total you repay</dt><dd>{money(s.totalRepaid)}</dd></div>
          </dl>
          {extraNum > 0 && s.monthsSaved > 0 && (
            <p className={styles.good}>Paying {money(extraNum)} extra finishes <b>{s.monthsSaved} months sooner</b> and saves <b>{money(s.interestSaved)}</b> in interest.</p>
          )}
        </section>
      </div>

      {principal > 0 && rows.length > 1 && (
        <section className={styles.card} aria-label="Balance over time">
          <div className={styles.cardHead}>
            <h4>Balance over time</h4>
            {extraRows && <span className={styles.legend}><i data-c="blue" /> As scheduled <i data-c="green" /> With extra</span>}
          </div>
          <BalanceChart plain={[principal, ...rows.map((r) => r.balance)]} extra={extraRows ? [principal, ...extraRows.map((r) => r.balance)] : undefined} />
          <div className={styles.axis}><span>Today</span><span>{addMonthsLabel(now, Math.round(rows.length / 2))}</span><span>{addMonthsLabel(now, rows.length)}</span></div>
          <div className={styles.actions}>
            <div className={styles.segment} role="group" aria-label="Payment schedule">
              {(["hidden", "year", "month"] as const).map((v) => <button key={v} type="button" aria-pressed={schedule === v} onClick={() => setSchedule(v)}>{v === "hidden" ? "Hide schedule" : v === "year" ? "By year" : "By month"}</button>)}
            </div>
          </div>
          {schedule !== "hidden" && (
            <div className={styles.scroll}>
              <table className={styles.table}>
                <thead><tr><th>{schedule === "year" ? "Year" : "Month"}</th><th>Paid</th><th>Principal</th><th>Interest</th><th>Balance</th></tr></thead>
                <tbody>
                  {(schedule === "year" ? byYear(extraRows ?? rows) : extraRows ?? rows).map((r) => (
                    <tr key={r.period} className={styles.plainRow}><td>{r.period}</td><td>{money(r.payment)}</td><td>{money(r.principal)}</td><td>{money(r.interest)}</td><td>{money(r.balance)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <section className={styles.card} aria-label="Can the business afford it?">
        <div className={styles.cardHead}><h4>Can the business afford it?</h4></div>
        <div className={styles.fields3}>
          <NumberField label="Monthly revenue" value={revenue} onChange={setRevenue} prefix="$" placeholder="18000" />
          <NumberField label="Monthly expenses" value={expenses} onChange={setExpenses} prefix="$" placeholder="12000" />
          <NumberField label="Cash in the bank" value={cash} onChange={setCash} prefix="$" placeholder="optional" />
        </div>
        {fit.verdict === "unknown" ? (
          <p className={styles.hint}>Add your average monthly revenue and expenses (before this loan) to see if the payment fits.</p>
        ) : (
          <div className={styles.verdict} data-tone={VERDICT[fit.verdict].tone}>
            <b>{VERDICT[fit.verdict].label}</b>
            <span>{VERDICT[fit.verdict].text}</span>
            <dl className={styles.facts}>
              <div><dt>Left each month after the payment</dt><dd>{money(fit.netAfterPayment)}</dd></div>
              {fit.coverage !== null && <div><dt>Profit covers the payment</dt><dd>{fit.coverage > 0 ? `${fit.coverage.toFixed(2)}×` : "—"}</dd></div>}
              {fit.runwayMonths !== null && <div><dt>Cash would last</dt><dd>{num(cash) > 0 ? `${fit.runwayMonths} months` : "Add cash in the bank"}</dd></div>}
            </dl>
          </div>
        )}
      </section>

      <section className={styles.card} aria-label="Compare loan offers">
        <div className={styles.cardHead}><h4>Compare offers{scenarios.length ? ` · ${scenarios.length}` : ""}</h4></div>
        <form className={styles.actions} onSubmit={(e) => {
          e.preventDefault();
          persist([...scenarios, { id: `s-${Date.now()}`, name: name.trim() || `${money(principal)} at ${annual}%`, amount, rate, term: String(months), payment: s.payment, totalInterest: s.totalInterest }]);
          setName("");
        }}>
          <label className={`${styles.search} ${styles.grow}`}><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name this offer, e.g. Bank A, 5 years" aria-label="Offer name" /></label>
          <button type="submit" className={styles.primary} disabled={!(principal > 0)}>Save to compare</button>
        </form>
        {scenarios.length > 0 ? (
          <ul className={styles.rows}>
            {scenarios.map((x) => (
              <li key={x.id}>
                <div className={styles.row}>
                  <button type="button" className={styles.rowLink} onClick={() => { setAmount(x.amount); setRate(x.rate); setTerm(x.term); }} aria-label={`Load ${x.name}`}>
                    <span className={styles.rowMain}>
                      <b>{x.name}</b>
                      <small>{money(num(x.amount))} · {num(x.rate)}% · {num(x.term) % 12 === 0 ? `${num(x.term) / 12} years` : `${x.term} months`}</small>
                    </span>
                  </button>
                  <span className={styles.rowEnd}>
                    <b>{money(x.payment)}/mo {x.payment === bestPayment && <em className={styles.best}>Lowest</em>}</b>
                    <small className={styles.hint}>{money(x.totalInterest)} interest {x.totalInterest === bestInterest && <em className={styles.best}>Cheapest</em>}</small>
                  </span>
                  <button type="button" className={styles.iconBtn} aria-label={`Delete ${x.name}`} onClick={() => persist(scenarios.filter((y) => y.id !== x.id))}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.hint}>Got more than one offer? Save each one to see which has the lowest payment and the least interest.</p>
        )}
      </section>
    </div>
  );
}

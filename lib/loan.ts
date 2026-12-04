// Loan math for the Loan & Cash-Flow Estimator.

export type LoanRow = { period: number; payment: number; principal: number; interest: number; balance: number };
export type LoanScenario = { id: string; name: string; amount: string; rate: string; term: string; payment: number; totalInterest: number };

/** Fixed monthly payment for an amortizing loan. `months` is rounded and at least 1. */
export function monthlyPayment(principal: number, annualRate: number, months: number) {
  const n = Math.max(1, Math.round(months));
  const r = annualRate / 100 / 12;
  if (principal <= 0) return 0;
  return r > 0 ? (principal * r) / (1 - Math.pow(1 + r, -n)) : principal / n;
}

/** Month-by-month schedule. An optional extra payment goes straight to principal and ends the loan early. */
export function amortize(principal: number, annualRate: number, months: number, extra = 0): LoanRow[] {
  const n = Math.max(1, Math.round(months));
  const r = annualRate / 100 / 12;
  const base = monthlyPayment(principal, annualRate, n);
  const rows: LoanRow[] = [];
  let balance = principal;
  for (let m = 1; m <= n && balance > 0.005; m++) {
    const interest = balance * r;
    const principalPaid = Math.min(base - interest + Math.max(0, extra), balance);
    balance = Math.max(0, balance - principalPaid);
    rows.push({ period: m, payment: principalPaid + interest, principal: principalPaid, interest, balance });
  }
  return rows;
}

export function byYear(rows: LoanRow[]): LoanRow[] {
  const years: LoanRow[] = [];
  for (let y = 0; y * 12 < rows.length; y++) {
    const slice = rows.slice(y * 12, y * 12 + 12);
    years.push({
      period: y + 1,
      payment: slice.reduce((s, r) => s + r.payment, 0),
      principal: slice.reduce((s, r) => s + r.principal, 0),
      interest: slice.reduce((s, r) => s + r.interest, 0),
      balance: slice[slice.length - 1].balance
    });
  }
  return years;
}

export function loanSummary(principal: number, annualRate: number, months: number, extra = 0) {
  const payment = monthlyPayment(principal, annualRate, months);
  const plain = amortize(principal, annualRate, months);
  const totalInterest = plain.reduce((s, r) => s + r.interest, 0);
  const withExtra = extra > 0 ? amortize(principal, annualRate, months, extra) : plain;
  const extraInterest = withExtra.reduce((s, r) => s + r.interest, 0);
  return {
    payment,
    totalInterest,
    totalRepaid: principal + totalInterest,
    months: plain.length,
    monthsWithExtra: withExtra.length,
    monthsSaved: plain.length - withExtra.length,
    interestSaved: totalInterest - extraInterest
  };
}

export type Affordability = {
  netAfterPayment: number;
  /** Profit before the loan divided by the payment. Lenders usually want 1.25 or more. */
  coverage: number | null;
  runwayMonths: number | null;
  verdict: "comfortable" | "tight" | "short" | "unknown";
};

/** Whether the business can carry the payment from its monthly profit. */
export function affordability(payment: number, revenue: number, expenses: number, cash = 0): Affordability {
  if (!(revenue > 0 || expenses > 0)) return { netAfterPayment: 0, coverage: null, runwayMonths: null, verdict: "unknown" };
  const profit = revenue - expenses;
  const net = profit - payment;
  const coverage = payment > 0 ? profit / payment : null;
  const runwayMonths = net < 0 ? (cash > 0 ? Math.floor(cash / -net) : 0) : null;
  const verdict = net < 0 ? "short" : coverage !== null && coverage < 1.25 ? "tight" : "comfortable";
  return { netAfterPayment: net, coverage, runwayMonths, verdict };
}

export function addMonthsLabel(from: Date, months: number) {
  const d = new Date(from.getFullYear(), from.getMonth() + months, 1);
  return d.toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

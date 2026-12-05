"use client";

import { useState } from "react";
import { breakEven, profitAt, volumeSteps, whatIfs, type BreakEvenInput } from "@/lib/breakeven";
import { money, num } from "@/lib/pricing";
import { loadTool, saveTool, TOOL_KEYS } from "@/lib/tool-storage";
import type { Business } from "@/lib/types";
import { NumberField } from "./pricing-tool";
import styles from "./business-tools.module.css";

type Saved = { fixed: string; price: string; variable: string; target: string; current: string; itemized?: boolean; items?: Record<string, string> };
const ITEMS = ["Rent", "Payroll", "Insurance", "Software & phone", "Loan payments", "Other"];
const DEFAULTS: Saved = { fixed: "4000", price: "100", variable: "40", target: "", current: "" };

function Chart({ input, units, current }: { input: BreakEvenInput; units: number; current: number | null }) {
  const W = 600, H = 170, P = 6;
  const maxU = Math.max(units * 2, (current ?? 0) * 1.2, 1);
  const maxY = Math.max(maxU * input.price, input.fixed + maxU * input.variable, 1);
  const x = (u: number) => P + (u / maxU) * (W - 2 * P);
  const y = (v: number) => H - P - (v / maxY) * (H - 2 * P);
  const beX = x(units), beY = y(units * input.price);
  return (
    <svg className={styles.chart} data-tall viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Sales and costs cross at ${units} sales a month`}>
      <polygon points={`${x(0)},${y(input.fixed)} ${beX},${beY} ${x(0)},${y(0)}`} fill="rgba(239,81,87,0.12)" />
      <polygon points={`${beX},${beY} ${x(maxU)},${y(maxU * input.price)} ${x(maxU)},${y(input.fixed + maxU * input.variable)}`} fill="rgba(79,209,139,0.14)" />
      <line x1={x(0)} y1={y(input.fixed)} x2={x(maxU)} y2={y(input.fixed + maxU * input.variable)} stroke="#ef5157" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <line x1={x(0)} y1={y(0)} x2={x(maxU)} y2={y(maxU * input.price)} stroke="#2f8fdc" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <line x1={beX} x2={beX} y1={P} y2={H - P} stroke="rgba(255,255,255,0.35)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
      {current !== null && <line x1={x(current)} x2={x(current)} y1={P} y2={H - P} stroke="#f7d744" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

export function BreakEvenTool({ currentBusiness }: { currentBusiness?: Business }) {
  const [v, setV] = useState<Saved>(() => ({ ...DEFAULTS, ...loadTool<Partial<Saved>>(TOOL_KEYS.breakeven, {}) }));
  const set = (patch: Partial<Saved>) => {
    const next = { ...v, ...patch };
    if (next.itemized) next.fixed = String(ITEMS.reduce((s, k) => s + num(next.items?.[k] ?? ""), 0));
    setV(next);
    saveTool(TOOL_KEYS.breakeven, next);
  };

  const input: BreakEvenInput = { fixed: num(v.fixed), price: num(v.price), variable: num(v.variable), targetProfit: num(v.target), currentUnits: num(v.current) };
  const r = breakEven(input);
  const current = input.currentUnits ? input.currentUnits : null;
  const moves = whatIfs(input);
  const today = new Date().toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
  const above = r.safetyPct !== null && r.safetyPct >= 0;

  return (
    <div className={styles.bt}>
      <div className={styles.split}>
        <section className={`${styles.card} no-print`} aria-label="Your numbers">
          <div className={styles.cardHead}>
            <h4>Your numbers</h4>
            <button type="button" className={styles.link} onClick={() => set({ itemized: !v.itemized, items: v.items ?? { Other: v.fixed } })}>
              {v.itemized ? "Enter one total" : "Add up fixed costs"}
            </button>
          </div>
          {v.itemized ? (
            <div className={styles.builder}>
              {ITEMS.map((k) => (
                <NumberField key={k} label={k} value={v.items?.[k] ?? ""} onChange={(val) => set({ items: { ...v.items, [k]: val } })} prefix="$" placeholder="0" />
              ))}
              <p className={`${styles.hint} ${styles.full}`}>Fixed costs a month: <b className={styles.strong}>{money(input.fixed)}</b></p>
            </div>
          ) : (
            <NumberField label="Fixed costs a month" value={v.fixed} onChange={(val) => set({ fixed: val })} prefix="$" placeholder="rent, payroll, insurance" />
          )}
          <div className={styles.fields}>
            <NumberField label="Price per sale" value={v.price} onChange={(val) => set({ price: val })} prefix="$" />
            <NumberField label="Cost per sale" value={v.variable} onChange={(val) => set({ variable: val })} prefix="$" placeholder="materials, fees" />
            <NumberField label="Sales a month now (optional)" value={v.current} onChange={(val) => set({ current: val })} placeholder="e.g. 80" />
            <NumberField label="Profit goal a month (optional)" value={v.target} onChange={(val) => set({ target: val })} prefix="$" />
          </div>
        </section>

        <section className={`${styles.card} ${styles.onePager} tool-print`} id="breakeven-print" aria-live="polite" aria-label="Break-even result">
          <div className={styles.printOnly}>
            <h3>Break-even one-pager</h3>
            <p>{currentBusiness?.name || "Your business"} · {today}</p>
            <p>Fixed costs {money(input.fixed)}/mo · price {money(input.price, { cents: true })} · cost per sale {money(input.variable, { cents: true })}</p>
          </div>
          <div className={styles.answer} data-tone={r.units === null ? "red" : undefined}>
            <small>Break even at</small>
            <b>{r.units === null ? "—" : `${r.units.toLocaleString()} sales`}</b>
            <span>
              {r.units === null
                ? `Each sale loses ${money(-r.perUnit, { cents: true })}. Raise the price above ${money(input.variable, { cents: true })} first.`
                : `a month · about ${Math.ceil(r.units / 4.33)} a week · ${money(r.revenue!)} in sales`}
            </span>
          </div>
          <dl className={styles.facts}>
            <div><dt>Profit per sale</dt><dd>{money(r.perUnit, { cents: true })}</dd></div>
            <div><dt>Margin per sale</dt><dd>{input.price > 0 ? `${Math.round(r.marginPct)}%` : "—"}</dd></div>
            {r.targetUnits !== null && <div><dt>Sales for {money(input.targetProfit!)} profit</dt><dd>{r.targetUnits.toLocaleString()} a month</dd></div>}
            {r.currentProfit !== null && <div><dt>Profit at {current} sales</dt><dd className={r.currentProfit < 0 ? styles.neg : styles.pos}>{r.currentProfit < 0 ? `−${money(-r.currentProfit)}` : money(r.currentProfit)}</dd></div>}
          </dl>
          {r.safetyPct !== null && (
            <div className={styles.verdict} data-tone={above ? (r.safetyPct >= 20 ? "green" : "amber") : "red"}>
              <b>{above ? `${r.safetyPct}% above break-even` : `${-r.safetyPct}% short of break-even`}</b>
              <span>{above ? `Sales could drop by ${current! - r.units!} a month before you lose money.` : `You need ${r.units! - current!} more sales a month to cover your costs.`}</span>
            </div>
          )}
        </section>
      </div>

      {r.units !== null && (
        <>
          <section className={`${styles.card} ${styles.onePager} tool-print`} aria-label="Sales and costs chart">
            <div className={styles.cardHead}>
              <h4>Where you start making money</h4>
              <span className={styles.chartKey}><span><i data-c="blue" />Sales</span><span><i data-c="red" />Costs</span>{current !== null && <span><i data-c="yellow" />Now</span>}</span>
            </div>
            <Chart input={input} units={r.units} current={current} />
            <div className={styles.axis}><span>0 sales</span><span>{r.units} (break-even)</span><span>{Math.round(Math.max(r.units * 2, (current ?? 0) * 1.2))}</span></div>
          </section>

          <div className={styles.split}>
            <section className={`${styles.card} no-print`} aria-label="What if">
              <div className={styles.cardHead}><h4>What if you…</h4></div>
              <ul className={styles.rows}>
                {moves.map((m) => (
                  <li key={m.label}>
                    <div className={styles.row}>
                      <span className={styles.rowMain}><b>{m.label}</b><small>{m.units === null ? "Every sale would lose money" : `Break even at ${m.units.toLocaleString()} sales`}</small></span>
                      {m.change !== null && <span className={styles.status} data-tone={m.change < 0 ? "green" : m.change > 0 ? "red" : undefined}>{m.change === 0 ? "No change" : `${m.change > 0 ? "+" : "−"}${Math.abs(m.change)} sales`}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className={`${styles.card} ${styles.onePager} tool-print`} aria-label="Profit at different volumes">
              <div className={styles.cardHead}><h4>Profit at different volumes</h4></div>
              <table className={styles.table}>
                <thead><tr><th>Sales / mo</th><th>Revenue</th><th>Costs</th><th>Profit</th></tr></thead>
                <tbody>
                  {volumeSteps(r.units, current).map((u) => {
                    const p = profitAt(input, u);
                    return (
                      <tr key={u} className={styles.plainRow} data-active={u === r.units || u === current || undefined}>
                        <td>{u.toLocaleString()}{u === r.units ? " · break-even" : u === current ? " · now" : ""}</td>
                        <td>{money(u * input.price)}</td>
                        <td>{money(input.fixed + u * input.variable)}</td>
                        <td className={p < 0 ? styles.neg : styles.pos}>{p < 0 ? `−${money(-p)}` : money(p)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </div>
        </>
      )}

      <div className={`${styles.actions} no-print`}>
        <p className={`${styles.hint} ${styles.grow}`}>Fixed costs stay the same each month. Cost per sale goes up with every sale. Your numbers are saved on this device.</p>
        <button type="button" className={styles.ghost} onClick={() => set({ ...DEFAULTS, itemized: false, items: undefined })}>Reset</button>
        <button type="button" className={styles.primary} onClick={() => window.print()}>Print one-pager</button>
      </div>
    </div>
  );
}

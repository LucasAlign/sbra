"use client";

import { useState } from "react";
import { breakEvenUnits, costFromParts, friendlyPrices, MARGIN_PRESETS, marginForPrice, markupFor, money, num, priceForMargin } from "@/lib/pricing";
import { loadTool, saveTool, TOOL_KEYS } from "@/lib/tool-storage";
import styles from "./business-tools.module.css";

type PricedProduct = { id: string; name: string; cost: string; margin: string; price: number; profit: number; markup: number };
type Mode = "set" | "check";

export function NumberField({ label, value, onChange, prefix, suffix, placeholder, disabled, className }: {
  label: string; value: string; onChange: (v: string) => void; prefix?: string; suffix?: string; placeholder?: string; disabled?: boolean; className?: string;
}) {
  return (
    <label className={`${styles.field} ${className ?? ""}`}>
      {label}
      <span className={styles.input}>
        {prefix && <span>{prefix}</span>}
        <input inputMode="decimal" value={value} placeholder={placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ""))} />
        {suffix && <span>{suffix}</span>}
      </span>
    </label>
  );
}

const pct = (n: number) => `${Math.round(n)}%`;

export function PricingTool() {
  const [mode, setMode] = useState<Mode>("set");
  const [cost, setCost] = useState("40");
  const [margin, setMargin] = useState("45");
  const [checkPrice, setCheckPrice] = useState("75");
  const [fixed, setFixed] = useState("");
  const [building, setBuilding] = useState(false);
  const [parts, setParts] = useState({ materials: "", hours: "", hourlyRate: "", other: "" });
  const [name, setName] = useState("");
  const [products, setProducts] = useState<PricedProduct[]>(() => loadTool<PricedProduct[]>(TOOL_KEYS.pricing, []));

  const builtCost = costFromParts({ materials: num(parts.materials), hours: num(parts.hours), hourlyRate: num(parts.hourlyRate), other: num(parts.other) });
  const unitCost = building ? builtCost : num(cost);
  const marginNum = Math.min(num(margin), 95);
  const exactPrice = mode === "set" ? priceForMargin(unitCost, marginNum) : num(checkPrice);
  const price = exactPrice;
  const profit = price - unitCost;
  const realMargin = marginForPrice(unitCost, price);
  const markup = markupFor(unitCost, price);
  const fixedNum = num(fixed);
  const units = breakEvenUnits(fixedNum, profit);
  const tidy = mode === "set" ? friendlyPrices(exactPrice) : [];
  const losing = price > 0 && profit < 0;

  function persist(next: PricedProduct[]) {
    setProducts(next);
    saveTool(TOOL_KEYS.pricing, next);
  }
  function save() {
    persist([{ id: `p-${Date.now()}`, name: name.trim() || `Product ${products.length + 1}`, cost: String(Math.round(unitCost * 100) / 100), margin: String(Math.round(realMargin * 10) / 10), price, profit, markup }, ...products]);
    setName("");
  }
  function load(p: PricedProduct) {
    setBuilding(false);
    setCost(p.cost);
    setMode("set");
    setMargin(p.margin);
    setName(p.name);
  }

  return (
    <div className={styles.bt}>
      <div className={styles.segment} role="tablist" aria-label="What do you want to do?">
        <button type="button" role="tab" aria-selected={mode === "set"} onClick={() => setMode("set")}>Find my price</button>
        <button type="button" role="tab" aria-selected={mode === "check"} onClick={() => { setCheckPrice(String(Math.round(price * 100) / 100)); setMode("check"); }}>Check a price I charge</button>
      </div>

      <div className={styles.split}>
        <section className={styles.card} aria-label="Your numbers">
          <div className={styles.cardHead}>
            <h4>What it costs you</h4>
            <button type="button" className={styles.link} onClick={() => { if (!building && !builtCost) setParts((p) => ({ ...p, materials: cost })); setBuilding((v) => !v); }}>
              {building ? "Enter one number" : "Build it up from parts"}
            </button>
          </div>
          {building ? (
            <div className={styles.builder}>
              <NumberField label="Materials / supplies" value={parts.materials} onChange={(v) => setParts({ ...parts, materials: v })} prefix="$" placeholder="0" />
              <NumberField label="Other costs" value={parts.other} onChange={(v) => setParts({ ...parts, other: v })} prefix="$" placeholder="fees, travel" />
              <NumberField label="Labor hours" value={parts.hours} onChange={(v) => setParts({ ...parts, hours: v })} suffix="hrs" placeholder="0" />
              <NumberField label="Your hourly cost" value={parts.hourlyRate} onChange={(v) => setParts({ ...parts, hourlyRate: v })} prefix="$" suffix="/hr" placeholder="0" />
              <p className={`${styles.hint} ${styles.full}`}>Cost per unit or job: <b>{money(builtCost)}</b></p>
            </div>
          ) : (
            <NumberField label="Cost per unit or job" value={cost} onChange={setCost} prefix="$" />
          )}

          {mode === "set" ? (
            <div className={styles.fields}>
              <NumberField label="Profit margin you want" value={margin} onChange={setMargin} suffix="%" className={styles.full} />
              <div className={`${styles.chips} ${styles.full}`} role="group" aria-label="Common margins">
                {MARGIN_PRESETS.map((m) => (
                  <button key={m} type="button" aria-pressed={marginNum === m} onClick={() => setMargin(String(m))}>{m}%</button>
                ))}
              </div>
            </div>
          ) : (
            <NumberField label="The price you charge" value={checkPrice} onChange={setCheckPrice} prefix="$" />
          )}
          <NumberField label="Fixed costs per month (optional)" value={fixed} onChange={setFixed} prefix="$" placeholder="rent, insurance, software" />
        </section>

        <section className={styles.card} aria-live="polite" aria-label="Result">
          <div className={styles.answer} data-tone={losing ? "red" : mode === "check" ? "green" : undefined}>
            <small>{mode === "set" ? "Charge" : "Your margin"}</small>
            <b>{mode === "set" ? money(price, { cents: price < 1000 }) : price > 0 ? pct(realMargin) : "—"}</b>
            <span>
              {losing ? `You lose ${money(-profit)} on every sale.` : mode === "set" ? `${money(profit)} profit on each sale` : `${money(profit)} profit on each ${money(price)} sale`}
            </span>
          </div>

          {tidy.length > 0 && (
            <div className={styles.stack}>
              <span className={styles.label}>Rounded prices</span>
              <div className={styles.friendly}>
                {tidy.map((p) => (
                  <button key={p} type="button" onClick={() => { setCheckPrice(String(p)); setMode("check"); }} title="Check this price">
                    <b>{money(p, { cents: p % 1 !== 0 })}</b>
                    <small>{pct(marginForPrice(unitCost, p))} margin</small>
                  </button>
                ))}
              </div>
            </div>
          )}

          <dl className={styles.facts}>
            <div><dt>Profit per sale</dt><dd>{money(profit)}</dd></div>
            <div><dt>Margin (share of price)</dt><dd>{price > 0 ? pct(realMargin) : "—"}</dd></div>
            <div><dt>Markup (share of cost)</dt><dd>{unitCost > 0 ? pct(markup) : "—"}</dd></div>
            {fixedNum > 0 && <div><dt>Sales a month to break even</dt><dd>{units ? units.toLocaleString() : "—"}</dd></div>}
            {fixedNum > 0 && units > 0 && <div><dt>Revenue to break even</dt><dd>{money(units * price)}</dd></div>}
          </dl>
          {losing && <p className={styles.warn} data-tone="red">This price is below what it costs you. Raise the price or cut the cost.</p>}
          {!losing && mode === "check" && price > 0 && realMargin < 20 && <p className={styles.warn}>A margin under 20% leaves little room for slow months. Most service businesses aim for 40 to 60%.</p>}
        </section>
      </div>

      {unitCost > 0 && (
        <section className={styles.card} aria-label="Price at other margins">
          <div className={styles.cardHead}><h4>Price at other margins</h4><span className={styles.hint}>Tap a row to use it</span></div>
          <table className={styles.table}>
            <thead><tr><th>Margin</th><th>Price</th><th>Profit</th><th>Markup</th></tr></thead>
            <tbody>
              {[20, 30, 40, 50, 60, 70].map((m) => {
                const p = priceForMargin(unitCost, m);
                return (
                  <tr key={m} data-active={(mode === "set" && marginNum === m) || undefined} onClick={() => { setMode("set"); setMargin(String(m)); }}>
                    <td>{m}%</td><td>{money(p)}</td><td>{money(p - unitCost)}</td><td>{pct(markupFor(unitCost, p))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      <section className={styles.card} aria-label="Saved prices">
        <div className={styles.cardHead}><h4>Your price list{products.length ? ` · ${products.length}` : ""}</h4></div>
        <form className={styles.actions} onSubmit={(e) => { e.preventDefault(); if (price > 0) save(); }}>
          <label className={`${styles.search} ${styles.grow}`}>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name this product or service, e.g. Standard package" aria-label="Product name" />
          </label>
          <button type="submit" className={styles.primary} disabled={!(price > 0)}>Save {money(price)}</button>
        </form>
        {products.length > 0 ? (
          <ul className={styles.rows}>
            {products.map((p) => (
              <li key={p.id}>
                <div className={styles.row} role="group">
                  <button type="button" className={styles.rowLink} onClick={() => load(p)} aria-label={`Load ${p.name}`}>
                    <span className={styles.rowMain}><b>{p.name}</b><small>Costs {money(num(p.cost))} · {pct(num(p.margin))} margin · {pct(p.markup)} markup</small></span>
                  </button>
                  <span className={styles.rowEnd}><b>{money(p.price)}</b><small className={styles.hint}>{money(p.profit)} profit</small></span>
                  <button type="button" className={styles.iconBtn} aria-label={`Delete ${p.name}`} onClick={() => persist(products.filter((x) => x.id !== p.id))}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.hint}>Save the prices you settle on to keep a simple price list on this device.</p>
        )}
      </section>
    </div>
  );
}

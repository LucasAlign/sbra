// Pricing math for the Pricing & Margin Calculator. Kept separate so it can be tested.

export const num = (value: string | number | undefined | null) => {
  const n = typeof value === "number" ? value : parseFloat(String(value ?? "").replace(/[$,%\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/** Price that leaves `margin` percent of the price as profit. A 100% margin is impossible, so it is capped. */
export function priceForMargin(cost: number, margin: number) {
  const m = Math.min(Math.max(margin, 0), 95);
  return m > 0 ? cost / (1 - m / 100) : cost;
}

/** Profit as a share of the price. */
export function marginForPrice(cost: number, price: number) {
  return price > 0 ? ((price - cost) / price) * 100 : 0;
}

/** Profit as a share of the cost. */
export function markupFor(cost: number, price: number) {
  return cost > 0 ? ((price - cost) / cost) * 100 : 0;
}

/** Units a month needed to cover fixed costs. Zero when every sale loses money. */
export function breakEvenUnits(fixed: number, profitPerUnit: number) {
  return profitPerUnit > 0 && fixed > 0 ? Math.ceil(fixed / profitPerUnit) : 0;
}

/** Cost of one unit or job, built up from its parts. */
export function costFromParts(parts: { materials?: number; hours?: number; hourlyRate?: number; other?: number }) {
  return (parts.materials ?? 0) + (parts.hours ?? 0) * (parts.hourlyRate ?? 0) + (parts.other ?? 0);
}

/** Tidy prices at or just above the exact one, so rounding never drops below the target margin. */
export function friendlyPrices(price: number): number[] {
  if (!(price > 0)) return [];
  const cents = (n: number) => Math.round(n * 100) / 100;
  const whole = Math.ceil(price - 1e-9);
  const out = new Set<number>();
  if (price < 10) {
    out.add(cents(Math.ceil(price * 4 - 1e-9) / 4));
    out.add(whole);
  } else {
    if (whole - 0.01 >= price) out.add(cents(whole - 0.01));
    out.add(whole);
    out.add(Math.ceil(price / 5 - 1e-9) * 5);
    if (price >= 100) out.add(Math.ceil(price / 10 - 1e-9) * 10);
  }
  return [...out].filter((p) => p >= price - 1e-9).sort((a, b) => a - b).slice(0, 3);
}

export const MARGIN_PRESETS = [30, 40, 50, 60];

export function money(n: number, opts: { cents?: boolean } = {}) {
  if (!Number.isFinite(n)) return "$0";
  const sign = n < 0 ? "−" : "";
  const abs = Math.abs(n);
  const showCents = opts.cents ?? (abs < 1000 && Math.round(abs * 100) % 100 !== 0);
  return `${sign}$${abs.toLocaleString("en-US", { minimumFractionDigits: showCents ? 2 : 0, maximumFractionDigits: showCents ? 2 : 0 })}`;
}

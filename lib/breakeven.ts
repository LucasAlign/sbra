// Break-even math for the Break-even One-Pager.

export type BreakEvenInput = { fixed: number; price: number; variable: number; targetProfit?: number; currentUnits?: number };

export type BreakEvenResult = {
  /** Profit on each unit before fixed costs (price − variable cost). */
  perUnit: number;
  /** perUnit as a share of price, 0 to 100. */
  marginPct: number;
  /** Units a month to cover fixed costs. Null when each sale loses money. */
  units: number | null;
  revenue: number | null;
  /** Units a month to cover fixed costs and the target profit. */
  targetUnits: number | null;
  /** Profit at the current volume, when one is given. */
  currentProfit: number | null;
  /** How far current sales could fall before a loss, as a share of current units. Negative when below break-even. */
  safetyPct: number | null;
};

export const profitAt = (i: BreakEvenInput, units: number) => units * (i.price - i.variable) - i.fixed;

export function breakEven(i: BreakEvenInput): BreakEvenResult {
  const perUnit = i.price - i.variable;
  const marginPct = i.price > 0 ? (perUnit / i.price) * 100 : 0;
  const ok = perUnit > 0;
  const units = ok ? Math.ceil(Math.max(0, i.fixed) / perUnit) : null;
  const target = i.targetProfit && i.targetProfit > 0 ? i.targetProfit : 0;
  const targetUnits = ok && target ? Math.ceil((Math.max(0, i.fixed) + target) / perUnit) : null;
  const cur = i.currentUnits && i.currentUnits > 0 ? i.currentUnits : null;
  return {
    perUnit,
    marginPct,
    units,
    revenue: units === null ? null : units * i.price,
    targetUnits,
    currentProfit: cur === null ? null : profitAt(i, cur),
    safetyPct: cur !== null && units !== null ? Math.round(((cur - units) / cur) * 100) : null
  };
}

export type WhatIf = { label: string; input: BreakEvenInput };

/** A few common moves and how each changes the break-even point. */
export function whatIfs(i: BreakEvenInput): Array<WhatIf & { units: number | null; change: number | null }> {
  const base = breakEven(i).units;
  const moves: WhatIf[] = [
    { label: "Raise price 10%", input: { ...i, price: i.price * 1.1 } },
    { label: "Cut unit cost 10%", input: { ...i, variable: i.variable * 0.9 } },
    { label: "Cut fixed costs 10%", input: { ...i, fixed: i.fixed * 0.9 } },
    { label: "Lower price 10%", input: { ...i, price: i.price * 0.9 } }
  ];
  return moves.map((m) => {
    const units = breakEven(m.input).units;
    return { ...m, units, change: units !== null && base !== null ? units - base : null };
  });
}

/** Volumes for the profit table: around break-even, plus the current volume. */
export function volumeSteps(units: number, current?: number | null) {
  const steps = new Set([0.5, 0.75, 1, 1.25, 1.5, 2].map((m) => Math.max(0, Math.round(units * m))));
  if (current && current > 0) steps.add(Math.round(current));
  return [...steps].sort((a, b) => a - b);
}

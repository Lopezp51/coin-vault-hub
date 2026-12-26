import type { Cents, ResolvedCurrency, ResolvedLanguage } from "../types";

export function toCents(value: unknown): Cents {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return 0;
    return Math.round(value * 100);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    // Strip currency symbols and spaces, keep digits, dot, comma, minus
    const cleaned = trimmed.replace(/[^\d.,-]/g, "");
    if (!cleaned || cleaned === "-") return 0;

    let normalized = cleaned;
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");

    if (lastComma > lastDot) {
      // Brazilian/European style: 1.250,90 -> 1250.90
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else if (lastDot > lastComma && lastComma !== -1) {
      // US style with thousands comma: 1,250.90 -> 1250.90
      normalized = cleaned.replace(/,/g, "");
    } else if (lastComma !== -1 && lastDot === -1) {
      normalized = cleaned.replace(",", ".");
    }

    const parsed = Number(normalized);
    if (!Number.isFinite(parsed)) return 0;
    return Math.round(parsed * 100);
  }
  return 0;
}

export function fromCents(cents: Cents): number {
  if (!Number.isFinite(cents)) return 0;
  return Math.round(cents) / 100;
}

export function sumCents(values: readonly Cents[]): Cents {
  let total = 0;
  for (const v of values) {
    total += Math.round(v);
  }
  return total;
}

/**
 * Splits a total amount in integer cents across N installments.
 * Follows the standard Brazilian credit card rule: any indivisible cent
 * remainder is added to the first installments so the sum is exact.
 */
export function splitCentsEqually(totalCents: Cents, parts: number): Cents[] {
  const count = Math.floor(parts);
  if (count <= 0) return [];
  const sign = totalCents < 0 ? -1 : 1;
  const absTotal = Math.abs(Math.round(totalCents));
  const base = Math.floor(absTotal / count);
  const remainder = absTotal - base * count;

  const result: Cents[] = [];
  for (let i = 0; i < count; i++) {
    const extra = i < remainder ? 1 : 0;
    result.push(sign * (base + extra));
  }
  return result;
}

/**
 * Allocates integer cents proportionally using the largest-remainder method
 * so the sum of shares always equals totalCents with zero rounding drift.
 */
export function allocateCentsByWeights(
  totalCents: Cents,
  weights: Record<string, number>
): Record<string, Cents> {
  const entries = Object.entries(weights).filter(
    ([, w]) => Number.isFinite(w) && w > 0
  );
  if (entries.length === 0) return {};

  const totalWeight = entries.reduce((acc, [, w]) => acc + w, 0);
  if (totalWeight <= 0) return {};

  const sign = totalCents < 0 ? -1 : 1;
  const absTotal = Math.abs(Math.round(totalCents));

  const shares = entries.map(([key, weight], index) => {
    const exact = (absTotal * weight) / totalWeight;
    const floored = Math.floor(exact);
    return {
      key,
      index,
      floored,
      fraction: exact - floored,
    };
  });

  let remainder = absTotal - shares.reduce((acc, s) => acc + s.floored, 0);

  const byFraction = [...shares].sort((a, b) => {
    if (b.fraction !== a.fraction) return b.fraction - a.fraction;
    return a.index - b.index;
  });

  for (let i = 0; i < remainder && i < byFraction.length; i++) {
    const target = byFraction[i];
    if (target) target.floored += 1;
  }

  const out: Record<string, Cents> = {};
  for (const s of shares) {
    out[s.key] = sign * s.floored;
  }
  return out;
}

export function formatCurrency(
  cents: Cents,
  currency: ResolvedCurrency,
  lang: ResolvedLanguage
): string {
  const locale = lang === "pt-BR" ? "pt-BR" : "en-US";
  const value = fromCents(cents);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

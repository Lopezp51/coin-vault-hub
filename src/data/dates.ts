import type { MonthKey } from "../types";

export function isValidMonthKey(value: string): value is MonthKey {
  if (!/^\d{4}-\d{2}$/.test(value)) return false;
  const month = Number(value.slice(5, 7));
  return month >= 1 && month <= 12;
}

export function formatMonthKey(year: number, month: number): MonthKey {
  const y = Math.trunc(year);
  const m = Math.max(1, Math.min(12, Math.trunc(month)));
  return `${y}-${String(m).padStart(2, "0")}` as MonthKey;
}

export function parseMonthKey(
  value: string
): { year: number; month: number } | null {
  if (!isValidMonthKey(value)) return null;
  return {
    year: Number(value.slice(0, 4)),
    month: Number(value.slice(5, 7)),
  };
}

export function getCurrentMonthKey(now: Date = new Date()): MonthKey {
  return formatMonthKey(now.getFullYear(), now.getMonth() + 1);
}

export function getTodayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addMonths(monthKey: MonthKey, delta: number): MonthKey {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) return monthKey;
  const totalMonths = parsed.year * 12 + (parsed.month - 1) + Math.trunc(delta);
  const year = Math.floor(totalMonths / 12);
  const month = ((totalMonths % 12) + 12) % 12 + 1;
  return formatMonthKey(year, month);
}

export function diffMonths(target: MonthKey, start: MonthKey): number {
  const a = parseMonthKey(target);
  const b = parseMonthKey(start);
  if (!a || !b) return 0;
  return (a.year - b.year) * 12 + (a.month - b.month);
}

export function getMonthRange(startMonth: MonthKey, count: number): MonthKey[] {
  const out: MonthKey[] = [];
  for (let i = 0; i < count; i++) {
    out.push(addMonths(startMonth, i));
  }
  return out;
}

export function clampDayOfMonth(year: number, month: number, day: number): number {
  const lastDay = new Date(year, month, 0).getDate();
  return Math.max(1, Math.min(lastDay, Math.trunc(day)));
}

/**
 * If a due date falls on Saturday (6) or Sunday (0), shifts it back to the
 * previous Friday (standard Brazilian payroll/consignado rule).
 */
export function adjustToPreviousBusinessDay(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dow = copy.getDay();
  if (dow === 6) {
    copy.setDate(copy.getDate() - 1);
  } else if (dow === 0) {
    copy.setDate(copy.getDate() - 2);
  }
  return copy;
}

/**
 * Resolves the effective due day number inside a given YYYY-MM month,
 * optionally shifting weekends to the previous business day.
 */
export function resolveEffectiveDueDate(
  month: MonthKey,
  dueDay: number,
  previousBusinessDay = false
): Date | null {
  const parsed = parseMonthKey(month);
  if (!parsed) return null;
  const clamped = clampDayOfMonth(parsed.year, parsed.month, dueDay);
  const raw = new Date(parsed.year, parsed.month - 1, clamped);
  return previousBusinessDay ? adjustToPreviousBusinessDay(raw) : raw;
}

/**
 * Standard Brazilian credit card rule: best purchase day is closingDay + 1
 * (wrapping 31 -> 1).
 */
export function getBestPurchaseDay(closingDay: number | null): number | null {
  if (closingDay === null || !Number.isFinite(closingDay)) return null;
  const normalized = Math.max(1, Math.min(31, Math.trunc(closingDay)));
  return normalized >= 31 ? 1 : normalized + 1;
}

/**
 * Suggests which billing month (YYYY-MM) the first installment lands on,
 * given a purchase date and the card's closing day.
 */
export function suggestInitialBillingMonth(
  purchaseDate: Date,
  closingDay: number | null
): MonthKey {
  const base = getCurrentMonthKey(purchaseDate);
  if (closingDay === null || !Number.isFinite(closingDay)) return base;
  const day = purchaseDate.getDate();
  const normalizedClose = Math.max(1, Math.min(31, Math.trunc(closingDay)));
  return day > normalizedClose ? addMonths(base, 1) : base;
}

/**
 * Estimates days until the next invoice due date for a purchase made today.
 * Higher number = longer interest-free grace period ("best card to buy today").
 */
export function getCardGraceDays(
  closingDay: number | null,
  dueDay: number | null,
  referenceDate: Date = new Date()
): number | null {
  if (closingDay === null || dueDay === null) return null;
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth() + 1;
  const today = new Date(year, month - 1, referenceDate.getDate());

  const closeThisMonth = clampDayOfMonth(year, month, closingDay);
  // Determine closing month for a purchase made today
  let closeYear = year;
  let closeMonth = month;
  if (referenceDate.getDate() > closeThisMonth) {
    closeMonth += 1;
    if (closeMonth > 12) {
      closeMonth = 1;
      closeYear += 1;
    }
  }

  // Due date happens after closing: same month if dueDay > closingDay, otherwise next month
  let dueYear = closeYear;
  let dueMonth = closeMonth;
  if (dueDay <= closingDay) {
    dueMonth += 1;
    if (dueMonth > 12) {
      dueMonth = 1;
      dueYear += 1;
    }
  }

  const dueDate = new Date(
    dueYear,
    dueMonth - 1,
    clampDayOfMonth(dueYear, dueMonth, dueDay)
  );
  const diffMs = dueDate.getTime() - today.getTime();
  return Math.max(0, Math.round(diffMs / 86_400_000));
}

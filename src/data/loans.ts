import type { Cents, EntryNote, MonthKey } from "../types";
import {
  addMonths,
  getTodayIsoDate,
  resolveEffectiveDueDate,
} from "./dates";
import { getFrequencyStepMonths } from "./installments";

export interface LoanInstallmentQuote {
  installmentNumber: number;
  month: MonthKey;
  dueDateIso: string;
  daysAhead: number;
  nominalCents: Cents;
  discountedCents: Cents;
  savingsCents: Cents;
  savingsPct: number;
}

export interface LoanPrepaymentSchedule {
  entryName: string;
  nominalInstallmentCents: Cents;
  monthlyRatePct: number;
  totalInstallments: number;
  effectiveTotal: number;
  paidFrontCount: number;
  prepaidBackCount: number;
  openInstallments: LoanInstallmentQuote[];
  totalNominalOpenCents: Cents;
  totalDiscountedTodayCents: Cents;
  totalSavingsTodayCents: Cents;
}

export interface LoanPrepayBatchResult {
  direction: "front" | "back";
  count: number;
  installments: LoanInstallmentQuote[];
  nominalTotalCents: Cents;
  discountedTotalCents: Cents;
  savingsCents: Cents;
  savingsPct: number;
}

/**
 * Computes the present-value prepayment cost of a future installment using
 * Brazilian compound pro-rata discounting: PV = PMT / (1 + i)^(daysAhead / 30).
 */
export function computeDiscountedPrepaymentCents(
  pmtCents: Cents,
  monthlyRatePct: number,
  daysAhead: number
): Cents {
  if (pmtCents <= 0) return 0;
  if (!Number.isFinite(monthlyRatePct) || monthlyRatePct <= 0 || daysAhead <= 0) {
    return pmtCents;
  }
  const rate = monthlyRatePct / 100;
  const monthsAhead = daysAhead / 30;
  const pv = pmtCents / Math.pow(1 + rate, monthsAhead);
  return Math.max(0, Math.min(pmtCents, Math.round(pv)));
}

/**
 * Calibrates the implied monthly compound interest rate (%) from two
 * discounted prepayment quotes separated by `monthsBetween` months.
 * Example: PV(m4) = R$ 400.00, PV(m24) = R$ 150.76, gap = 20 -> ~5.00%/mo.
 */
export function calibrateMonthlyRateFromQuotes(
  earlierQuoteCents: Cents,
  laterQuoteCents: Cents,
  monthsBetween: number
): number | null {
  if (
    earlierQuoteCents <= 0 ||
    laterQuoteCents <= 0 ||
    earlierQuoteCents <= laterQuoteCents ||
    monthsBetween <= 0
  ) {
    return null;
  }
  const ratio = earlierQuoteCents / laterQuoteCents;
  const rate = (Math.pow(ratio, 1 / monthsBetween) - 1) * 100;
  if (!Number.isFinite(rate) || rate <= 0 || rate > 100) return null;
  return Math.round(rate * 100) / 100;
}

/**
 * Builds the full schedule of open (unpaid) installments for a loan,
 * including exact due date (with optional previous-business-day shift)
 * and discounted prepayment cost if settled on `referenceDate`.
 */
export function buildLoanPrepaymentSchedule(
  entry: EntryNote,
  referenceDate: Date = new Date(),
  overrideRatePct?: number | null
): LoanPrepaymentSchedule {
  const effectiveTotal = Math.max(
    0,
    entry.totalParcelas - Math.max(0, entry.parcelasAntecipadas)
  );
  const step = getFrequencyStepMonths(entry.periodicidade);
  const dueDay = entry.diaVencimento ?? 10;
  const ratePct =
    overrideRatePct !== undefined && overrideRatePct !== null
      ? Math.max(0, overrideRatePct)
      : entry.modoAntecipacao === "nenhum"
        ? 0
        : Math.max(0, entry.taxaJurosMensal ?? 0);

  const refDay = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  const paidFrontCount = Math.max(
    0,
    Math.min(effectiveTotal, entry.parcelasPagas ?? 0)
  );
  const openInstallments: LoanInstallmentQuote[] = [];

  for (let n = paidFrontCount + 1; n <= effectiveTotal; n++) {
    const month = addMonths(entry.inicioCobranca, (n - 1) * step);
    const dueDate =
      resolveEffectiveDueDate(month, dueDay, entry.diaUtilAnterior) ?? refDay;
    const daysAhead = Math.round((dueDate.getTime() - refDay.getTime()) / 86_400_000);

    // Skip historical installments strictly before today if user hasn't explicitly set parcelasPagas
    if (entry.parcelasPagas === 0 && daysAhead < -15) {
      continue;
    }

    const discountedCents =
      entry.modoAntecipacao === "nenhum"
        ? entry.valorParcelaCents
        : computeDiscountedPrepaymentCents(
            entry.valorParcelaCents,
            ratePct,
            Math.max(0, daysAhead)
          );
    const savingsCents = Math.max(0, entry.valorParcelaCents - discountedCents);
    const savingsPct =
      entry.valorParcelaCents > 0
        ? Math.round((savingsCents / entry.valorParcelaCents) * 1000) / 10
        : 0;

    openInstallments.push({
      installmentNumber: n,
      month,
      dueDateIso: getTodayIsoDate(dueDate),
      daysAhead,
      nominalCents: entry.valorParcelaCents,
      discountedCents,
      savingsCents,
      savingsPct,
    });
  }

  let totalNominalOpenCents = 0;
  let totalDiscountedTodayCents = 0;
  for (const item of openInstallments) {
    totalNominalOpenCents += item.nominalCents;
    totalDiscountedTodayCents += item.discountedCents;
  }

  return {
    entryName: entry.nome,
    nominalInstallmentCents: entry.valorParcelaCents,
    monthlyRatePct: ratePct,
    totalInstallments: entry.totalParcelas,
    effectiveTotal,
    paidFrontCount,
    prepaidBackCount: Math.max(0, entry.parcelasAntecipadas),
    openInstallments,
    totalNominalOpenCents,
    totalDiscountedTodayCents,
    totalSavingsTodayCents: Math.max(
      0,
      totalNominalOpenCents - totalDiscountedTodayCents
    ),
  };
}

export function simulatePrepayBatch(
  schedule: LoanPrepaymentSchedule,
  direction: "front" | "back",
  count: number
): LoanPrepayBatchResult {
  const safeCount = Math.max(
    0,
    Math.min(schedule.openInstallments.length, Math.trunc(count))
  );
  const selected =
    safeCount === 0
      ? []
      : direction === "front"
        ? schedule.openInstallments.slice(0, safeCount)
        : schedule.openInstallments.slice(-safeCount).reverse();

  let nominalTotalCents = 0;
  let discountedTotalCents = 0;
  for (const q of selected) {
    nominalTotalCents += q.nominalCents;
    discountedTotalCents += q.discountedCents;
  }
  const savingsCents = Math.max(0, nominalTotalCents - discountedTotalCents);
  const savingsPct =
    nominalTotalCents > 0
      ? Math.round((savingsCents / nominalTotalCents) * 1000) / 10
      : 0;

  return {
    direction,
    count: selected.length,
    installments: selected,
    nominalTotalCents,
    discountedTotalCents,
    savingsCents,
    savingsPct,
  };
}

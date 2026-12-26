import type {
  Cents,
  EntryNote,
  MonthKey,
  RecurrenceFrequency,
} from "../types";
import { addMonths, diffMonths } from "./dates";
import { allocateCentsByWeights } from "./money";

export interface EntryMonthState {
  active: boolean;
  amountCents: Cents;
  currentInstallment: number | null;
  totalInstallments: number | null;
  effectiveTotalInstallments: number | null;
  remainingInstallmentsFromMonth: number | null;
  remainingTotalCentsFromMonth: Cents;
  endMonth: MonthKey | null;
  isFinalMonth: boolean;
}

export function getFrequencyStepMonths(frequency: RecurrenceFrequency): number {
  switch (frequency) {
    case "bimestral":
      return 2;
    case "trimestral":
      return 3;
    case "anual":
      return 12;
    case "mensal":
    default:
      return 1;
  }
}

export function getEntryMonthState(
  entry: EntryNote,
  targetMonth: MonthKey
): EntryMonthState {
  const step = getFrequencyStepMonths(entry.periodicidade);
  const diff = diffMonths(targetMonth, entry.inicioCobranca);

  // Finite installment / loan / one-off plan
  if (entry.totalParcelas > 0) {
    const effectiveTotal = Math.max(
      0,
      entry.totalParcelas - Math.max(0, entry.parcelasAntecipadas)
    );
    const endMonth =
      effectiveTotal > 0
        ? addMonths(entry.inicioCobranca, (effectiveTotal - 1) * step)
        : null;

    if (!entry.ativo && !entry.fimCobranca) {
      return {
        active: false,
        amountCents: 0,
        currentInstallment: null,
        totalInstallments: entry.totalParcelas,
        effectiveTotalInstallments: effectiveTotal,
        remainingInstallmentsFromMonth: 0,
        remainingTotalCentsFromMonth: 0,
        endMonth,
        isFinalMonth: false,
      };
    }

    const paidFront = Math.max(0, entry.parcelasPagas ?? 0);
    if (effectiveTotal === 0 || diff < 0) {
      const remaining =
        diff < 0 ? Math.max(0, effectiveTotal - paidFront) : 0;
      return {
        active: false,
        amountCents: 0,
        currentInstallment: null,
        totalInstallments: entry.totalParcelas,
        effectiveTotalInstallments: effectiveTotal,
        remainingInstallmentsFromMonth: remaining,
        remainingTotalCentsFromMonth: remaining * entry.valorParcelaCents,
        endMonth,
        isFinalMonth: false,
      };
    }

    const hitsCadence = diff % step === 0;
    const installmentIndex = Math.floor(diff / step) + 1;

    if (installmentIndex > effectiveTotal) {
      return {
        active: false,
        amountCents: 0,
        currentInstallment: null,
        totalInstallments: entry.totalParcelas,
        effectiveTotalInstallments: effectiveTotal,
        remainingInstallmentsFromMonth: 0,
        remainingTotalCentsFromMonth: 0,
        endMonth,
        isFinalMonth: false,
      };
    }

    // If this installment was already prepaid from the front (`parcelasPagas`),
    // it is no longer owed in this month, while remaining open installments start after `parcelasPagas`.
    if (paidFront > 0 && installmentIndex <= paidFront) {
      const remaining = Math.max(0, effectiveTotal - paidFront);
      return {
        active: false,
        amountCents: 0,
        currentInstallment: null,
        totalInstallments: entry.totalParcelas,
        effectiveTotalInstallments: effectiveTotal,
        remainingInstallmentsFromMonth: remaining,
        remainingTotalCentsFromMonth: remaining * entry.valorParcelaCents,
        endMonth,
        isFinalMonth: false,
      };
    }

    if (entry.fimCobranca && diffMonths(targetMonth, entry.fimCobranca) > 0) {
      return {
        active: false,
        amountCents: 0,
        currentInstallment: null,
        totalInstallments: entry.totalParcelas,
        effectiveTotalInstallments: effectiveTotal,
        remainingInstallmentsFromMonth: 0,
        remainingTotalCentsFromMonth: 0,
        endMonth: entry.fimCobranca,
        isFinalMonth: false,
      };
    }

    const remainingFromMonth = hitsCadence
      ? effectiveTotal - installmentIndex + 1
      : Math.max(0, effectiveTotal - installmentIndex);

    return {
      active: hitsCadence,
      amountCents: hitsCadence ? entry.valorParcelaCents : 0,
      currentInstallment: hitsCadence ? installmentIndex : null,
      totalInstallments: entry.totalParcelas,
      effectiveTotalInstallments: effectiveTotal,
      remainingInstallmentsFromMonth: remainingFromMonth,
      remainingTotalCentsFromMonth:
        remainingFromMonth * entry.valorParcelaCents,
      endMonth,
      isFinalMonth: hitsCadence && installmentIndex === effectiveTotal,
    };
  }

  // Ongoing recurring entry (fixa, assinatura, hq_manga)
  const endedBeforeTarget =
    entry.fimCobranca !== null &&
    diffMonths(targetMonth, entry.fimCobranca) > 0;

  const inactiveWithoutEndDate = !entry.ativo && entry.fimCobranca === null;
  const active =
    !inactiveWithoutEndDate &&
    !endedBeforeTarget &&
    diff >= 0 &&
    diff % step === 0;

  return {
    active,
    amountCents: active ? entry.valorParcelaCents : 0,
    currentInstallment: null,
    totalInstallments: null,
    effectiveTotalInstallments: null,
    remainingInstallmentsFromMonth: null,
    remainingTotalCentsFromMonth: 0,
    endMonth: entry.fimCobranca,
    isFinalMonth:
      active &&
      entry.fimCobranca !== null &&
      diffMonths(targetMonth, entry.fimCobranca) === 0,
  };
}

export function splitEntryByOwner(
  entry: EntryNote,
  amountCents: Cents,
  primaryOwner: string
): Record<string, Cents> {
  if (amountCents === 0) return {};
  if (entry.divisao && Object.keys(entry.divisao).length > 0) {
    return allocateCentsByWeights(amountCents, entry.divisao);
  }
  const owner = entry.responsavel.trim() || primaryOwner;
  return { [owner]: amountCents };
}

import type { Cents, MonthKey, ResolvedCurrency, ResolvedLanguage } from "../types";
import { addMonths } from "./dates";
import { allocateCentsByWeights, formatCurrency, splitCentsEqually } from "./money";

export interface SimulationPlanInput {
  nome: string;
  totalPrincipalCents: Cents;
  installments: number;
  monthlyInterestRatePct: number;
  startMonth: MonthKey;
  cardName: string;
  owner: string;
}

export interface SimulationScheduleItem {
  month: MonthKey;
  index: number;
  amountCents: Cents;
}

export interface SimulationPlanResult {
  nome: string;
  cardName: string;
  owner: string;
  startMonth: MonthKey;
  installments: number;
  monthlyInterestRatePct: number;
  principalCents: Cents;
  installmentCents: Cents;
  totalPaidCents: Cents;
  totalInterestCents: Cents;
  schedule: SimulationScheduleItem[];
}

export interface ActiveSimulationOverlay {
  nome: string;
  cardName: string;
  owner: string;
  byMonthCents: Record<MonthKey, Cents>;
  result: SimulationPlanResult;
}

/**
 * Simulates an installment purchase with either 0% interest (exact Brazilian
 * cent distribution) or compound monthly interest (Tabela Price).
 */
export function simulateInstallmentPlan(
  input: SimulationPlanInput
): SimulationPlanResult {
  const n = Math.max(1, Math.min(120, Math.trunc(input.installments || 1)));
  const principal = Math.max(0, Math.round(input.totalPrincipalCents));
  const ratePct = Math.max(0, Number(input.monthlyInterestRatePct) || 0);

  let amounts: Cents[];

  if (ratePct === 0 || n === 1) {
    amounts = splitCentsEqually(principal, n);
  } else {
    const i = ratePct / 100;
    const factor = Math.pow(1 + i, n);
    const pmtExact = (principal * (i * factor)) / (factor - 1);
    const pmtCents = Math.round(pmtExact);
    amounts = Array.from({ length: n }, () => pmtCents);
  }

  const schedule: SimulationScheduleItem[] = amounts.map((amountCents, idx) => ({
    month: addMonths(input.startMonth, idx),
    index: idx + 1,
    amountCents,
  }));

  const totalPaidCents = amounts.reduce((acc, v) => acc + v, 0);
  const totalInterestCents = Math.max(0, totalPaidCents - principal);

  return {
    nome: input.nome.trim() || "Simulação",
    cardName: input.cardName.trim(),
    owner: input.owner.trim(),
    startMonth: input.startMonth,
    installments: n,
    monthlyInterestRatePct: ratePct,
    principalCents: principal,
    installmentCents: amounts[0] ?? 0,
    totalPaidCents,
    totalInterestCents,
    schedule,
  };
}

export function buildSimulationOverlay(
  result: SimulationPlanResult
): ActiveSimulationOverlay {
  const byMonthCents: Record<MonthKey, Cents> = {};
  for (const step of result.schedule) {
    byMonthCents[step.month] = (byMonthCents[step.month] ?? 0) + step.amountCents;
  }
  return {
    nome: result.nome,
    cardName: result.cardName,
    owner: result.owner,
    byMonthCents,
    result,
  };
}

export interface SplitParticipantInput {
  id: string;
  label: string;
  weight: number;
  fixedExtraCents: Cents;
}

export interface SplitParticipantResult {
  id: string;
  label: string;
  weight: number;
  sharedPartCents: Cents;
  fixedExtraCents: Cents;
  totalCents: Cents;
  pctOfGrandTotal: number;
}

export interface BillSplitResult {
  sharedPoolCents: Cents;
  fixedExtrasTotalCents: Cents;
  grandTotalCents: Cents;
  participants: SplitParticipantResult[];
}

/**
 * Splits a shared pool proportionally by weights (e.g. "Group A (weight 2) vs Group B (weight 1)")
 * and adds optional per-group fixed items (e.g. individual expenses on the same invoice).
 */
export function simulateBillSplit(
  sharedPoolCents: Cents,
  participants: readonly SplitParticipantInput[]
): BillSplitResult {
  const cleanPool = Math.max(0, Math.round(sharedPoolCents));
  const valid = participants.filter((p) => p.label.trim().length > 0);
  if (valid.length === 0) {
    return {
      sharedPoolCents: cleanPool,
      fixedExtrasTotalCents: 0,
      grandTotalCents: cleanPool,
      participants: [],
    };
  }

  const weightsMap: Record<string, number> = {};
  for (const p of valid) {
    weightsMap[p.id] = Math.max(0, Number(p.weight) || 0);
  }
  const hasPositiveWeight = Object.values(weightsMap).some((w) => w > 0);
  const sharedAlloc = hasPositiveWeight
    ? allocateCentsByWeights(cleanPool, weightsMap)
    : {};

  const fixedExtrasTotalCents = valid.reduce(
    (acc, p) => acc + Math.max(0, Math.round(p.fixedExtraCents)),
    0
  );
  const grandTotalCents =
    (hasPositiveWeight ? cleanPool : 0) + fixedExtrasTotalCents;

  const out: SplitParticipantResult[] = valid.map((p) => {
    const sharedPartCents = sharedAlloc[p.id] ?? 0;
    const fixedExtraCents = Math.max(0, Math.round(p.fixedExtraCents));
    const totalCents = sharedPartCents + fixedExtraCents;
    const pctOfGrandTotal =
      grandTotalCents > 0
        ? Math.round((totalCents / grandTotalCents) * 1000) / 10
        : 0;
    return {
      id: p.id,
      label: p.label.trim(),
      weight: Math.max(0, Number(p.weight) || 0),
      sharedPartCents,
      fixedExtraCents,
      totalCents,
      pctOfGrandTotal,
    };
  });

  return {
    sharedPoolCents: cleanPool,
    fixedExtrasTotalCents,
    grandTotalCents,
    participants: out,
  };
}

export function formatBillSplitSummaryText(
  title: string,
  result: BillSplitResult,
  currency: ResolvedCurrency,
  lang: ResolvedLanguage
): string {
  const heading = title.trim() || (lang === "pt-BR" ? "Rateio de Fatura" : "Invoice Split");
  const lines = result.participants.map((p) => {
    const val = formatCurrency(p.totalCents, currency, lang);
    return `• ${p.label}: ${val} (${p.pctOfGrandTotal.toFixed(1)}%)`;
  });
  const totalVal = formatCurrency(result.grandTotalCents, currency, lang);
  return [`🧮 ${heading}`, ...lines, "────────────────────────", `Total: ${totalVal}`].join("\n");
}

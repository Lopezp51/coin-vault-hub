import type {
  CardNote,
  Cents,
  MonthKey,
  VaultFinanceSnapshot,
} from "../types";
import { getBestPurchaseDay, getCardGraceDays } from "./dates";
import { getEntryMonthState } from "./installments";
import { sumCents } from "./money";
import { resolveInstitutionColor } from "./themes";

export type LimitHealth = "healthy" | "warning" | "critical";

export interface CardLimitItem {
  card: CardNote;
  color: string | null;
  autoInstallmentsRemainingCents: Cents;
  autoCurrentRecurringCents: Cents;
  autoAdjustmentCents: Cents;
  autoCalculatedUsedCents: Cents;
  effectiveUsedCents: Cents;
  availableCents: Cents;
  utilizationPct: number;
  health: LimitHealth;
  bestPurchaseDay: number | null;
  graceDays: number | null;
  isBestCardToday: boolean;
  activeEntriesCount: number;
}

export interface LimitsViewSummary {
  month: MonthKey;
  cards: CardLimitItem[];
  totalLimitCents: Cents;
  totalUsedCents: Cents;
  totalAvailableCents: Cents;
  globalUtilizationPct: number;
  bestCardToday: CardLimitItem | null;
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function resolveHealth(pct: number): LimitHealth {
  if (pct >= 75) return "critical";
  if (pct >= 40) return "warning";
  return "healthy";
}

export function computeLimitsView(
  snapshot: VaultFinanceSnapshot,
  targetMonth: MonthKey,
  referenceDate: Date = new Date()
): LimitsViewSummary {
  const activeCards = snapshot.cards.filter((c) => c.ativo);
  const closeNote = snapshot.closes.find((c) => c.mes === targetMonth) ?? null;

  const items: CardLimitItem[] = activeCards.map((card) => {
    const cardNorm = normalize(card.nome);
    const baseNorm = normalize(card.basename);

    let autoInstallmentsRemainingCents = 0;
    let autoCurrentRecurringCents = 0;
    let activeEntriesCount = 0;

    for (const entry of snapshot.entries) {
      const payNorm = normalize(entry.meioPagamento);
      if (!payNorm || (payNorm !== cardNorm && payNorm !== baseNorm)) continue;

      const state = getEntryMonthState(entry, targetMonth);

      if (entry.totalParcelas > 0) {
        if (state.remainingTotalCentsFromMonth > 0) {
          autoInstallmentsRemainingCents += state.remainingTotalCentsFromMonth;
          activeEntriesCount += 1;
        }
      } else if (state.active && state.amountCents > 0) {
        autoCurrentRecurringCents += state.amountCents;
        activeEntriesCount += 1;
      }
    }

    const autoAdjustmentCents = closeNote?.ajustesFaturaCents[card.nome] ?? 0;

    const autoCalculatedUsedCents = Math.max(
      0,
      autoInstallmentsRemainingCents +
        autoCurrentRecurringCents +
        autoAdjustmentCents +
        card.limiteUsadoManualCents
    );

    const effectiveUsedCents =
      card.modoLimite === "manual"
        ? Math.max(0, card.limiteUsadoManualCents)
        : autoCalculatedUsedCents;

    const availableCents = card.limiteTotalCents - effectiveUsedCents;
    const utilizationPct =
      card.limiteTotalCents > 0
        ? Math.round((effectiveUsedCents / card.limiteTotalCents) * 1000) / 10
        : 0;

    return {
      card,
      color: resolveInstitutionColor(
        `${card.nome} ${card.instituicao}`,
        card.cor
      ),
      autoInstallmentsRemainingCents,
      autoCurrentRecurringCents,
      autoAdjustmentCents,
      autoCalculatedUsedCents,
      effectiveUsedCents,
      availableCents,
      utilizationPct,
      health: resolveHealth(utilizationPct),
      bestPurchaseDay: getBestPurchaseDay(card.diaFechamento),
      graceDays: getCardGraceDays(
        card.diaFechamento,
        card.diaVencimento,
        referenceDate
      ),
      isBestCardToday: false,
      activeEntriesCount,
    };
  });

  // Identify best card to purchase today (highest graceDays with positive available credit)
  let bestCardToday: CardLimitItem | null = null;
  for (const item of items) {
    if (item.graceDays === null || item.availableCents <= 0) continue;
    if (
      !bestCardToday ||
      item.graceDays > (bestCardToday.graceDays ?? -1) ||
      (item.graceDays === bestCardToday.graceDays &&
        item.availableCents > bestCardToday.availableCents)
    ) {
      bestCardToday = item;
    }
  }
  if (bestCardToday) {
    bestCardToday.isBestCardToday = true;
  }

  items.sort(
    (a, b) =>
      b.card.limiteTotalCents - a.card.limiteTotalCents ||
      a.card.nome.localeCompare(b.card.nome)
  );

  const totalLimitCents = sumCents(items.map((i) => i.card.limiteTotalCents));
  const totalUsedCents = sumCents(items.map((i) => i.effectiveUsedCents));
  const totalAvailableCents = totalLimitCents - totalUsedCents;
  const globalUtilizationPct =
    totalLimitCents > 0
      ? Math.round((totalUsedCents / totalLimitCents) * 1000) / 10
      : 0;

  return {
    month: targetMonth,
    cards: items,
    totalLimitCents,
    totalUsedCents,
    totalAvailableCents,
    globalUtilizationPct,
    bestCardToday,
  };
}

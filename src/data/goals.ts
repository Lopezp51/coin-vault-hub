import type {
  Cents,
  GoalNote,
  MonthKey,
  VaultFinanceSnapshot,
} from "../types";
import { addMonths, getCurrentMonthKey } from "./dates";
import { sumCents } from "./money";

export interface GoalComputedItem {
  goal: GoalNote;
  progressPct: number;
  remainingCents: Cents;
  monthsToGoal: number | null;
  estimatedCompletionMonth: MonthKey | null;
  linkedProjectTotalCents: Cents | null;
  linkedProjectItemsCount: number;
  linkedProjectCoveragePct: number | null;
}

export interface GoalsViewSummary {
  goals: GoalComputedItem[];
  totalSavedCents: Cents;
  totalTargetCents: Cents;
  totalMonthlyContributionCents: Cents;
  overallProgressPct: number;
  activeCount: number;
  pausedCount: number;
  completedCount: number;
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function computeGoalsView(
  snapshot: VaultFinanceSnapshot,
  referenceMonth: MonthKey = getCurrentMonthKey()
): GoalsViewSummary {
  const items: GoalComputedItem[] = snapshot.goals.map((goal) => {
    const remainingCents = Math.max(0, goal.metaCents - goal.saldoAtualCents);
    const progressPct =
      goal.metaCents > 0
        ? Math.min(
            100,
            Math.round((goal.saldoAtualCents / goal.metaCents) * 1000) / 10
          )
        : goal.saldoAtualCents > 0
          ? 100
          : 0;

    let monthsToGoal: number | null = null;
    let estimatedCompletionMonth: MonthKey | null = null;

    if (remainingCents === 0 && goal.metaCents > 0) {
      monthsToGoal = 0;
    } else if (goal.aporteMensalCents > 0 && remainingCents > 0) {
      monthsToGoal = Math.ceil(remainingCents / goal.aporteMensalCents);
      estimatedCompletionMonth = addMonths(referenceMonth, monthsToGoal);
    }

    let linkedProjectTotalCents: Cents | null = null;
    let linkedProjectItemsCount = 0;
    let linkedProjectCoveragePct: number | null = null;

    if (goal.projetoVinculado?.trim()) {
      const targetProj = normalize(goal.projetoVinculado);
      const matched = snapshot.wishes.filter(
        (w) => w.projeto && normalize(w.projeto) === targetProj
      );
      if (matched.length > 0) {
        linkedProjectItemsCount = matched.length;
        linkedProjectTotalCents = sumCents(
          matched.map((w) =>
            w.status === "conquistado" && w.precoPagoCents > 0
              ? w.precoPagoCents
              : w.precoEstimadoCents
          )
        );
        linkedProjectCoveragePct =
          linkedProjectTotalCents > 0
            ? Math.min(
                100,
                Math.round(
                  (goal.saldoAtualCents / linkedProjectTotalCents) * 1000
                ) / 10
              )
            : null;
      }
    }

    return {
      goal,
      progressPct,
      remainingCents,
      monthsToGoal,
      estimatedCompletionMonth,
      linkedProjectTotalCents,
      linkedProjectItemsCount,
      linkedProjectCoveragePct,
    };
  });

  // Sort: active first, then paused, then completed; within status by highest saved
  const statusOrder: Record<GoalNote["status"], number> = {
    ativa: 0,
    pausada: 1,
    concluida: 2,
  };
  items.sort((a, b) => {
    const so = statusOrder[a.goal.status] - statusOrder[b.goal.status];
    if (so !== 0) return so;
    return b.goal.saldoAtualCents - a.goal.saldoAtualCents;
  });

  const totalSavedCents = sumCents(items.map((i) => i.goal.saldoAtualCents));
  const totalTargetCents = sumCents(items.map((i) => i.goal.metaCents));
  const activeItems = items.filter((i) => i.goal.status === "ativa");
  const totalMonthlyContributionCents = sumCents(
    activeItems.map((i) => i.goal.aporteMensalCents)
  );
  const overallProgressPct =
    totalTargetCents > 0
      ? Math.min(
          100,
          Math.round((totalSavedCents / totalTargetCents) * 1000) / 10
        )
      : 0;

  return {
    goals: items,
    totalSavedCents,
    totalTargetCents,
    totalMonthlyContributionCents,
    overallProgressPct,
    activeCount: activeItems.length,
    pausedCount: items.filter((i) => i.goal.status === "pausada").length,
    completedCount: items.filter((i) => i.goal.status === "concluida").length,
  };
}

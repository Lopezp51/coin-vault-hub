import type {
  Cents,
  GoalNote,
  VaultFinanceSnapshot,
  WishNote,
  WishPriority,
} from "../types";
import { sumCents } from "./money";

export interface WishFilterState {
  priority: WishPriority | "all";
  category: string | null;
  project: string | null;
  search: string;
}

export interface WishEnrichedItem {
  wish: WishNote;
  fitsCurrentSurplus: boolean;
}

export interface WishProjectGroup {
  name: string;
  items: WishEnrichedItem[];
  boughtCount: number;
  totalCount: number;
  progressPct: number;
  estimatedTotalCents: Cents;
  spentSoFarCents: Cents;
  remainingCents: Cents;
  linkedGoal: GoalNote | null;
  linkedGoalCoveragePct: number | null;
}

export interface AchievedYearGroup {
  year: number;
  items: WishNote[];
  totalPaidCents: Cents;
  count: number;
}

export interface WishlistViewSummary {
  wishlistItems: WishEnrichedItem[];
  projects: WishProjectGroup[];
  achievedByYear: AchievedYearGroup[];
  wishlistCount: number;
  wishlistEstimatedTotalCents: Cents;
  projectsCount: number;
  projectsItemsCount: number;
  projectsRemainingCents: Cents;
  achievedCount: number;
  achievedTotalPaidCents: Cents;
  currentYear: number;
  currentYearAchievedCents: Cents;
  categories: string[];
  projectNames: string[];
}

const PRIORITY_ORDER: Record<WishPriority, number> = {
  alta: 0,
  media: 1,
  baixa: 2,
};

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function computeWishlistView(
  snapshot: VaultFinanceSnapshot,
  currentMonthSurplusCents: Cents,
  filters: WishFilterState,
  currentYear: number = new Date().getFullYear()
): WishlistViewSummary {
  const categoriesSet = new Set<string>();
  const projectNamesSet = new Set<string>();

  for (const w of snapshot.wishes) {
    if (w.categoria.trim()) categoriesSet.add(w.categoria.trim());
    if (w.projeto?.trim()) projectNamesSet.add(w.projeto.trim());
  }

  const searchNorm = normalize(filters.search);
  const matchesFilter = (w: WishNote, applyProjectFilter: boolean): boolean => {
    if (filters.priority !== "all" && w.prioridade !== filters.priority) {
      return false;
    }
    if (
      filters.category &&
      normalize(w.categoria) !== normalize(filters.category)
    ) {
      return false;
    }
    if (
      applyProjectFilter &&
      filters.project &&
      normalize(w.projeto ?? "") !== normalize(filters.project)
    ) {
      return false;
    }
    if (searchNorm) {
      const hay = [
        w.nome,
        w.categoria,
        w.projeto ?? "",
        w.loja ?? "",
        w.epocaIdeal ?? "",
        w.anoConquista ? String(w.anoConquista) : "",
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(searchNorm)) return false;
    }
    return true;
  };

  // 1. Standalone Wishlist items (unbought, not belonging to a project)
  const wishlistItems: WishEnrichedItem[] = snapshot.wishes
    .filter(
      (w) =>
        w.status !== "conquistado" &&
        !w.projeto?.trim() &&
        matchesFilter(w, false)
    )
    .sort((a, b) => {
      const po = PRIORITY_ORDER[a.prioridade] - PRIORITY_ORDER[b.prioridade];
      if (po !== 0) return po;
      return b.precoEstimadoCents - a.precoEstimadoCents;
    })
    .map((wish) => ({
      wish,
      fitsCurrentSurplus:
        currentMonthSurplusCents > 0 &&
        wish.precoEstimadoCents > 0 &&
        wish.precoEstimadoCents <= currentMonthSurplusCents,
    }));

  // 2. Purchase Projects (grouped by `projeto`)
  const goalByProject = new Map<string, GoalNote>();
  for (const g of snapshot.goals) {
    if (g.projetoVinculado?.trim()) {
      goalByProject.set(normalize(g.projetoVinculado), g);
    }
  }

  const projectMap = new Map<string, WishNote[]>();
  for (const w of snapshot.wishes) {
    if (!w.projeto?.trim()) continue;
    if (!matchesFilter(w, true)) continue;
    const key = w.projeto.trim();
    const list = projectMap.get(key) ?? [];
    list.push(w);
    projectMap.set(key, list);
  }

  const projects: WishProjectGroup[] = [...projectMap.entries()]
    .map(([name, rawItems]) => {
      const sorted = [...rawItems].sort((a, b) => {
        const aDone = a.status === "conquistado" ? 1 : 0;
        const bDone = b.status === "conquistado" ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        const po = PRIORITY_ORDER[a.prioridade] - PRIORITY_ORDER[b.prioridade];
        if (po !== 0) return po;
        return b.precoEstimadoCents - a.precoEstimadoCents;
      });

      const boughtItems = sorted.filter((i) => i.status === "conquistado");
      const unboughtItems = sorted.filter((i) => i.status !== "conquistado");

      const spentSoFarCents = sumCents(
        boughtItems.map((i) =>
          i.precoPagoCents > 0 ? i.precoPagoCents : i.precoEstimadoCents
        )
      );
      const remainingCents = sumCents(
        unboughtItems.map((i) => i.precoEstimadoCents)
      );
      const estimatedTotalCents = spentSoFarCents + remainingCents;
      const progressPct =
        sorted.length > 0
          ? Math.round((boughtItems.length / sorted.length) * 100)
          : 0;

      const linkedGoal = goalByProject.get(normalize(name)) ?? null;
      const linkedGoalCoveragePct =
        linkedGoal && remainingCents > 0
          ? Math.min(
              100,
              Math.round((linkedGoal.saldoAtualCents / remainingCents) * 1000) /
                10
            )
          : linkedGoal && remainingCents === 0 && estimatedTotalCents > 0
            ? 100
            : null;

      return {
        name,
        items: sorted.map((wish) => ({
          wish,
          fitsCurrentSurplus:
            wish.status !== "conquistado" &&
            currentMonthSurplusCents > 0 &&
            wish.precoEstimadoCents > 0 &&
            wish.precoEstimadoCents <= currentMonthSurplusCents,
        })),
        boughtCount: boughtItems.length,
        totalCount: sorted.length,
        progressPct,
        estimatedTotalCents,
        spentSoFarCents,
        remainingCents,
        linkedGoal,
        linkedGoalCoveragePct,
      };
    })
    .sort((a, b) => b.remainingCents - a.remainingCents || a.name.localeCompare(b.name));

  // 3. Achieved items grouped by Year descending
  const yearMap = new Map<number, WishNote[]>();
  for (const w of snapshot.wishes) {
    if (w.status !== "conquistado") continue;
    if (!matchesFilter(w, false)) continue;
    const year =
      w.anoConquista ??
      (w.dataCompra ? Number(w.dataCompra.slice(0, 4)) || currentYear : currentYear);
    const list = yearMap.get(year) ?? [];
    list.push(w);
    yearMap.set(year, list);
  }

  const achievedByYear: AchievedYearGroup[] = [...yearMap.entries()]
    .map(([year, items]) => {
      const sorted = [...items].sort((a, b) =>
        (b.dataCompra ?? "").localeCompare(a.dataCompra ?? "") ||
        b.precoPagoCents - a.precoPagoCents
      );
      const totalPaidCents = sumCents(
        sorted.map((i) =>
          i.precoPagoCents > 0 ? i.precoPagoCents : i.precoEstimadoCents
        )
      );
      return {
        year,
        items: sorted,
        totalPaidCents,
        count: sorted.length,
      };
    })
    .sort((a, b) => b.year - a.year);

  const wishlistEstimatedTotalCents = sumCents(
    wishlistItems.map((i) => i.wish.precoEstimadoCents)
  );
  const projectsRemainingCents = sumCents(projects.map((p) => p.remainingCents));
  const projectsItemsCount = projects.reduce((acc, p) => acc + p.totalCount, 0);
  const achievedCount = achievedByYear.reduce((acc, g) => acc + g.count, 0);
  const achievedTotalPaidCents = sumCents(
    achievedByYear.map((g) => g.totalPaidCents)
  );
  const currentYearAchievedCents =
    achievedByYear.find((g) => g.year === currentYear)?.totalPaidCents ?? 0;

  return {
    wishlistItems,
    projects,
    achievedByYear,
    wishlistCount: wishlistItems.length,
    wishlistEstimatedTotalCents,
    projectsCount: projects.length,
    projectsItemsCount,
    projectsRemainingCents,
    achievedCount,
    achievedTotalPaidCents,
    currentYear,
    currentYearAchievedCents,
    categories: [...categoriesSet].sort(),
    projectNames: [...projectNamesSet].sort(),
  };
}

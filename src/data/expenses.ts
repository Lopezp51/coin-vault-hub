import type {
  CardNote,
  Cents,
  CoinVaultSettings,
  EntryNote,
  EntrySubtype,
  MonthKey,
  VaultFinanceSnapshot,
} from "../types";
import { addMonths, diffMonths } from "./dates";
import {
  getEntryMonthState,
  getFrequencyStepMonths,
  splitEntryByOwner,
  type EntryMonthState,
} from "./installments";
import { sumCents } from "./money";
import { computeMonthlyClose } from "./monthlyClose";
import { resolveInstitutionColor } from "./themes";

export interface ExpensesFilterState {
  subtype: EntrySubtype | "all";
  card: string | null;
  owner: string | null;
  search: string;
  showInactive: boolean;
}

export interface ExpenseRowItem {
  entry: EntryNote;
  state: EntryMonthState;
  monthlyEquivalentCents: Cents;
  annualizedCents: Cents;
  progressPct: number;
  personalCents: Cents;
  thirdPartyCents: Cents;
  isOffCycleThisMonth: boolean;
  nextBillingMonth: MonthKey | null;
  isFinished: boolean;
}

export interface InstallmentCardGroup {
  cardName: string;
  color: string | null;
  monthlySubtotalCents: Cents;
  remainingSubtotalCents: Cents;
  items: ExpenseRowItem[];
}

export interface ExpensesViewSummary {
  month: MonthKey;
  lastReviewDate: string | null;
  updatedSurplusCents: Cents;
  totalMonthlyActiveCents: Cents;
  personalMonthlyActiveCents: Cents;
  thirdPartyMonthlyActiveCents: Cents;
  totalRemainingInstallmentsCents: Cents;
  activeInstallmentsCount: number;
  subscriptionsMonthlyCents: Cents;
  subscriptionsAnnualizedCents: Cents;
  hqMangaMonthlyActiveCents: Cents;
  hqMangaMonthlyAverageCents: Cents;
  hqMangaSalaryPct: number;
  installmentsByCard: InstallmentCardGroup[];
  subscriptions: ExpenseRowItem[];
  hqMangas: ExpenseRowItem[];
  fixedBills: ExpenseRowItem[];
  loans: ExpenseRowItem[];
  subtypeCounts: Record<EntrySubtype | "all", number>;
  cardCounts: Array<{ name: string; count: number; color: string | null }>;
  ownerCounts: Array<{ name: string; count: number }>;
  totalMatchedCount: number;
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function computeNextBillingMonth(
  entry: EntryNote,
  targetMonth: MonthKey,
  state: EntryMonthState
): MonthKey | null {
  if (state.active) return targetMonth;
  if (!entry.ativo && entry.fimCobranca === null) return null;

  const step = getFrequencyStepMonths(entry.periodicidade);
  const diff = diffMonths(targetMonth, entry.inicioCobranca);

  if (diff < 0) return entry.inicioCobranca;

  if (entry.totalParcelas > 0) {
    const effective = Math.max(0, entry.totalParcelas - entry.parcelasAntecipadas);
    const nextIdx = Math.ceil((diff + 1) / step);
    if (nextIdx >= effective) return null;
    return addMonths(entry.inicioCobranca, nextIdx * step);
  }

  const nextCycles = Math.floor(diff / step) + 1;
  const candidate = addMonths(entry.inicioCobranca, nextCycles * step);
  if (entry.fimCobranca && diffMonths(candidate, entry.fimCobranca) > 0) {
    return null;
  }
  return candidate;
}

export function computeExpensesView(
  snapshot: VaultFinanceSnapshot,
  targetMonth: MonthKey,
  settings: CoinVaultSettings,
  filters: ExpensesFilterState
): ExpensesViewSummary {
  const primaryOwner = settings.primaryOwner.trim() || "Titular";
  const primaryNorm = normalize(primaryOwner);

  const closeSummary = computeMonthlyClose(snapshot, targetMonth, settings);

  const cardByName = new Map<string, CardNote>();
  for (const card of snapshot.cards) {
    cardByName.set(normalize(card.nome), card);
    cardByName.set(normalize(card.basename), card);
  }

  // First build enriched rows for ALL entries to compute dynamic facet counts cleanly
  const allRows: ExpenseRowItem[] = [];
  for (const entry of snapshot.entries) {
    const state = getEntryMonthState(entry, targetMonth);
    const step = getFrequencyStepMonths(entry.periodicidade);
    const isFinished =
      (entry.totalParcelas > 0 &&
        !state.active &&
        (state.remainingInstallmentsFromMonth ?? 0) === 0) ||
      (entry.fimCobranca !== null &&
        diffMonths(targetMonth, entry.fimCobranca) > 0);
    const isPaused = !entry.ativo && !isFinished;

    if (!filters.showInactive && (isFinished || isPaused)) {
      continue;
    }

    const monthlyEquivalentCents = Math.round(entry.valorParcelaCents / step);
    const annualizedCents = Math.round((entry.valorParcelaCents * 12) / step);
    const progressPct =
      state.currentInstallment && state.effectiveTotalInstallments
        ? Math.min(
            100,
            Math.round(
              (state.currentInstallment / state.effectiveTotalInstallments) * 100
            )
          )
        : isFinished
          ? 100
          : 0;

    const effectiveCentsForSplit = state.active
      ? state.amountCents
      : entry.valorParcelaCents;
    const shares = splitEntryByOwner(entry, effectiveCentsForSplit, primaryOwner);
    let personalCents = 0;
    let thirdPartyCents = 0;
    for (const [person, share] of Object.entries(shares)) {
      if (normalize(person) === primaryNorm) personalCents += share;
      else thirdPartyCents += share;
    }

    const isOffCycleThisMonth = !state.active && !isFinished && !isPaused;
    const nextBillingMonth = computeNextBillingMonth(entry, targetMonth, state);

    allRows.push({
      entry,
      state,
      monthlyEquivalentCents,
      annualizedCents,
      progressPct,
      personalCents: state.active ? personalCents : 0,
      thirdPartyCents: state.active ? thirdPartyCents : 0,
      isOffCycleThisMonth,
      nextBillingMonth,
      isFinished,
    });
  }

  // Facet counts computed before applying subtype/card/owner filters
  const subtypeCounts: Record<EntrySubtype | "all", number> = {
    all: allRows.length,
    parcelado: 0,
    assinatura: 0,
    hq_manga: 0,
    fixa: 0,
    emprestimo: 0,
    avulso: 0,
  };
  const cardCountMap = new Map<string, number>();
  const ownerCountMap = new Map<string, number>();

  for (const row of allRows) {
    subtypeCounts[row.entry.subtipo] += 1;
    if (row.entry.meioPagamento) {
      const m = row.entry.meioPagamento;
      cardCountMap.set(m, (cardCountMap.get(m) ?? 0) + 1);
    }
    const owners =
      row.entry.divisao && Object.keys(row.entry.divisao).length > 0
        ? Object.keys(row.entry.divisao)
        : [row.entry.responsavel || primaryOwner];
    for (const o of owners) {
      ownerCountMap.set(o, (ownerCountMap.get(o) ?? 0) + 1);
    }
  }

  const cardCounts = [...cardCountMap.entries()]
    .map(([name, count]) => {
      const card = cardByName.get(normalize(name));
      return {
        name,
        count,
        color: resolveInstitutionColor(
          card ? `${card.nome} ${card.instituicao}` : name,
          card?.cor ?? null
        ),
      };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const ownerCounts = [...ownerCountMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => {
      if (normalize(a.name) === primaryNorm) return -1;
      if (normalize(b.name) === primaryNorm) return 1;
      return b.count - a.count || a.name.localeCompare(b.name);
    });

  // Apply user filters
  const searchNorm = normalize(filters.search);
  const filtered = allRows.filter((row) => {
    if (filters.subtype !== "all" && row.entry.subtipo !== filters.subtype) {
      return false;
    }
    if (
      filters.card &&
      normalize(row.entry.meioPagamento) !== normalize(filters.card)
    ) {
      return false;
    }
    if (filters.owner) {
      const targetOwner = normalize(filters.owner);
      const inSplit =
        row.entry.divisao &&
        Object.keys(row.entry.divisao).some((k) => normalize(k) === targetOwner);
      const isDirect = normalize(row.entry.responsavel) === targetOwner;
      if (!inSplit && !isDirect) return false;
    }
    if (searchNorm) {
      const haystack = [
        row.entry.nome,
        row.entry.categoria,
        row.entry.meioPagamento,
        row.entry.responsavel,
        row.entry.editora ?? "",
        row.entry.loja ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(searchNorm)) return false;
    }
    return true;
  });

  // Group sections
  const cardGroupMap = new Map<string, InstallmentCardGroup>();
  const subscriptions: ExpenseRowItem[] = [];
  const hqMangas: ExpenseRowItem[] = [];
  const fixedBills: ExpenseRowItem[] = [];
  const loans: ExpenseRowItem[] = [];

  for (const row of filtered) {
    if (row.entry.subtipo === "parcelado" || row.entry.subtipo === "avulso") {
      const key = row.entry.meioPagamento || "Sem cartão";
      let group = cardGroupMap.get(key);
      if (!group) {
        const card = cardByName.get(normalize(key));
        group = {
          cardName: key,
          color: resolveInstitutionColor(
            card ? `${card.nome} ${card.instituicao}` : key,
            card?.cor ?? null
          ),
          monthlySubtotalCents: 0,
          remainingSubtotalCents: 0,
          items: [],
        };
        cardGroupMap.set(key, group);
      }
      group.items.push(row);
      group.monthlySubtotalCents += row.state.amountCents;
      group.remainingSubtotalCents += row.state.remainingTotalCentsFromMonth;
    } else if (row.entry.subtipo === "assinatura") {
      subscriptions.push(row);
    } else if (row.entry.subtipo === "hq_manga") {
      hqMangas.push(row);
    } else if (row.entry.subtipo === "emprestimo") {
      loans.push(row);
    } else {
      fixedBills.push(row);
    }
  }

  for (const group of cardGroupMap.values()) {
    group.items.sort(
      (a, b) =>
        b.state.remainingTotalCentsFromMonth -
          a.state.remainingTotalCentsFromMonth ||
        b.entry.valorParcelaCents - a.entry.valorParcelaCents
    );
  }

  const installmentsByCard = [...cardGroupMap.values()].sort(
    (a, b) =>
      b.remainingSubtotalCents - a.remainingSubtotalCents ||
      a.cardName.localeCompare(b.cardName)
  );
  subscriptions.sort((a, b) => b.entry.valorParcelaCents - a.entry.valorParcelaCents);
  hqMangas.sort((a, b) => b.entry.valorParcelaCents - a.entry.valorParcelaCents);
  fixedBills.sort((a, b) => b.entry.valorParcelaCents - a.entry.valorParcelaCents);
  loans.sort(
    (a, b) =>
      b.state.remainingTotalCentsFromMonth -
      a.state.remainingTotalCentsFromMonth
  );

  // KPIs over filtered items (exclude payroll-deducted loans from double-counted monthly expenses)
  const totalMonthlyActiveCents = sumCents(
    filtered.filter((r) => !r.entry.descontadoEmFolha).map((r) => r.state.amountCents)
  );
  const personalMonthlyActiveCents = sumCents(
    filtered.filter((r) => !r.entry.descontadoEmFolha).map((r) => r.personalCents)
  );
  const thirdPartyMonthlyActiveCents = sumCents(
    filtered.filter((r) => !r.entry.descontadoEmFolha).map((r) => r.thirdPartyCents)
  );

  const installmentAndLoanRows = filtered.filter(
    (r) => r.entry.totalParcelas > 0 && !r.isFinished && r.entry.ativo
  );
  const totalRemainingInstallmentsCents = sumCents(
    installmentAndLoanRows.map((r) => r.state.remainingTotalCentsFromMonth)
  );

  const activeSubs = subscriptions.filter((r) => r.entry.ativo && !r.isFinished);
  const subscriptionsMonthlyCents = sumCents(
    activeSubs.map((r) => r.monthlyEquivalentCents)
  );
  const subscriptionsAnnualizedCents = sumCents(
    activeSubs.map((r) => r.annualizedCents)
  );

  const activeHqs = hqMangas.filter((r) => r.entry.ativo && !r.isFinished);
  const hqMangaMonthlyActiveCents = sumCents(
    activeHqs.map((r) => r.state.amountCents)
  );
  const hqMangaMonthlyAverageCents = sumCents(
    activeHqs.map((r) => r.monthlyEquivalentCents)
  );
  const hqMangaSalaryPct =
    closeSummary.totalIncomeCents > 0
      ? Math.round(
          (hqMangaMonthlyAverageCents / closeSummary.totalIncomeCents) * 1000
        ) / 10
      : 0;

  return {
    month: targetMonth,
    lastReviewDate: closeSummary.lastReviewDate,
    updatedSurplusCents: closeSummary.monthlySurplusCents,
    totalMonthlyActiveCents,
    personalMonthlyActiveCents,
    thirdPartyMonthlyActiveCents,
    totalRemainingInstallmentsCents,
    activeInstallmentsCount: installmentAndLoanRows.length,
    subscriptionsMonthlyCents,
    subscriptionsAnnualizedCents,
    hqMangaMonthlyActiveCents,
    hqMangaMonthlyAverageCents,
    hqMangaSalaryPct,
    installmentsByCard,
    subscriptions,
    hqMangas,
    fixedBills,
    loans,
    subtypeCounts,
    cardCounts,
    ownerCounts,
    totalMatchedCount: filtered.length,
  };
}

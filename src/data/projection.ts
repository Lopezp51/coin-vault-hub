import type {
  CardNote,
  Cents,
  CoinVaultSettings,
  EntryNote,
  MonthKey,
  VaultFinanceSnapshot,
} from "../types";
import {
  addMonths,
  formatMonthKey,
  getCurrentMonthKey,
  getMonthRange,
  parseMonthKey,
} from "./dates";
import { getEntryMonthState, splitEntryByOwner } from "./installments";
import { sumCents, toCents } from "./money";
import type { ActiveSimulationOverlay } from "./simulator";
import { resolveInstitutionColor } from "./themes";

export type ProjectionWindowMode = "rolling" | "calendar";
export type ProjectionLens = "consolidated" | "personal" | "third_party";

export interface ProjectionChildRow {
  entry: EntryNote;
  monthlyCents: Cents[];
  annualTotalCents: Cents;
  installmentLabels: Array<string | null>;
}

export interface ProjectionRowGroup {
  id: string;
  label: string;
  kind: "card" | "fixed" | "loan" | "other" | "person";
  color: string | null;
  monthlyCents: Cents[];
  annualTotalCents: Cents;
  items: ProjectionChildRow[];
}

export interface ReliefMonthInfo {
  freedCents: Cents;
  names: string[];
}

export interface ProjectionMatrix {
  months: MonthKey[];
  currentMonth: MonthKey;
  windowMode: ProjectionWindowMode;
  lens: ProjectionLens;
  groups: ProjectionRowGroup[];
  peopleRows: ProjectionRowGroup[];
  grossByMonthCents: Cents[];
  thirdPartyByMonthCents: Cents[];
  personalByMonthCents: Cents[];
  incomeByMonthCents: Cents[];
  surplusByMonthCents: Cents[];
  simulatedDeltaByMonthCents: Cents[];
  simulatedSurplusByMonthCents: Cents[];
  reliefByMonth: Record<MonthKey, ReliefMonthInfo>;
  annualGrossCents: Cents;
  annualThirdPartyCents: Cents;
  annualPersonalCents: Cents;
  annualIncomeCents: Cents;
  annualSurplusCents: Cents;
  annualSimulatedDeltaCents: Cents;
  averageMonthlySurplusCents: Cents;
  bestSurplusMonth: { month: MonthKey; surplusCents: Cents } | null;
  tightestSurplusMonth: { month: MonthKey; surplusCents: Cents } | null;
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function resolveProjectionMonths(
  anchorMonth: MonthKey,
  windowMode: ProjectionWindowMode
): MonthKey[] {
  if (windowMode === "calendar") {
    const parsed = parseMonthKey(anchorMonth);
    const year = parsed?.year ?? new Date().getFullYear();
    return getMonthRange(formatMonthKey(year, 1), 12);
  }
  return getMonthRange(anchorMonth, 12);
}

export function computeProjectionMatrix(
  snapshot: VaultFinanceSnapshot,
  anchorMonth: MonthKey,
  settings: CoinVaultSettings,
  windowMode: ProjectionWindowMode = "rolling",
  lens: ProjectionLens = "consolidated",
  simulation: ActiveSimulationOverlay | null = null,
  referenceMonth: MonthKey = getCurrentMonthKey()
): ProjectionMatrix {
  const months = resolveProjectionMonths(anchorMonth, windowMode);
  const primaryOwner = settings.primaryOwner.trim() || "Titular";
  const primaryNorm = normalize(primaryOwner);

  const cardByName = new Map<string, CardNote>();
  for (const card of snapshot.cards) {
    cardByName.set(normalize(card.nome), card);
    cardByName.set(normalize(card.basename), card);
  }

  // Fallback salary: latest close note with salary > 0, else settings.defaultMonthlySalary
  const latestSalaryCents =
    snapshot.closes.find((c) => c.salarioLiquidoCents > 0)?.salarioLiquidoCents ??
    toCents(settings.defaultMonthlySalary);

  const closeByMonth = new Map(snapshot.closes.map((c) => [c.mes, c]));

  // Payroll-deducted loans (Consignado): when active at anchorMonth and ending inside the
  // 12m window, the freed payroll deduction increases net income from the month after endMonth!
  const payrollLoans = snapshot.entries.filter(
    (e) => e.descontadoEmFolha && e.totalParcelas > 0 && e.ativo
  );

  const incomeByMonthCents: Cents[] = months.map((m) => {
    const close = closeByMonth.get(m);
    const baseIncome = close
      ? (close.salarioLiquidoCents || latestSalaryCents) +
        sumCents(close.rendasExtras.map((r) => r.valorCents))
      : latestSalaryCents;

    // If no explicit close note overrides future salary, automatically reflect payroll loan payoff boost
    let payrollBoost = 0;
    if (!close) {
      for (const loan of payrollLoans) {
        const anchorState = getEntryMonthState(loan, anchorMonth);
        const monthState = getEntryMonthState(loan, m);
        if (
          anchorState.endMonth &&
          anchorState.remainingInstallmentsFromMonth !== null &&
          anchorState.remainingInstallmentsFromMonth > 0 &&
          !monthState.active &&
          (monthState.remainingInstallmentsFromMonth ?? 0) === 0
        ) {
          payrollBoost += loan.valorParcelaCents;
        }
      }
    }
    return baseIncome + payrollBoost;
  });

  const grossByMonthCents: Cents[] = Array.from({ length: 12 }, () => 0);
  const thirdPartyByMonthCents: Cents[] = Array.from({ length: 12 }, () => 0);
  const personalByMonthCents: Cents[] = Array.from({ length: 12 }, () => 0);

  // Add explicit monthly invoice adjustments from closes
  const adjByCardAndMonth = new Map<string, Cents[]>();
  months.forEach((m, idx) => {
    const close = closeByMonth.get(m);
    if (!close) return;
    for (const [cardName, adjCents] of Object.entries(close.ajustesFaturaCents)) {
      if (adjCents === 0) continue;
      const key = normalize(cardName);
      let arr = adjByCardAndMonth.get(key);
      if (!arr) {
        arr = Array.from({ length: 12 }, () => 0);
        adjByCardAndMonth.set(key, arr);
      }
      arr[idx] = (arr[idx] ?? 0) + adjCents;
      grossByMonthCents[idx] = (grossByMonthCents[idx] ?? 0) + adjCents;
      personalByMonthCents[idx] = (personalByMonthCents[idx] ?? 0) + adjCents;
    }
  });

  const groupMap = new Map<string, ProjectionRowGroup>();
  const peopleMap = new Map<string, ProjectionRowGroup>();

  const ensureGroup = (
    id: string,
    label: string,
    kind: ProjectionRowGroup["kind"],
    color: string | null
  ): ProjectionRowGroup => {
    let g = groupMap.get(id);
    if (!g) {
      g = {
        id,
        label,
        kind,
        color,
        monthlyCents: Array.from({ length: 12 }, () => 0),
        annualTotalCents: 0,
        items: [],
      };
      groupMap.set(id, g);
    }
    return g;
  };

  const ensurePersonRow = (personName: string): ProjectionRowGroup => {
    const key = `person:${normalize(personName)}`;
    let p = peopleMap.get(key);
    if (!p) {
      p = {
        id: key,
        label: personName,
        kind: "person",
        color: "#38bdf8",
        monthlyCents: Array.from({ length: 12 }, () => 0),
        annualTotalCents: 0,
        items: [],
      };
      peopleMap.set(key, p);
    }
    return p;
  };

  // Evaluate each entry across the 12 months
  for (const entry of snapshot.entries) {
    // Payroll-deducted loans (Consignado) don't double-deduct from net salary
    if (entry.descontadoEmFolha) continue;

    const itemGross: Cents[] = Array.from({ length: 12 }, () => 0);
    const itemPersonal: Cents[] = Array.from({ length: 12 }, () => 0);
    const itemThird: Cents[] = Array.from({ length: 12 }, () => 0);
    const labels: Array<string | null> = Array.from({ length: 12 }, () => null);
    const personSeries = new Map<string, Cents[]>();

    let hasAnyActive = false;

    months.forEach((m, idx) => {
      const state = getEntryMonthState(entry, m);
      if (!state.active || state.amountCents === 0) return;
      hasAnyActive = true;
      itemGross[idx] = state.amountCents;
      labels[idx] =
        state.currentInstallment && state.effectiveTotalInstallments
          ? `${state.currentInstallment}/${state.effectiveTotalInstallments}`
          : null;

      const shares = splitEntryByOwner(entry, state.amountCents, primaryOwner);
      let pCents = 0;
      let tCents = 0;
      for (const [person, share] of Object.entries(shares)) {
        if (normalize(person) === primaryNorm) {
          pCents += share;
        } else {
          tCents += share;
          let arr = personSeries.get(person);
          if (!arr) {
            arr = Array.from({ length: 12 }, () => 0);
            personSeries.set(person, arr);
          }
          arr[idx] = (arr[idx] ?? 0) + share;
        }
      }

      itemPersonal[idx] = pCents;
      itemThird[idx] = tCents;
      grossByMonthCents[idx] = (grossByMonthCents[idx] ?? 0) + state.amountCents;
      personalByMonthCents[idx] = (personalByMonthCents[idx] ?? 0) + pCents;
      thirdPartyByMonthCents[idx] = (thirdPartyByMonthCents[idx] ?? 0) + tCents;
    });

    if (!hasAnyActive) continue;

    // Populate dedicated people rows
    for (const [personName, series] of personSeries.entries()) {
      const pRow = ensurePersonRow(personName);
      const total = sumCents(series);
      pRow.items.push({
        entry,
        monthlyCents: series,
        annualTotalCents: total,
        installmentLabels: labels,
      });
      for (let i = 0; i < 12; i++) {
        pRow.monthlyCents[i] = (pRow.monthlyCents[i] ?? 0) + (series[i] ?? 0);
      }
      pRow.annualTotalCents += total;
    }

    // Select series according to active lens
    const lensSeries =
      lens === "personal"
        ? itemPersonal
        : lens === "third_party"
          ? itemThird
          : itemGross;
    const lensTotal = sumCents(lensSeries);
    if (lensTotal === 0) continue;

    const matchedCard = entry.meioPagamento
      ? cardByName.get(normalize(entry.meioPagamento)) ?? null
      : null;

    let group: ProjectionRowGroup;
    if (matchedCard) {
      group = ensureGroup(
        `card:${normalize(matchedCard.nome)}`,
        matchedCard.nome,
        "card",
        resolveInstitutionColor(
          `${matchedCard.nome} ${matchedCard.instituicao}`,
          matchedCard.cor
        )
      );
    } else if (entry.subtipo === "emprestimo") {
      group = ensureGroup("loans", "Empréstimos", "loan", "#f59e0b");
    } else if (entry.subtipo === "fixa") {
      group = ensureGroup("fixed", "Contas Fixas", "fixed", "#10b981");
    } else {
      group = ensureGroup("other", "Outros", "other", null);
    }

    group.items.push({
      entry,
      monthlyCents: lensSeries,
      annualTotalCents: lensTotal,
      installmentLabels: labels,
    });
    for (let i = 0; i < 12; i++) {
      group.monthlyCents[i] =
        (group.monthlyCents[i] ?? 0) + (lensSeries[i] ?? 0);
    }
    group.annualTotalCents += lensTotal;
  }

  // Merge invoice adjustments into card groups when lens includes personal
  if (lens !== "third_party") {
    for (const [cardKey, adjArr] of adjByCardAndMonth.entries()) {
      const card = cardByName.get(cardKey);
      if (!card) continue;
      const g = ensureGroup(
        `card:${normalize(card.nome)}`,
        card.nome,
        "card",
        resolveInstitutionColor(`${card.nome} ${card.instituicao}`, card.cor)
      );
      for (let i = 0; i < 12; i++) {
        const v = adjArr[i] ?? 0;
        g.monthlyCents[i] = (g.monthlyCents[i] ?? 0) + v;
        g.annualTotalCents += v;
      }
    }
  }

  for (const g of groupMap.values()) {
    g.items.sort((a, b) => b.annualTotalCents - a.annualTotalCents);
  }
  for (const p of peopleMap.values()) {
    p.items.sort((a, b) => b.annualTotalCents - a.annualTotalCents);
  }

  const groups = [...groupMap.values()].sort(
    (a, b) => b.annualTotalCents - a.annualTotalCents
  );
  const peopleRows = [...peopleMap.values()].sort(
    (a, b) => b.annualTotalCents - a.annualTotalCents
  );

  // Compute relief events inside the 12-month window
  // (when an installment's final month is month[i-1], month[i] feels the relief!)
  const reliefByMonth: Record<MonthKey, ReliefMonthInfo> = {};
  for (const m of months) {
    const prevMonth = addMonths(m, -1);
    let freedCents = 0;
    const names: string[] = [];
    for (const entry of snapshot.entries) {
      if (entry.totalParcelas <= 0) continue;
      const prevState = getEntryMonthState(entry, prevMonth);
      if (prevState.active && prevState.isFinalMonth) {
        freedCents += prevState.amountCents;
        names.push(entry.nome);
      }
    }
    if (freedCents > 0) {
      reliefByMonth[m] = { freedCents, names };
    }
  }

  const surplusByMonthCents = months.map(
    (_, idx) => (incomeByMonthCents[idx] ?? 0) - (personalByMonthCents[idx] ?? 0)
  );

  const simulatedDeltaByMonthCents = months.map((m) =>
    simulation ? (simulation.byMonthCents[m] ?? 0) : 0
  );

  const simulatedSurplusByMonthCents = months.map(
    (_, idx) =>
      (surplusByMonthCents[idx] ?? 0) - (simulatedDeltaByMonthCents[idx] ?? 0)
  );

  const annualGrossCents = sumCents(grossByMonthCents);
  const annualThirdPartyCents = sumCents(thirdPartyByMonthCents);
  const annualPersonalCents = sumCents(personalByMonthCents);
  const annualIncomeCents = sumCents(incomeByMonthCents);
  const annualSurplusCents = sumCents(surplusByMonthCents);
  const annualSimulatedDeltaCents = sumCents(simulatedDeltaByMonthCents);
  const averageMonthlySurplusCents = Math.round(annualSurplusCents / 12);

  let bestSurplusMonth: { month: MonthKey; surplusCents: Cents } | null = null;
  let tightestSurplusMonth: { month: MonthKey; surplusCents: Cents } | null =
    null;

  months.forEach((m, idx) => {
    const s = simulation
      ? (simulatedSurplusByMonthCents[idx] ?? 0)
      : (surplusByMonthCents[idx] ?? 0);
    if (!bestSurplusMonth || s > bestSurplusMonth.surplusCents) {
      bestSurplusMonth = { month: m, surplusCents: s };
    }
    if (!tightestSurplusMonth || s < tightestSurplusMonth.surplusCents) {
      tightestSurplusMonth = { month: m, surplusCents: s };
    }
  });

  return {
    months,
    currentMonth: referenceMonth,
    windowMode,
    lens,
    groups,
    peopleRows,
    grossByMonthCents,
    thirdPartyByMonthCents,
    personalByMonthCents,
    incomeByMonthCents,
    surplusByMonthCents,
    simulatedDeltaByMonthCents,
    simulatedSurplusByMonthCents,
    reliefByMonth,
    annualGrossCents,
    annualThirdPartyCents,
    annualPersonalCents,
    annualIncomeCents,
    annualSurplusCents,
    annualSimulatedDeltaCents,
    averageMonthlySurplusCents,
    bestSurplusMonth,
    tightestSurplusMonth,
  };
}

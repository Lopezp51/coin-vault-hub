import type {
  CardNote,
  Cents,
  CoinVaultSettings,
  EntryNote,
  MonthKey,
  MonthlyCloseNote,
  ResolvedCurrency,
  ResolvedLanguage,
  VaultFinanceSnapshot,
} from "../types";
import { addMonths, resolveEffectiveDueDate } from "./dates";
import {
  getEntryMonthState,
  splitEntryByOwner,
  type EntryMonthState,
} from "./installments";
import { formatCurrency, sumCents, toCents } from "./money";
import { resolveInstitutionColor } from "./themes";

export type BillDueStatus =
  | "paid"
  | "overdue"
  | "due_soon"
  | "upcoming"
  | "no_date";

export interface MonthlyBillItem {
  entry: EntryNote;
  state: EntryMonthState;
  amountCents: Cents;
  ownerShares: Record<string, Cents>;
  personalCents: Cents;
  thirdPartyCents: Cents;
}

export interface MonthlyBillGroup {
  id: string;
  kind: "card" | "fixed" | "loan" | "other";
  title: string;
  subtitle: string | null;
  card: CardNote | null;
  dueDay: number | null;
  closingDay: number | null;
  color: string | null;
  items: MonthlyBillItem[];
  adjustmentCents: Cents;
  grossCents: Cents;
  personalCents: Cents;
  thirdPartyCents: Cents;
  isPaid: boolean;
  dueStatus: BillDueStatus;
  daysUntilDue: number | null;
}

export interface PersonMonthlyItem {
  entryName: string;
  cardName: string;
  installmentLabel: string | null;
  shareCents: Cents;
  entryPath: string;
}

export interface PersonMonthlySummary {
  name: string;
  totalCents: Cents;
  isSettled: boolean;
  items: PersonMonthlyItem[];
}

export interface UpcomingReliefItem {
  entryName: string;
  cardName: string;
  amountCents: Cents;
  personalCents: Cents;
  responsavel: string;
}

export interface UpcomingReliefMonth {
  month: MonthKey;
  totalFreedCents: Cents;
  personalFreedCents: Cents;
  items: UpcomingReliefItem[];
}

export interface CategoryMonthlySummary {
  category: string;
  totalCents: Cents;
  personalCents: Cents;
  pct: number;
  count: number;
}

export interface MonthlyCloseSummary {
  month: MonthKey;
  closeNote: MonthlyCloseNote | null;
  lastReviewDate: string | null;
  salaryCents: Cents;
  extraIncomeCents: Cents;
  totalIncomeCents: Cents;
  totalAccountBalanceCents: Cents;
  bills: MonthlyBillGroup[];
  grossExpensesCents: Cents;
  personalExpensesCents: Cents;
  thirdPartyTotalCents: Cents;
  thirdPartySettledCents: Cents;
  thirdPartyPendingCents: Cents;
  paidGrossCents: Cents;
  pendingGrossCents: Cents;
  paidBillsCount: number;
  totalBillsCount: number;
  monthlySurplusCents: Cents;
  incomeCommitmentPct: number;
  projectedBalanceAfterPendingCents: Cents;
  projectedBalanceWithReimbursementsCents: Cents;
  peopleBreakdown: PersonMonthlySummary[];
  categoryBreakdown: CategoryMonthlySummary[];
  upcomingReliefs: UpcomingReliefMonth[];
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase();
}

function computeDueStatus(
  isPaid: boolean,
  dueDay: number | null,
  month: MonthKey,
  referenceDate: Date,
  previousBusinessDay = false
): { dueStatus: BillDueStatus; daysUntilDue: number | null; effectiveDueDay: number | null } {
  if (dueDay === null) {
    return {
      dueStatus: isPaid ? "paid" : "no_date",
      daysUntilDue: null,
      effectiveDueDay: null,
    };
  }

  const dueDate = resolveEffectiveDueDate(month, dueDay, previousBusinessDay);
  if (!dueDate) {
    return {
      dueStatus: isPaid ? "paid" : "no_date",
      daysUntilDue: null,
      effectiveDueDay: dueDay,
    };
  }
  const effectiveDueDay = dueDate.getDate();
  if (isPaid) return { dueStatus: "paid", daysUntilDue: null, effectiveDueDay };

  const refDay = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const days = Math.round((dueDate.getTime() - refDay.getTime()) / 86_400_000);

  if (days < 0) return { dueStatus: "overdue", daysUntilDue: days, effectiveDueDay };
  if (days <= 4) return { dueStatus: "due_soon", daysUntilDue: days, effectiveDueDay };
  return { dueStatus: "upcoming", daysUntilDue: days, effectiveDueDay };
}

export function computeMonthlyClose(
  snapshot: VaultFinanceSnapshot,
  targetMonth: MonthKey,
  settings: CoinVaultSettings,
  referenceDate: Date = new Date()
): MonthlyCloseSummary {
  const primaryOwner = settings.primaryOwner.trim() || "Titular";
  const primaryNorm = normalizeName(primaryOwner);

  const closeNote =
    snapshot.closes.find((c) => c.mes === targetMonth) ?? null;

  const salaryCents =
    closeNote !== null
      ? closeNote.salarioLiquidoCents
      : toCents(settings.defaultMonthlySalary);
  const extraIncomeCents = closeNote
    ? sumCents(closeNote.rendasExtras.map((r) => r.valorCents))
    : 0;
  const totalIncomeCents = salaryCents + extraIncomeCents;

  const totalAccountBalanceCents = sumCents(
    snapshot.accounts
      .filter((a) => a.ativo && a.incluirNoTotal)
      .map((a) => a.saldoAtualCents)
  );

  // Lookup map for cards by normalized name & basename
  const cardByName = new Map<string, CardNote>();
  for (const card of snapshot.cards) {
    cardByName.set(normalizeName(card.nome), card);
    cardByName.set(normalizeName(card.basename), card);
  }

  const paidSet = new Set(
    (closeNote?.pagos ?? []).map((p) => normalizeName(p))
  );
  const settledSet = new Set(
    (closeNote?.terceirosAcertados ?? []).map((p) => normalizeName(p))
  );

  // Build bill groups: cards grouped together, non-card entries as individual bills
  const cardGroups = new Map<string, MonthlyBillGroup>();
  const standaloneBills: MonthlyBillGroup[] = [];
  const peopleMap = new Map<string, PersonMonthlySummary>();
  const categoryMap = new Map<string, { totalCents: Cents; personalCents: Cents; count: number }>();

  const ensureCardGroup = (card: CardNote): MonthlyBillGroup => {
    const key = normalizeName(card.nome);
    let group = cardGroups.get(key);
    if (!group) {
      const adjustmentCents = closeNote?.ajustesFaturaCents[card.nome] ?? 0;
      const isPaid = paidSet.has(key);
      const { dueStatus, daysUntilDue } = computeDueStatus(
        isPaid,
        card.diaVencimento,
        targetMonth,
        referenceDate
      );
      group = {
        id: card.nome,
        kind: "card",
        title: card.nome,
        subtitle: card.instituicao !== card.nome ? card.instituicao : null,
        card,
        dueDay: card.diaVencimento,
        closingDay: card.diaFechamento,
        color: resolveInstitutionColor(
          `${card.nome} ${card.instituicao}`,
          card.cor
        ),
        items: [],
        adjustmentCents,
        grossCents: adjustmentCents,
        personalCents: adjustmentCents,
        thirdPartyCents: 0,
        isPaid,
        dueStatus,
        daysUntilDue,
      };
      cardGroups.set(key, group);
    }
    return group;
  };

  for (const entry of snapshot.entries) {
    // Payroll-deducted loans (Consignado) are already subtracted from net salary,
    // so skip adding them as a payable monthly expense (they remain visible in Expenses & Reliefs).
    if (entry.descontadoEmFolha) continue;

    const state = getEntryMonthState(entry, targetMonth);
    if (!state.active || state.amountCents === 0) continue;

    const ownerShares = splitEntryByOwner(
      entry,
      state.amountCents,
      primaryOwner
    );

    let personalCents = 0;
    let thirdPartyCents = 0;

    for (const [person, shareCents] of Object.entries(ownerShares)) {
      if (normalizeName(person) === primaryNorm) {
        personalCents += shareCents;
      } else {
        thirdPartyCents += shareCents;
        const pKey = normalizeName(person);
        let summary = peopleMap.get(pKey);
        if (!summary) {
          summary = {
            name: person,
            totalCents: 0,
            isSettled: settledSet.has(pKey),
            items: [],
          };
          peopleMap.set(pKey, summary);
        }
        summary.totalCents += shareCents;
        summary.items.push({
          entryName: entry.nome,
          cardName: entry.meioPagamento || "-",
          installmentLabel:
            state.currentInstallment && state.effectiveTotalInstallments
              ? `${state.currentInstallment}/${state.effectiveTotalInstallments}`
              : null,
          shareCents,
          entryPath: entry.path,
        });
      }
    }

    const billItem: MonthlyBillItem = {
      entry,
      state,
      amountCents: state.amountCents,
      ownerShares,
      personalCents,
      thirdPartyCents,
    };

    const catName = entry.categoria.trim() || "Geral";
    const catAcc = categoryMap.get(catName) ?? {
      totalCents: 0,
      personalCents: 0,
      count: 0,
    };
    catAcc.totalCents += state.amountCents;
    catAcc.personalCents += personalCents;
    catAcc.count += 1;
    categoryMap.set(catName, catAcc);

    const matchedCard = entry.meioPagamento
      ? cardByName.get(normalizeName(entry.meioPagamento)) ?? null
      : null;

    if (matchedCard) {
      const group = ensureCardGroup(matchedCard);
      group.items.push(billItem);
      group.grossCents += billItem.amountCents;
      group.personalCents += billItem.personalCents;
      group.thirdPartyCents += billItem.thirdPartyCents;
    } else {
      const billKey = normalizeName(entry.nome);
      const isPaid = paidSet.has(billKey);
      const { dueStatus, daysUntilDue, effectiveDueDay } = computeDueStatus(
        isPaid,
        entry.diaVencimento,
        targetMonth,
        referenceDate,
        entry.diaUtilAnterior
      );
      const kind: MonthlyBillGroup["kind"] =
        entry.subtipo === "emprestimo"
          ? "loan"
          : entry.subtipo === "fixa"
            ? "fixed"
            : "other";
      standaloneBills.push({
        id: entry.nome,
        kind,
        title: entry.nome,
        subtitle: entry.meioPagamento || entry.categoria,
        card: null,
        dueDay: effectiveDueDay,
        closingDay: null,
        color: resolveInstitutionColor(entry.meioPagamento || entry.nome, null),
        items: [billItem],
        adjustmentCents: 0,
        grossCents: billItem.amountCents,
        personalCents: billItem.personalCents,
        thirdPartyCents: billItem.thirdPartyCents,
        isPaid,
        dueStatus,
        daysUntilDue,
      });
    }
  }

  // Also include cards that have an explicit manual invoice adjustment this month
  if (closeNote) {
    for (const [cardName, adjCents] of Object.entries(
      closeNote.ajustesFaturaCents
    )) {
      if (adjCents === 0) continue;
      const card = cardByName.get(normalizeName(cardName));
      if (card) {
        ensureCardGroup(card);
      }
    }
  }

  // Sort items inside card groups by descending amount
  for (const group of cardGroups.values()) {
    group.items.sort((a, b) => b.amountCents - a.amountCents);
  }

  const bills: MonthlyBillGroup[] = [
    ...cardGroups.values(),
    ...standaloneBills,
  ].sort((a, b) => {
    const dayA = a.dueDay ?? 99;
    const dayB = b.dueDay ?? 99;
    if (dayA !== dayB) return dayA - dayB;
    return b.grossCents - a.grossCents;
  });

  const grossExpensesCents = sumCents(bills.map((b) => b.grossCents));
  const personalExpensesCents = sumCents(bills.map((b) => b.personalCents));
  const thirdPartyTotalCents = sumCents(bills.map((b) => b.thirdPartyCents));

  const paidBills = bills.filter((b) => b.isPaid);
  const pendingBills = bills.filter((b) => !b.isPaid);
  const paidGrossCents = sumCents(paidBills.map((b) => b.grossCents));
  const pendingGrossCents = sumCents(pendingBills.map((b) => b.grossCents));

  const peopleBreakdown = [...peopleMap.values()].sort(
    (a, b) => b.totalCents - a.totalCents
  );
  const thirdPartySettledCents = sumCents(
    peopleBreakdown.filter((p) => p.isSettled).map((p) => p.totalCents)
  );
  const thirdPartyPendingCents = sumCents(
    peopleBreakdown.filter((p) => !p.isSettled).map((p) => p.totalCents)
  );

  const monthlySurplusCents = totalIncomeCents - personalExpensesCents;
  const incomeCommitmentPct =
    totalIncomeCents > 0
      ? Math.round((personalExpensesCents / totalIncomeCents) * 1000) / 10
      : 0;

  const projectedBalanceAfterPendingCents =
    totalAccountBalanceCents - pendingGrossCents;
  const projectedBalanceWithReimbursementsCents =
    projectedBalanceAfterPendingCents + thirdPartyPendingCents;

  // Upcoming financial reliefs: detect installments whose final month is within [targetMonth .. +5]
  // Relief is felt in the month right AFTER the final installment!
  const reliefByMonth = new Map<MonthKey, UpcomingReliefMonth>();
  for (let offset = 0; offset < 6; offset++) {
    const checkMonth = addMonths(targetMonth, offset);
    const reliefMonth = addMonths(checkMonth, 1);
    for (const entry of snapshot.entries) {
      if (entry.totalParcelas <= 0) continue;
      const state = getEntryMonthState(entry, checkMonth);
      if (!state.active || !state.isFinalMonth) continue;

      const shares = splitEntryByOwner(entry, state.amountCents, primaryOwner);
      let personalFreed = 0;
      for (const [person, share] of Object.entries(shares)) {
        if (normalizeName(person) === primaryNorm) {
          personalFreed += share;
        }
      }

      let bucket = reliefByMonth.get(reliefMonth);
      if (!bucket) {
        bucket = {
          month: reliefMonth,
          totalFreedCents: 0,
          personalFreedCents: 0,
          items: [],
        };
        reliefByMonth.set(reliefMonth, bucket);
      }
      bucket.totalFreedCents += state.amountCents;
      bucket.personalFreedCents += personalFreed;
      bucket.items.push({
        entryName: entry.nome,
        cardName: entry.meioPagamento || "-",
        amountCents: state.amountCents,
        personalCents: personalFreed,
        responsavel: entry.responsavel,
      });
    }
  }

  const upcomingReliefs = [...reliefByMonth.values()].sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  const categoryBreakdown: CategoryMonthlySummary[] = [
    ...categoryMap.entries(),
  ]
    .map(([category, acc]) => ({
      category,
      totalCents: acc.totalCents,
      personalCents: acc.personalCents,
      pct:
        grossExpensesCents > 0
          ? Math.round((acc.totalCents / grossExpensesCents) * 1000) / 10
          : 0,
      count: acc.count,
    }))
    .sort((a, b) => b.totalCents - a.totalCents);

  return {
    month: targetMonth,
    closeNote,
    lastReviewDate: closeNote?.ultimaRevisao ?? null,
    salaryCents,
    extraIncomeCents,
    totalIncomeCents,
    totalAccountBalanceCents,
    bills,
    grossExpensesCents,
    personalExpensesCents,
    thirdPartyTotalCents,
    thirdPartySettledCents,
    thirdPartyPendingCents,
    paidGrossCents,
    pendingGrossCents,
    paidBillsCount: paidBills.length,
    totalBillsCount: bills.length,
    monthlySurplusCents,
    incomeCommitmentPct,
    projectedBalanceAfterPendingCents,
    projectedBalanceWithReimbursementsCents,
    peopleBreakdown,
    categoryBreakdown,
    upcomingReliefs,
  };
}

export function formatThirdPartySummaryText(
  person: PersonMonthlySummary,
  monthLabel: string,
  currency: ResolvedCurrency,
  lang: ResolvedLanguage
): string {
  const header =
    lang === "pt-BR"
      ? `📋 Resumo ${monthLabel} — ${person.name}`
      : `📋 Summary ${monthLabel} — ${person.name}`;
  const lines = person.items.map((item) => {
    const inst = item.installmentLabel ? ` (${item.installmentLabel})` : "";
    const val = formatCurrency(item.shareCents, currency, lang);
    return `• ${item.entryName}${inst}: ${val}`;
  });
  const totalLabel = lang === "pt-BR" ? "Total" : "Total";
  const totalFormatted = formatCurrency(person.totalCents, currency, lang);
  return [header, ...lines, "────────────────────────", `${totalLabel}: ${totalFormatted}`].join("\n");
}

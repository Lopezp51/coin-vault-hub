import type {
  Cents,
  CoinVaultSettings,
  MonthKey,
  ResolvedCurrency,
  ResolvedLanguage,
  VaultFinanceSnapshot,
  WishNote,
} from "../types";
import { formatMonthKey, parseMonthKey } from "./dates";
import { getEntryMonthState, splitEntryByOwner } from "./installments";
import { formatCurrency, sumCents, toCents } from "./money";

export interface AnnualMonthPoint {
  month: MonthKey;
  incomeCents: Cents;
  personalCents: Cents;
  thirdPartyCents: Cents;
  surplusCents: Cents;
}

export interface AnnualBreakdownRow {
  label: string;
  amountCents: Cents;
  pct: number;
  count: number;
}

export interface AnnualAnalyticsReport {
  selectedYear: number;
  availableYears: number[];
  months: AnnualMonthPoint[];
  totalIncomeCents: Cents;
  totalPersonalExpensesCents: Cents;
  totalThirdPartyCents: Cents;
  totalGrossExpensesCents: Cents;
  totalSurplusCents: Cents;
  savingsRatePct: number;
  subscriptionsAnnualCents: Cents;
  hqMangaAnnualCents: Cents;
  topCategories: AnnualBreakdownRow[];
  topPaymentMethods: AnnualBreakdownRow[];
  topThirdParties: AnnualBreakdownRow[];
  achievementsInYear: WishNote[];
  achievementsSpentCents: Cents;
  goalsTotalSavedCents: Cents;
  goalsTotalTargetCents: Cents;
  bestMonth: AnnualMonthPoint | null;
  heaviestMonth: AnnualMonthPoint | null;
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function getAvailableAnalyticsYears(
  snapshot: VaultFinanceSnapshot,
  fallbackYear: number = new Date().getFullYear()
): number[] {
  const years = new Set<number>([fallbackYear]);
  for (const c of snapshot.closes) {
    const p = parseMonthKey(c.mes);
    if (p) years.add(p.year);
  }
  for (const e of snapshot.entries) {
    const p = parseMonthKey(e.inicioCobranca);
    if (p) years.add(p.year);
  }
  for (const w of snapshot.wishes) {
    if (w.anoConquista && w.anoConquista > 1990 && w.anoConquista < 2200) {
      years.add(w.anoConquista);
    }
  }
  return [...years].sort((a, b) => b - a);
}

export function computeAnnualAnalytics(
  snapshot: VaultFinanceSnapshot,
  year: number,
  settings: CoinVaultSettings
): AnnualAnalyticsReport {
  const availableYears = getAvailableAnalyticsYears(snapshot, year);
  const primaryOwner = settings.primaryOwner.trim() || "Titular";
  const primaryNorm = normalize(primaryOwner);

  const closeByMonth = new Map(snapshot.closes.map((c) => [c.mes, c]));
  const latestSalaryCents =
    snapshot.closes.find((c) => c.salarioLiquidoCents > 0)?.salarioLiquidoCents ??
    toCents(settings.defaultMonthlySalary);

  const months: AnnualMonthPoint[] = [];
  const catMap = new Map<string, { cents: Cents; count: number }>();
  const cardMap = new Map<string, { cents: Cents; count: number }>();
  const peopleMap = new Map<string, { cents: Cents; count: number }>();

  let subscriptionsAnnualCents = 0;
  let hqMangaAnnualCents = 0;

  for (let m = 1; m <= 12; m++) {
    const monthKey = formatMonthKey(year, m);
    const close = closeByMonth.get(monthKey);
    const incomeCents = close
      ? (close.salarioLiquidoCents || latestSalaryCents) +
        sumCents(close.rendasExtras.map((r) => r.valorCents))
      : latestSalaryCents;

    let personalCents = 0;
    let thirdPartyCents = 0;

    if (close) {
      for (const [cardName, adj] of Object.entries(close.ajustesFaturaCents)) {
        if (adj === 0) continue;
        personalCents += adj;
        const prev = cardMap.get(cardName) ?? { cents: 0, count: 0 };
        prev.cents += adj;
        prev.count += 1;
        cardMap.set(cardName, prev);
      }
    }

    for (const entry of snapshot.entries) {
      if (entry.descontadoEmFolha) continue;
      const state = getEntryMonthState(entry, monthKey);
      if (!state.active || state.amountCents === 0) continue;

      const shares = splitEntryByOwner(entry, state.amountCents, primaryOwner);
      let entryPersonal = 0;
      for (const [person, share] of Object.entries(shares)) {
        if (normalize(person) === primaryNorm) {
          entryPersonal += share;
          personalCents += share;
        } else {
          thirdPartyCents += share;
          const pAcc = peopleMap.get(person) ?? { cents: 0, count: 0 };
          pAcc.cents += share;
          pAcc.count += 1;
          peopleMap.set(person, pAcc);
        }
      }

      if (entryPersonal > 0) {
        const cat = entry.categoria.trim() || "Geral";
        const cAcc = catMap.get(cat) ?? { cents: 0, count: 0 };
        cAcc.cents += entryPersonal;
        cAcc.count += 1;
        catMap.set(cat, cAcc);

        if (entry.subtipo === "assinatura") {
          subscriptionsAnnualCents += entryPersonal;
        } else if (entry.subtipo === "hq_manga") {
          hqMangaAnnualCents += entryPersonal;
        }
      }

      const method = entry.meioPagamento.trim() || "Direto";
      const mAcc = cardMap.get(method) ?? { cents: 0, count: 0 };
      mAcc.cents += state.amountCents;
      mAcc.count += 1;
      cardMap.set(method, mAcc);
    }

    months.push({
      month: monthKey,
      incomeCents,
      personalCents,
      thirdPartyCents,
      surplusCents: incomeCents - personalCents,
    });
  }

  const totalIncomeCents = sumCents(months.map((x) => x.incomeCents));
  const totalPersonalExpensesCents = sumCents(months.map((x) => x.personalCents));
  const totalThirdPartyCents = sumCents(months.map((x) => x.thirdPartyCents));
  const totalGrossExpensesCents = totalPersonalExpensesCents + totalThirdPartyCents;
  const totalSurplusCents = totalIncomeCents - totalPersonalExpensesCents;
  const savingsRatePct =
    totalIncomeCents > 0
      ? Math.round((totalSurplusCents / totalIncomeCents) * 1000) / 10
      : 0;

  const toRows = (
    map: Map<string, { cents: Cents; count: number }>,
    denominator: Cents
  ): AnnualBreakdownRow[] =>
    [...map.entries()]
      .map(([label, acc]) => ({
        label,
        amountCents: acc.cents,
        pct:
          denominator > 0
            ? Math.round((acc.cents / denominator) * 1000) / 10
            : 0,
        count: acc.count,
      }))
      .sort((a, b) => b.amountCents - a.amountCents);

  const achievementsInYear = snapshot.wishes.filter((w) => {
    if (w.status !== "conquistado") return false;
    const yr =
      w.anoConquista ??
      (w.dataCompra ? parseInt(w.dataCompra.slice(0, 4), 10) : null);
    return yr === year;
  });
  const achievementsSpentCents = sumCents(
    achievementsInYear.map((w) =>
      w.precoPagoCents > 0 ? w.precoPagoCents : w.precoEstimadoCents
    )
  );

  const goalsTotalSavedCents = sumCents(
    snapshot.goals.map((g) => g.saldoAtualCents)
  );
  const goalsTotalTargetCents = sumCents(snapshot.goals.map((g) => g.metaCents));

  let bestMonth: AnnualMonthPoint | null = null;
  let heaviestMonth: AnnualMonthPoint | null = null;
  for (const m of months) {
    if (!bestMonth || m.surplusCents > bestMonth.surplusCents) bestMonth = m;
    if (!heaviestMonth || m.personalCents > heaviestMonth.personalCents) {
      heaviestMonth = m;
    }
  }

  return {
    selectedYear: year,
    availableYears,
    months,
    totalIncomeCents,
    totalPersonalExpensesCents,
    totalThirdPartyCents,
    totalGrossExpensesCents,
    totalSurplusCents,
    savingsRatePct,
    subscriptionsAnnualCents,
    hqMangaAnnualCents,
    topCategories: toRows(catMap, totalPersonalExpensesCents).slice(0, 8),
    topPaymentMethods: toRows(cardMap, totalGrossExpensesCents).slice(0, 8),
    topThirdParties: toRows(peopleMap, totalThirdPartyCents),
    achievementsInYear,
    achievementsSpentCents,
    goalsTotalSavedCents,
    goalsTotalTargetCents,
    bestMonth,
    heaviestMonth,
  };
}

export function formatAnalyticsMarkdown(
  report: AnnualAnalyticsReport,
  currency: ResolvedCurrency,
  lang: ResolvedLanguage
): string {
  const fmt = (c: Cents) => formatCurrency(c, currency, lang);
  const isPt = lang === "pt-BR";
  const lines: string[] = [
    `---`,
    `tipo: retrospectiva`,
    `ano: ${report.selectedYear}`,
    `---`,
    ``,
    `# ${isPt ? "Retrospectiva Financeira" : "Annual Finance Wrapped"} — ${report.selectedYear}`,
    ``,
    `## ${isPt ? "Resumo do Ano" : "Year in Review"}`,
    `- **${isPt ? "Renda Total" : "Total Income"}:** ${fmt(report.totalIncomeCents)}`,
    `- **${isPt ? "Despesas Pessoais" : "Personal Expenses"}:** ${fmt(report.totalPersonalExpensesCents)}`,
    `- **${isPt ? "Terceiros / Reembolsos" : "Third-Party Shared"}:** ${fmt(report.totalThirdPartyCents)}`,
    `- **${isPt ? "Sobra Projetada/Real" : "Net Surplus"}:** ${fmt(report.totalSurplusCents)} (${report.savingsRatePct.toFixed(1)}%)`,
    `- **${isPt ? "Assinaturas no Ano" : "Annual Subscriptions"}:** ${fmt(report.subscriptionsAnnualCents)}`,
    `- **${isPt ? "HQs & Mangás no Ano" : "Comics & Manga"}:** ${fmt(report.hqMangaAnnualCents)}`,
    ``,
    `## ${isPt ? "Top Categorias" : "Top Categories"}`,
    ...report.topCategories.map(
      (c) => `- **${c.label}:** ${fmt(c.amountCents)} (${c.pct.toFixed(1)}%)`
    ),
  ];

  if (report.achievementsInYear.length > 0) {
    lines.push(
      ``,
      `## ${isPt ? "Conquistas do Ano" : "Achievements Unlocked"} (${report.achievementsInYear.length} · ${fmt(report.achievementsSpentCents)})`,
      ...report.achievementsInYear.map(
        (w) =>
          `- **${w.nome}** — ${fmt(w.precoPagoCents > 0 ? w.precoPagoCents : w.precoEstimadoCents)}`
      )
    );
  }

  return lines.join("\n") + "\n";
}

import assert from "node:assert/strict";
import test from "node:test";
import { computeAnnualAnalytics, formatAnalyticsMarkdown } from "../src/data/analytics.ts";
import {
  exportEntriesToCsv,
  parseSettingsBackup,
  serializeSettingsBackup,
} from "../src/data/backup.ts";
import { buildObsidianBaseFiles } from "../src/data/basesGenerator.ts";
import { adjustToPreviousBusinessDay, resolveEffectiveDueDate } from "../src/data/dates.ts";
import {
  mapTableToImportItems,
  parseInstallmentSpec,
  parseTabularText,
} from "../src/data/importer.ts";
import { getEntryMonthState } from "../src/data/installments.ts";
import {
  buildLoanPrepaymentSchedule,
  calibrateMonthlyRateFromQuotes,
  computeDiscountedPrepaymentCents,
  simulatePrepayBatch,
} from "../src/data/loans.ts";
import { computeMonthlyClose } from "../src/data/monthlyClose.ts";
import { parseFinanceFrontmatter } from "../src/data/parser.ts";
import { computeProjectionMatrix } from "../src/data/projection.ts";
import { DEFAULT_FOLDERS, DEFAULT_SETTINGS } from "../src/types.ts";

function makeLoanEntry(overrides = {}) {
  return {
    path: "Lançamentos/Empréstimos/Teste.md",
    basename: "Teste",
    nome: "Empréstimo Teste",
    subtipo: "emprestimo",
    valorParcelaCents: 50000,
    totalParcelas: 24,
    inicioCobranca: "2027-01",
    fimCobranca: null,
    parcelasAntecipadas: 0,
    parcelasPagas: 3,
    periodicidade: "mensal",
    meioPagamento: "Banco X",
    diaVencimento: 7,
    taxaJurosMensal: 8.5,
    modoAntecipacao: "qualquer",
    descontadoEmFolha: false,
    diaUtilAnterior: false,
    categoria: "Empréstimo",
    editora: null,
    responsavel: "Titular",
    divisao: null,
    imagem: null,
    url: null,
    loja: null,
    ativo: true,
    tags: [],
    ...overrides,
  };
}

test("loan compound prepayment & rate calibration match exact compound math", () => {
  // Synthetic 5.0% a.m. loan: 400.00 -> 400 / (1.05^20) = 150.76 over 20 months
  const rate1 = calibrateMonthlyRateFromQuotes(40000, 15076, 20);
  assert.ok(rate1 !== null && Math.abs(rate1 - 5.0) < 0.02);

  // Synthetic 8.0% a.m. loan: 500.00 -> 500 / (1.08^12) = 198.56 over 12 months
  const rate2 = calibrateMonthlyRateFromQuotes(50000, 19856, 12);
  assert.ok(rate2 !== null && Math.abs(rate2 - 8.0) < 0.02);

  // Synthetic 2.0% a.m. payroll loan: 1000.00 -> 1000 / 1.02 = 980.39 over 1 month
  const rate3 = calibrateMonthlyRateFromQuotes(100000, 98039, 1);
  assert.ok(rate3 !== null && Math.abs(rate3 - 2.0) < 0.02);

  // Discounted PV for 48th installment of 1000.00 at 2.0% (~48 months ahead = 1440 days)
  // 1000 / (1.02^48) = 386.54
  const pv48 = computeDiscountedPrepaymentCents(100000, 2.0, 48 * 30);
  assert.ok(Math.abs(pv48 - 38654) <= 10);
});

test("loan schedule respects front paid count, back prepayment, and previous business day", () => {
  // 2027-04-25 is Sunday -> should shift to Friday 2027-04-23
  const shifted = resolveEffectiveDueDate("2027-04", 25, true);
  assert.equal(shifted?.getDate(), 23);
  const sat = adjustToPreviousBusinessDay(new Date(2027, 6, 24)); // Saturday
  assert.equal(sat.getDate(), 23);

  const loan = makeLoanEntry();
  // Because parcelasPagas=3, Jan/Feb/Mar 2027 are already settled!
  assert.equal(getEntryMonthState(loan, "2027-01").active, false);
  assert.equal(getEntryMonthState(loan, "2027-03").active, false);
  const aprState = getEntryMonthState(loan, "2027-04");
  assert.equal(aprState.active, true);
  assert.equal(aprState.currentInstallment, 4);

  const schedule = buildLoanPrepaymentSchedule(loan, new Date(2026, 11, 25));
  assert.equal(schedule.openInstallments.length, 21); // 4..24
  assert.equal(schedule.openInstallments[0]?.installmentNumber, 4);
  assert.equal(schedule.openInstallments.at(-1)?.installmentNumber, 24);

  const back2 = simulatePrepayBatch(schedule, "back", 2);
  assert.equal(back2.count, 2);
  assert.ok(back2.savingsPct > 80);
});

test("payroll-deducted loan (Consignado) avoids double deduction and boosts future projected income", () => {
  const consignado = makeLoanEntry({
    nome: "Consignado",
    valorParcelaCents: 100000,
    totalParcelas: 3,
    inicioCobranca: "2026-12",
    parcelasPagas: 0,
    descontadoEmFolha: true,
    modoAntecipacao: "ultimas",
    taxaJurosMensal: 1.8,
  });

  const snapshot = {
    accounts: [],
    cards: [],
    entries: [consignado],
    closes: [],
    goals: [],
    wishes: [],
    indexedAt: Date.now(),
  };
  const settings = { ...DEFAULT_SETTINGS, defaultMonthlySalary: 3000 };

  const closeDec = computeMonthlyClose(snapshot, "2026-12", settings);
  // Must NOT subtract 1000 again from net salary
  assert.equal(closeDec.personalExpensesCents, 0);
  assert.equal(closeDec.monthlySurplusCents, 300000);

  const matrix = computeProjectionMatrix(snapshot, "2026-12", settings, "rolling");
  // Dec/Jan/Feb active -> salary remains 3000; Mar (index 3) after payoff -> salary jumps to 4000!
  assert.equal(matrix.incomeByMonthCents[0], 300000);
  assert.equal(matrix.incomeByMonthCents[2], 300000);
  assert.equal(matrix.incomeByMonthCents[3], 400000);
});

test("parser reads loan YAML properties and preserves defaults", () => {
  const parsed = parseFinanceFrontmatter(
    "Lançamentos/Empréstimos/Consig.md",
    "Consig",
    {
      tipo: "lancamento",
      subtipo: "emprestimo",
      valor_parcela: 1000.0,
      total_parcelas: 48,
      inicio_cobranca: "2026-12",
      taxa_juros_mensal: 2.0,
      modo_antecipacao: "ultimas",
      descontado_em_folha: true,
      dia_util_anterior: true,
      parcelas_pagas: 2,
    },
    DEFAULT_FOLDERS,
    "Titular"
  );
  assert.equal(parsed?.kind, "entry");
  if (parsed?.kind === "entry") {
    assert.equal(parsed.data.taxaJurosMensal, 2.0);
    assert.equal(parsed.data.modoAntecipacao, "ultimas");
    assert.equal(parsed.data.descontadoEmFolha, true);
    assert.equal(parsed.data.diaUtilAnterior, true);
    assert.equal(parsed.data.parcelasPagas, 2);
  }
});

test("spreadsheet TSV/CSV importer parses Brazilian currency and current/total installments", () => {
  const spec = parseInstallmentSpec("3/12", "2027-01");
  assert.equal(spec.totalParcelas, 12);
  assert.equal(spec.inicioCobranca, "2026-11");

  const tsv = [
    "Nome\tValor\tParcelas\tCartão\tResponsável",
    "Monitor 27\tR$ 250,50\t4/10\tCartão Roxo\tTitular",
    "Assinatura HQ\t39,90\t12\tCartão Azul\tTitular",
  ].join("\n");

  const table = parseTabularText(tsv, true);
  assert.equal(table.delimiter, "\t");
  const items = mapTableToImportItems(table, "entry", {
    anchorMonth: "2027-01",
    primaryOwner: "Titular",
    defaultSubtype: "parcelado",
    defaultCard: "Cartão Roxo",
    defaultCategory: "Geral",
  });
  assert.equal(items.length, 2);
  assert.equal(items[0]?.kind, "entry");
  if (items[0]?.kind === "entry") {
    assert.equal(items[0].data.nome, "Monitor 27");
    assert.equal(items[0].data.valorParcelaReais, 250.5);
    assert.equal(items[0].data.totalParcelas, 10);
    assert.equal(items[0].data.inicioCobranca, "2026-10");
  }
});

test("Obsidian Bases generator outputs 5 valid .base files with note. prefixes and folder filters", () => {
  const files = buildObsidianBaseFiles(DEFAULT_FOLDERS, "pt-BR");
  assert.equal(files.length, 5);
  for (const f of files) {
    assert.ok(f.filename.endsWith(".base"));
    assert.ok(f.content.includes("filters:"));
    assert.ok(f.content.includes("views:"));
    assert.ok(f.content.includes("properties:"));
    assert.ok(f.content.includes("note."));
  }
});

test("Annual analytics & settings backup roundtrip work cleanly", () => {
  const serialized = serializeSettingsBackup({
    ...DEFAULT_SETTINGS,
    primaryOwner: "Tester",
    defaultMonthlySalary: 4500,
  });
  const restored = parseSettingsBackup(serialized);
  assert.equal(restored?.primaryOwner, "Tester");
  assert.equal(restored?.defaultMonthlySalary, 4500);
  assert.equal(parseSettingsBackup("not json"), null);

  const snapshot = {
    accounts: [],
    cards: [],
    entries: [makeLoanEntry({ parcelasPagas: 0, inicioCobranca: "2027-01", totalParcelas: 2, valorParcelaCents: 20000 })],
    closes: [],
    goals: [],
    wishes: [],
    indexedAt: Date.now(),
  };
  const report = computeAnnualAnalytics(snapshot, 2027, {
    ...DEFAULT_SETTINGS,
    defaultMonthlySalary: 3000,
  });
  assert.equal(report.totalPersonalExpensesCents, 40000);
  assert.equal(report.totalIncomeCents, 3600000);
  const md = formatAnalyticsMarkdown(report, "BRL", "pt-BR");
  assert.ok(md.includes("Retrospectiva Financeira — 2027"));
  const csv = exportEntriesToCsv(snapshot);
  assert.ok(csv.includes("Empréstimo Teste"));
});

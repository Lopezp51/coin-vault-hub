import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSimulationOverlay,
  formatBillSplitSummaryText,
  simulateBillSplit,
  simulateInstallmentPlan,
} from "../src/data/simulator";
import { computeProjectionMatrix } from "../src/data/projection";
import { DEFAULT_SETTINGS } from "../src/types";

function makeSnapshot() {
  return {
    accounts: [],
    cards: [
      {
        path: "Cartões/Roxo.md",
        basename: "Roxo",
        nome: "Cartão Roxo",
        instituicao: "Nubank",
        categoriaCartao: "credito",
        limiteTotalCents: 450000,
        modoLimite: "auto",
        limiteUsadoManualCents: 0,
        diaFechamento: 5,
        diaVencimento: 12,
        cor: "#8A05BE",
        ativo: true,
      },
    ],
    entries: [
      {
        path: "Lançamentos/Monitor.md",
        basename: "Monitor",
        nome: "Monitor 27",
        subtipo: "parcelado",
        valorParcelaCents: 20000,
        totalParcelas: 3,
        inicioCobranca: "2026-12",
        fimCobranca: null,
        parcelasAntecipadas: 0,
        periodicidade: "mensal",
        meioPagamento: "Cartão Roxo",
        diaVencimento: null,
        categoria: "Tecnologia",
        editora: null,
        responsavel: "Titular",
        divisao: null,
        imagem: null,
        url: null,
        loja: null,
        ativo: true,
        tags: [],
      },
      {
        path: "Lançamentos/Fam.md",
        basename: "Fam",
        nome: "Dentista (Familiar A)",
        subtipo: "parcelado",
        valorParcelaCents: 15000,
        totalParcelas: 2,
        inicioCobranca: "2026-12",
        fimCobranca: null,
        parcelasAntecipadas: 0,
        periodicidade: "mensal",
        meioPagamento: "Cartão Roxo",
        diaVencimento: null,
        categoria: "Saúde",
        editora: null,
        responsavel: "Familiar A",
        divisao: null,
        imagem: null,
        url: null,
        loja: null,
        ativo: true,
        tags: [],
      },
    ],
    closes: [
      {
        path: "Fechamentos/2026-12.md",
        basename: "2026-12",
        mes: "2026-12",
        salarioLiquidoCents: 400000,
        rendasExtras: [],
        pagos: [],
        ajustesFaturaCents: {},
        terceirosAcertados: [],
        saldosFechamentoCents: {},
        ultimaRevisao: "2026-12-25",
      },
    ],
    goals: [],
    wishes: [],
    indexedAt: 0,
  };
}

test("simulateInstallmentPlan handles 0% and compound interest (Tabela Price)", () => {
  const zero = simulateInstallmentPlan({
    nome: "Notebook",
    totalPrincipalCents: 100000,
    installments: 3,
    monthlyInterestRatePct: 0,
    startMonth: "2027-01",
    cardName: "Cartão Roxo",
    owner: "Titular",
  });
  assert.equal(zero.totalPaidCents, 100000);
  assert.equal(zero.totalInterestCents, 0);
  assert.equal(zero.schedule[0].amountCents, 33334);
  assert.equal(zero.schedule[2].month, "2027-03");

  const withInterest = simulateInstallmentPlan({
    nome: "Financiamento",
    totalPrincipalCents: 100000,
    installments: 10,
    monthlyInterestRatePct: 2,
    startMonth: "2027-01",
    cardName: "Cartão Roxo",
    owner: "Titular",
  });
  assert.ok(withInterest.totalInterestCents > 10000);
  assert.equal(withInterest.schedule.length, 10);
});

test("simulateBillSplit divides shared pool by weights plus individual fixed extras without lost cents", () => {
  const split = simulateBillSplit(30000, [
    { id: "1", label: "Grupo A + B", weight: 2, fixedExtraCents: 5000 },
    { id: "2", label: "Grupo C", weight: 1, fixedExtraCents: 0 },
  ]);

  assert.equal(split.grandTotalCents, 35000);
  assert.equal(split.participants[0].sharedPartCents, 20000);
  assert.equal(split.participants[0].totalCents, 25000);
  assert.equal(split.participants[1].totalCents, 10000);

  const text = formatBillSplitSummaryText("Fatura Dez", split, "BRL", "pt-BR");
  assert.match(text, /Grupo A \+ B/);
  assert.match(text, /350,00/);
});

test("computeProjectionMatrix drops finished installments automatically, detects reliefs, and overlays simulation", () => {
  const sim = simulateInstallmentPlan({
    nome: "PC Upgrade",
    totalPrincipalCents: 120000,
    installments: 4,
    monthlyInterestRatePct: 0,
    startMonth: "2027-01",
    cardName: "Cartão Roxo",
    owner: "Titular",
  });
  const overlay = buildSimulationOverlay(sim);

  const matrix = computeProjectionMatrix(
    makeSnapshot(),
    "2026-12",
    DEFAULT_SETTINGS,
    "rolling",
    "consolidated",
    overlay,
    "2026-12"
  );

  assert.equal(matrix.months.length, 12);
  // Month 0 (2026-12): Monitor 200 + Dentista 150 = 350 gross (200 personal, 150 third)
  assert.equal(matrix.grossByMonthCents[0], 35000);
  assert.equal(matrix.personalByMonthCents[0], 20000);
  assert.equal(matrix.thirdPartyByMonthCents[0], 15000);

  // Month 2 (2027-02): Dentista ended in Jan -> only Monitor 200!
  assert.equal(matrix.grossByMonthCents[2], 20000);
  assert.equal(matrix.thirdPartyByMonthCents[2], 0);
  assert.ok(matrix.reliefByMonth["2027-02"]);
  assert.equal(matrix.reliefByMonth["2027-02"].freedCents, 15000);

  // Month 3 (2027-03): Monitor ended in Feb -> 0 gross + relief of 200!
  assert.equal(matrix.grossByMonthCents[3], 0);
  assert.ok(matrix.reliefByMonth["2027-03"]);
  assert.equal(matrix.reliefByMonth["2027-03"].freedCents, 20000);

  // Simulation overlay: 300/mo in Jan..Apr 2027 (indices 1..4)
  assert.equal(matrix.simulatedDeltaByMonthCents[0], 0);
  assert.equal(matrix.simulatedDeltaByMonthCents[1], 30000);
  assert.equal(matrix.simulatedSurplusByMonthCents[1], matrix.surplusByMonthCents[1] - 30000);
});

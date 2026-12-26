import test from "node:test";
import assert from "node:assert/strict";
import {
  computeMonthlyClose,
  formatThirdPartySummaryText,
} from "../src/data/monthlyClose";
import { DEFAULT_SETTINGS } from "../src/types";

function makeSnapshot() {
  return {
    accounts: [
      {
        path: "Contas/Digital.md",
        basename: "Digital",
        nome: "Conta Digital",
        instituicao: "Nubank",
        tipoConta: "corrente",
        saldoAtualCents: 200000,
        incluirNoTotal: true,
        cor: "#8A05BE",
        ultimaAtualizacao: "2026-12-25",
        ativo: true,
      },
      {
        path: "Contas/Coop.md",
        basename: "Coop",
        nome: "Conta Coop",
        instituicao: "Sicredi",
        tipoConta: "corrente",
        saldoAtualCents: 100000,
        incluirNoTotal: true,
        cor: "#3FA110",
        ultimaAtualizacao: "2026-12-25",
        ativo: true,
      },
    ],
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
        path: "Lançamentos/Internet.md",
        basename: "Internet",
        nome: "Internet",
        subtipo: "fixa",
        valorParcelaCents: 12000,
        totalParcelas: 0,
        inicioCobranca: "2026-01",
        fimCobranca: null,
        parcelasAntecipadas: 0,
        periodicidade: "mensal",
        meioPagamento: "Conta Digital",
        diaVencimento: 10,
        categoria: "Moradia",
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
        path: "Lançamentos/Monitor.md",
        basename: "Monitor",
        nome: "Monitor 27",
        subtipo: "parcelado",
        valorParcelaCents: 20000,
        totalParcelas: 3,
        inicioCobranca: "2026-10",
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
        path: "Lançamentos/Farmacia.md",
        basename: "Farmacia",
        nome: "Farmácia Familiar A",
        subtipo: "parcelado",
        valorParcelaCents: 15000,
        totalParcelas: 4,
        inicioCobranca: "2026-11",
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
      {
        path: "Lançamentos/Streaming.md",
        basename: "Streaming",
        nome: "Streaming Família",
        subtipo: "assinatura",
        valorParcelaCents: 4000,
        totalParcelas: 0,
        inicioCobranca: "2026-01",
        fimCobranca: null,
        parcelasAntecipadas: 0,
        periodicidade: "mensal",
        meioPagamento: "Cartão Roxo",
        diaVencimento: null,
        categoria: "Assinaturas",
        editora: null,
        responsavel: "Compartilhado",
        divisao: { Titular: 0.5, "Familiar A": 0.5 },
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
        rendasExtras: [{ descricao: "Bônus", valorCents: 50000 }],
        pagos: ["Internet"],
        ajustesFaturaCents: { "Cartão Roxo": 5000 },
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

test("computeMonthlyClose separates personal vs third-party, applies invoice adjustments, and detects reliefs", () => {
  const summary = computeMonthlyClose(
    makeSnapshot(),
    "2026-12",
    DEFAULT_SETTINGS,
    new Date(2026, 11, 10)
  );

  // Accounts & Income
  assert.equal(summary.totalAccountBalanceCents, 300000);
  assert.equal(summary.salaryCents, 400000);
  assert.equal(summary.extraIncomeCents, 50000);
  assert.equal(summary.totalIncomeCents, 450000);

  // Bills: Internet (120, paid) + Cartão Roxo (200 + 150 + 40 + 50 adj = 440, pending)
  assert.equal(summary.bills.length, 2);
  assert.equal(summary.grossExpensesCents, 56000);
  assert.equal(summary.paidGrossCents, 12000);
  assert.equal(summary.pendingGrossCents, 44000);

  // Personal: Internet (120) + Monitor (200) + Streaming half (20) + Adjustment (50) = 390
  assert.equal(summary.personalExpensesCents, 39000);
  // Third-party: Farmacia (150) + Streaming half (20) = 170
  assert.equal(summary.thirdPartyTotalCents, 17000);
  assert.equal(summary.thirdPartyPendingCents, 17000);

  // Monthly surplus: 4500 - 390 = 4110
  assert.equal(summary.monthlySurplusCents, 411000);

  // People breakdown
  assert.equal(summary.peopleBreakdown.length, 1);
  assert.equal(summary.peopleBreakdown[0].name, "Familiar A");
  assert.equal(summary.peopleBreakdown[0].totalCents, 17000);
  assert.equal(summary.peopleBreakdown[0].items.length, 2);

  // Category breakdown sorted descending
  assert.ok(summary.categoryBreakdown.length >= 4);
  assert.equal(summary.categoryBreakdown[0].category, "Tecnologia");
  assert.equal(summary.categoryBreakdown[0].totalCents, 20000);

  // Upcoming reliefs: Monitor finishes in 2026-12 (3/3) -> relief in 2027-01!
  const janRelief = summary.upcomingReliefs.find((r) => r.month === "2027-01");
  assert.ok(janRelief);
  assert.equal(janRelief.personalFreedCents, 20000);
  assert.equal(janRelief.items[0].entryName, "Monitor 27");

  // WhatsApp formatted summary
  const text = formatThirdPartySummaryText(
    summary.peopleBreakdown[0],
    "Dez de 2026",
    "BRL",
    "pt-BR"
  );
  assert.match(text, /Familiar A/);
  assert.match(text, /2\/4/);
  assert.match(text, /170,00/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { computeLimitsView } from "../src/data/limits";
import { computeGoalsView } from "../src/data/goals";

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
        limiteTotalCents: 400000,
        modoLimite: "auto",
        limiteUsadoManualCents: 10000, // extra one-off
        diaFechamento: 5,
        diaVencimento: 12,
        cor: "#8A05BE",
        ativo: true,
      },
      {
        path: "Cartões/Verde.md",
        basename: "Verde",
        nome: "Cartão Verde",
        instituicao: "Sicredi",
        categoriaCartao: "credito",
        limiteTotalCents: 600000,
        modoLimite: "manual",
        limiteUsadoManualCents: 480000, // 80% critical
        diaFechamento: 22,
        diaVencimento: 28,
        cor: "#3FA110",
        ativo: true,
      },
    ],
    entries: [
      {
        path: "Lançamentos/Monitor.md",
        basename: "Monitor",
        nome: "Monitor",
        subtipo: "parcelado",
        valorParcelaCents: 20000,
        totalParcelas: 5,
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
        path: "Lançamentos/Sub.md",
        basename: "Sub",
        nome: "Streaming",
        subtipo: "assinatura",
        valorParcelaCents: 5000,
        totalParcelas: 0,
        inicioCobranca: "2026-01",
        fimCobranca: null,
        parcelasAntecipadas: 0,
        periodicidade: "mensal",
        meioPagamento: "Cartão Roxo",
        diaVencimento: null,
        categoria: "Assinaturas",
        editora: null,
        responsavel: "Titular",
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
        ajustesFaturaCents: { "Cartão Roxo": 5000 },
        terceirosAcertados: [],
        saldosFechamentoCents: {},
        ultimaRevisao: "2026-12-25",
      },
    ],
    goals: [
      {
        path: "Caixinhas/Reserva.md",
        basename: "Reserva",
        nome: "Reserva",
        metaCents: 1000000,
        saldoAtualCents: 400000,
        aporteMensalCents: 50000,
        instituicao: "Conta Digital",
        rendimentoAnualPct: 10.5,
        status: "ativa",
        projetoVinculado: null,
        cor: "#10B981",
      },
      {
        path: "Caixinhas/PC.md",
        basename: "PC",
        nome: "Upgrade PC",
        metaCents: 500000,
        saldoAtualCents: 200000,
        aporteMensalCents: 50000,
        instituicao: "Conta Coop",
        rendimentoAnualPct: null,
        status: "ativa",
        projetoVinculado: "PC Novo",
        cor: "#3B82F6",
      },
    ],
    wishes: [
      {
        path: "Wishlist/GPU.md",
        basename: "GPU",
        nome: "GPU",
        subtipo: "projeto_item",
        projeto: "PC Novo",
        categoria: "Hardware",
        prioridade: "alta",
        precoEstimadoCents: 300000,
        precoPagoCents: 0,
        epocaIdeal: null,
        loja: null,
        url: null,
        imagem: null,
        status: "planejado",
        anoConquista: null,
        dataCompra: null,
      },
      {
        path: "Wishlist/SSD.md",
        basename: "SSD",
        nome: "SSD",
        subtipo: "projeto_item",
        projeto: "PC Novo",
        categoria: "Hardware",
        prioridade: "media",
        precoEstimadoCents: 100000,
        precoPagoCents: 0,
        epocaIdeal: null,
        loja: null,
        url: null,
        imagem: null,
        status: "planejado",
        anoConquista: null,
        dataCompra: null,
      },
    ],
    indexedAt: 0,
  };
}

test("computeLimitsView handles auto vs manual limits, health thresholds, and best card today", () => {
  // Dec 24: Cartão Verde closed on 22 -> ~35 days grace! Cartão Roxo closes on 5 -> ~19 days grace.
  const view = computeLimitsView(makeSnapshot(), "2026-12", new Date(2026, 11, 24));

  assert.equal(view.totalLimitCents, 1000000);
  const roxo = view.cards.find((c) => c.card.nome === "Cartão Roxo");
  const verde = view.cards.find((c) => c.card.nome === "Cartão Verde");
  assert.ok(roxo && verde);

  // Roxo auto: Monitor (3 remaining = 600) + Sub (50) + Adj (50) + manual extra (100) = 800
  assert.equal(roxo.effectiveUsedCents, 80000);
  assert.equal(roxo.availableCents, 320000);
  assert.equal(roxo.health, "healthy");
  assert.equal(roxo.bestPurchaseDay, 6);

  // Verde manual: 4800 of 6000 = 80% critical, AND best card today (closed day 22)
  assert.equal(verde.effectiveUsedCents, 480000);
  assert.equal(verde.health, "critical");
  assert.equal(verde.isBestCardToday, true);
  assert.equal(view.bestCardToday?.card.nome, "Cartão Verde");
});

test("computeGoalsView calculates ETA, overall progress, and linked wishlist project coverage", () => {
  const view = computeGoalsView(makeSnapshot(), "2026-12");

  assert.equal(view.totalSavedCents, 600000);
  assert.equal(view.totalTargetCents, 1500000);
  assert.equal(view.totalMonthlyContributionCents, 100000);
  assert.equal(view.overallProgressPct, 40);

  const reserva = view.goals.find((g) => g.goal.nome === "Reserva");
  assert.ok(reserva);
  // Remaining 6000 / 500 = 12 months -> 2027-12
  assert.equal(reserva.monthsToGoal, 12);
  assert.equal(reserva.estimatedCompletionMonth, "2027-12");

  const pc = view.goals.find((g) => g.goal.nome === "Upgrade PC");
  assert.ok(pc);
  // Linked project PC Novo = 3000 + 1000 = 4000; goal saved 2000 -> 50% covered!
  assert.equal(pc.linkedProjectItemsCount, 2);
  assert.equal(pc.linkedProjectTotalCents, 400000);
  assert.equal(pc.linkedProjectCoveragePct, 50);
});

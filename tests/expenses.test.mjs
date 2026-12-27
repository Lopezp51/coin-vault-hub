import test from "node:test";
import assert from "node:assert/strict";
import { computeExpensesView } from "../src/data/expenses";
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
      {
        path: "Cartões/Azul.md",
        basename: "Azul",
        nome: "Cartão Azul",
        instituicao: "Mercado Pago",
        categoriaCartao: "credito",
        limiteTotalCents: 280000,
        modoLimite: "auto",
        limiteUsadoManualCents: 0,
        diaFechamento: 10,
        diaVencimento: 17,
        cor: "#009EE3",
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
        totalParcelas: 6,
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
        nome: "Música Premium",
        subtipo: "assinatura",
        valorParcelaCents: 2190,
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
      {
        path: "Lançamentos/HQ.md",
        basename: "HQ",
        nome: "Mangá Bimestral",
        subtipo: "hq_manga",
        valorParcelaCents: 6000,
        totalParcelas: 0,
        inicioCobranca: "2026-12",
        fimCobranca: null,
        parcelasAntecipadas: 0,
        periodicidade: "bimestral",
        meioPagamento: "Cartão Azul",
        diaVencimento: null,
        categoria: "HQs & Mangás",
        editora: "Editora X",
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
        nome: "Farmácia Familiar A",
        subtipo: "parcelado",
        valorParcelaCents: 15000,
        totalParcelas: 4,
        inicioCobranca: "2026-11",
        fimCobranca: null,
        parcelasAntecipadas: 0,
        periodicidade: "mensal",
        meioPagamento: "Cartão Azul",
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

const DEFAULT_FILTERS = {
  subtype: "all",
  card: null,
  owner: null,
  search: "",
  showInactive: false,
};

test("computeExpensesView groups installments by card, computes remaining debt, annualized subs, and HQ/manga averages", () => {
  const view = computeExpensesView(
    makeSnapshot(),
    "2026-12",
    DEFAULT_SETTINGS,
    DEFAULT_FILTERS
  );

  // Monitor (3/6 -> 4 remaining = 800) + Farmacia (2/4 -> 3 remaining = 450) = 1250
  assert.equal(view.totalRemainingInstallmentsCents, 125000);
  assert.equal(view.installmentsByCard.length, 2);
  assert.equal(view.installmentsByCard[0].cardName, "Cartão Roxo");
  assert.equal(view.installmentsByCard[0].remainingSubtotalCents, 80000);

  // Subscriptions annualized: 21.90 * 12 = 262.80
  assert.equal(view.subscriptionsMonthlyCents, 2190);
  assert.equal(view.subscriptionsAnnualizedCents, 26280);

  // Bimonthly HQ (60/2mo = 30/mo avg, 60 active in Dec)
  assert.equal(view.hqMangaMonthlyActiveCents, 6000);
  assert.equal(view.hqMangaMonthlyAverageCents, 3000);
  assert.equal(view.hqMangaSalaryPct, 0.8);

  // Check off-cycle detection in January 2027
  const janView = computeExpensesView(
    makeSnapshot(),
    "2027-01",
    DEFAULT_SETTINGS,
    DEFAULT_FILTERS
  );
  assert.equal(janView.hqMangas.length, 1);
  assert.equal(janView.hqMangas[0].isOffCycleThisMonth, true);
  assert.equal(janView.hqMangas[0].nextBillingMonth, "2027-02");
});

test("computeExpensesView filters cleanly by owner, card, and search query", () => {
  const byOwner = computeExpensesView(
    makeSnapshot(),
    "2026-12",
    DEFAULT_SETTINGS,
    { ...DEFAULT_FILTERS, owner: "Familiar A" }
  );
  assert.equal(byOwner.totalMatchedCount, 1);
  assert.equal(byOwner.installmentsByCard[0].items[0].entry.nome, "Farmácia Familiar A");

  const bySearch = computeExpensesView(
    makeSnapshot(),
    "2026-12",
    DEFAULT_SETTINGS,
    { ...DEFAULT_FILTERS, search: "editora x" }
  );
  assert.equal(bySearch.totalMatchedCount, 1);
  assert.equal(bySearch.hqMangas[0].entry.nome, "Mangá Bimestral");
});

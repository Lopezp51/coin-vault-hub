import test from "node:test";
import assert from "node:assert/strict";
import { computeWishlistView } from "../src/data/wishlist";

function makeSnapshot() {
  return {
    accounts: [],
    cards: [],
    entries: [],
    closes: [],
    goals: [
      {
        path: "Caixinhas/PC.md",
        basename: "PC",
        nome: "Upgrade do PC",
        metaCents: 500000,
        saldoAtualCents: 150000,
        aporteMensalCents: 30000,
        instituicao: "Conta",
        rendimentoAnualPct: null,
        status: "ativa",
        projetoVinculado: "PC Novo",
        cor: "#3B82F6",
      },
    ],
    wishes: [
      {
        path: "Wishlist/Headset.md",
        basename: "Headset",
        nome: "Headset ANC",
        subtipo: "desejo",
        projeto: null,
        categoria: "Periféricos",
        prioridade: "media",
        precoEstimadoCents: 45000,
        precoPagoCents: 0,
        epocaIdeal: null,
        loja: "Loja Tech",
        url: "https://example.com/headset",
        imagem: "assets/produtos/headset.png",
        status: "desejo",
        anoConquista: null,
        dataCompra: null,
      },
      {
        path: "Wishlist/GPU.md",
        basename: "GPU",
        nome: "GPU 12GB",
        subtipo: "projeto_item",
        projeto: "PC Novo",
        categoria: "Hardware",
        prioridade: "alta",
        precoEstimadoCents: 300000,
        precoPagoCents: 0,
        epocaIdeal: "Black Friday 2027",
        loja: "Loja Hardware",
        url: "https://example.com/gpu",
        imagem: null,
        status: "planejado",
        anoConquista: null,
        dataCompra: null,
      },
      {
        path: "Wishlist/Fonte.md",
        basename: "Fonte",
        nome: "Fonte 750W",
        subtipo: "projeto_item",
        projeto: "PC Novo",
        categoria: "Hardware",
        prioridade: "media",
        precoEstimadoCents: 60000,
        precoPagoCents: 55000,
        epocaIdeal: null,
        loja: "Loja Hardware",
        url: null,
        imagem: null,
        status: "conquistado",
        anoConquista: 2026,
        dataCompra: "2026-11-20",
      },
      {
        path: "Wishlist/Cadeira.md",
        basename: "Cadeira",
        nome: "Cadeira Mesh",
        subtipo: "conquista",
        projeto: null,
        categoria: "Escritório",
        prioridade: "alta",
        precoEstimadoCents: 135000,
        precoPagoCents: 120000,
        epocaIdeal: null,
        loja: "Loja Office",
        url: null,
        imagem: null,
        status: "conquistado",
        anoConquista: 2025,
        dataCompra: "2025-11-24",
      },
    ],
    indexedAt: 0,
  };
}

const DEFAULT_FILTERS = {
  priority: "all",
  category: null,
  project: null,
  search: "",
};

test("computeWishlistView separates desires, projects with linked goal coverage, and achieved timeline by year", () => {
  const view = computeWishlistView(makeSnapshot(), 100000, DEFAULT_FILTERS, 2026);

  // Standalone wishlist
  assert.equal(view.wishlistCount, 1);
  assert.equal(view.wishlistItems[0].wish.nome, "Headset ANC");
  assert.equal(view.wishlistItems[0].fitsCurrentSurplus, true);

  // Purchase projects
  assert.equal(view.projectsCount, 1);
  const pc = view.projects[0];
  assert.equal(pc.name, "PC Novo");
  assert.equal(pc.boughtCount, 1);
  assert.equal(pc.totalCount, 2);
  assert.equal(pc.progressPct, 50);
  assert.equal(pc.spentSoFarCents, 55000);
  assert.equal(pc.remainingCents, 300000);
  assert.equal(pc.linkedGoal?.nome, "Upgrade do PC");
  assert.equal(pc.linkedGoalCoveragePct, 50); // 1500 saved / 3000 remaining

  // Achieved grouped by year descending (2026 then 2025)
  assert.equal(view.achievedByYear.length, 2);
  assert.equal(view.achievedByYear[0].year, 2026);
  assert.equal(view.achievedByYear[0].totalPaidCents, 55000);
  assert.equal(view.achievedByYear[1].year, 2025);
  assert.equal(view.achievedByYear[1].totalPaidCents, 120000);
  assert.equal(view.achievedTotalPaidCents, 175000);
  assert.equal(view.currentYearAchievedCents, 55000);
});

import test from "node:test";
import assert from "node:assert/strict";
import { getEntryMonthState, splitEntryByOwner } from "../src/data/installments";

function makeEntry(overrides = {}) {
  return {
    path: "Lançamentos/Teste.md",
    basename: "Teste",
    nome: "Teste",
    subtipo: "parcelado",
    valorParcelaCents: 10000,
    totalParcelas: 6,
    inicioCobranca: "2026-10",
    fimCobranca: null,
    parcelasAntecipadas: 0,
    periodicidade: "mensal",
    meioPagamento: "Cartão Roxo",
    diaVencimento: 12,
    categoria: "Tecnologia",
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

test("installment plan calculates active installment, remaining total, and automatic termination", () => {
  const entry = makeEntry({ totalParcelas: 4, inicioCobranca: "2026-10" });

  const before = getEntryMonthState(entry, "2026-09");
  assert.equal(before.active, false);
  assert.equal(before.remainingInstallmentsFromMonth, 4);

  const m1 = getEntryMonthState(entry, "2026-10");
  assert.equal(m1.active, true);
  assert.equal(m1.currentInstallment, 1);
  assert.equal(m1.remainingInstallmentsFromMonth, 4);
  assert.equal(m1.remainingTotalCentsFromMonth, 40000);
  assert.equal(m1.endMonth, "2027-01");
  assert.equal(m1.isFinalMonth, false);

  const m4 = getEntryMonthState(entry, "2027-01");
  assert.equal(m4.active, true);
  assert.equal(m4.currentInstallment, 4);
  assert.equal(m4.remainingInstallmentsFromMonth, 1);
  assert.equal(m4.isFinalMonth, true);

  const after = getEntryMonthState(entry, "2027-02");
  assert.equal(after.active, false);
  assert.equal(after.amountCents, 0);
  assert.equal(after.remainingTotalCentsFromMonth, 0);
});

test("prepaid installments shorten end month and reduce future balances automatically", () => {
  const entry = makeEntry({
    totalParcelas: 6,
    parcelasAntecipadas: 2,
    inicioCobranca: "2026-10",
  });

  const m4 = getEntryMonthState(entry, "2027-01");
  assert.equal(m4.active, true);
  assert.equal(m4.currentInstallment, 4);
  assert.equal(m4.effectiveTotalInstallments, 4);
  assert.equal(m4.isFinalMonth, true);

  const m5 = getEntryMonthState(entry, "2027-02");
  assert.equal(m5.active, false);
});

test("bimonthly HQ/manga subscriptions only bill every 2 months and respect fimCobranca", () => {
  const hq = makeEntry({
    subtipo: "hq_manga",
    totalParcelas: 0,
    periodicidade: "bimestral",
    inicioCobranca: "2026-10",
    fimCobranca: "2027-02",
    valorParcelaCents: 6490,
  });

  assert.equal(getEntryMonthState(hq, "2026-10").active, true);
  assert.equal(getEntryMonthState(hq, "2026-11").active, false);
  assert.equal(getEntryMonthState(hq, "2026-12").active, true);
  assert.equal(getEntryMonthState(hq, "2027-02").active, true);
  assert.equal(getEntryMonthState(hq, "2027-04").active, false);
});

test("splitEntryByOwner handles single owner and weighted shared splits", () => {
  const personal = makeEntry({ responsavel: "Titular" });
  assert.deepEqual(splitEntryByOwner(personal, 15000, "Titular"), {
    Titular: 15000,
  });

  const shared = makeEntry({
    responsavel: "Compartilhado",
    divisao: { Titular: 0.5, "Familiar A": 0.5 },
  });
  assert.deepEqual(splitEntryByOwner(shared, 4401, "Titular"), {
    Titular: 2201,
    "Familiar A": 2200,
  });
});

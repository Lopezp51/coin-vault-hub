import test from "node:test";
import assert from "node:assert/strict";
import {
  toCents,
  fromCents,
  sumCents,
  splitCentsEqually,
  allocateCentsByWeights,
  formatCurrency,
} from "../src/data/money";
import {
  addMonths,
  diffMonths,
  getMonthRange,
  getBestPurchaseDay,
  suggestInitialBillingMonth,
  getCardGraceDays,
  isValidMonthKey,
} from "../src/data/dates";

test("toCents parses BRL, US, and numeric values accurately", () => {
  assert.equal(toCents(149.9), 14990);
  assert.equal(toCents("R$ 1.250,90"), 125090);
  assert.equal(toCents("1,250.90"), 125090);
  assert.equal(toCents("89,95"), 8995);
  assert.equal(toCents("-45,50"), -4550);
  assert.equal(toCents(""), 0);
  assert.equal(toCents(null), 0);
  assert.equal(fromCents(toCents(0.1) + toCents(0.2)), 0.3);
});

test("splitCentsEqually preserves exact total using Brazilian first-installment remainder rule", () => {
  const parts = splitCentsEqually(10000, 3);
  assert.deepEqual(parts, [3334, 3333, 3333]);
  assert.equal(sumCents(parts), 10000);

  const exact = splitCentsEqually(12000, 4);
  assert.deepEqual(exact, [3000, 3000, 3000, 3000]);
});

test("allocateCentsByWeights distributes cents without rounding drift", () => {
  const split = allocateCentsByWeights(10000, { A: 1, B: 1, C: 1 });
  assert.equal(sumCents(Object.values(split)), 10000);
  assert.equal(split.A, 3334);
  assert.equal(split.B, 3333);
  assert.equal(split.C, 3333);

  const weighted = allocateCentsByWeights(25000, { Grupo1: 2, Grupo2: 1 });
  assert.equal(sumCents(Object.values(weighted)), 25000);
  assert.equal(weighted.Grupo1, 16667);
  assert.equal(weighted.Grupo2, 8333);
});

test("formatCurrency formats BRL and USD cleanly", () => {
  const brl = formatCurrency(185040, "BRL", "pt-BR");
  assert.match(brl, /1\.850,40/);
  const usd = formatCurrency(185040, "USD", "en");
  assert.match(usd, /1,850\.40/);
});

test("month key arithmetic and ranges work across year boundaries", () => {
  assert.equal(isValidMonthKey("2026-12"), true);
  assert.equal(isValidMonthKey("2026-13"), false);
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(diffMonths("2027-02", "2026-11"), 3);
  assert.deepEqual(getMonthRange("2026-11", 3), ["2026-11", "2026-12", "2027-01"]);
});

test("credit card cycle computes best purchase day, initial billing month, and grace days", () => {
  assert.equal(getBestPurchaseDay(10), 11);
  assert.equal(getBestPurchaseDay(31), 1);
  assert.equal(getBestPurchaseDay(null), null);

  // Purchase before closing day -> current billing month
  assert.equal(
    suggestInitialBillingMonth(new Date(2026, 11, 4), 5),
    "2026-12"
  );
  // Purchase after closing day -> next billing month
  assert.equal(
    suggestInitialBillingMonth(new Date(2026, 11, 6), 5),
    "2027-01"
  );

  // Grace days: closing day 10, due day 20.
  // Bought on day 11 (best day) -> ~40 days until next month's 20th.
  const graceBestDay = getCardGraceDays(10, 20, new Date(2026, 5, 11));
  // Bought on day 10 (closing day) -> 10 days until this month's 20th.
  const graceCloseDay = getCardGraceDays(10, 20, new Date(2026, 5, 10));
  assert.ok(graceBestDay !== null && graceCloseDay !== null);
  assert.ok(graceBestDay > graceCloseDay + 20);
});

import test from "node:test";
import assert from "node:assert/strict";
import { ptBR, en, createTranslator, resolveLanguage, resolveCurrency } from "../src/i18n";

function extractPlaceholders(text) {
  return [...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)]
    .map((m) => m[1])
    .sort();
}

test("PT-BR and EN dictionaries have 100% key and placeholder parity", () => {
  const ptKeys = Object.keys(ptBR).sort();
  const enKeys = Object.keys(en).sort();
  assert.deepEqual(enKeys, ptKeys);

  for (const key of ptKeys) {
    const ptPh = extractPlaceholders(ptBR[key]);
    const enPh = extractPlaceholders(en[key]);
    assert.deepEqual(
      enPh,
      ptPh,
      `Placeholder mismatch for i18n key "${key}"`
    );
  }
});

test("translator interpolates placeholders and resolves auto language/currency", () => {
  assert.equal(resolveLanguage("auto", "pt-BR"), "pt-BR");
  assert.equal(resolveLanguage("auto", "en"), "en");
  assert.equal(resolveCurrency("auto", "pt-BR"), "BRL");
  assert.equal(resolveCurrency("auto", "en"), "USD");

  const tPt = createTranslator("pt-BR");
  assert.equal(tPt("common.itemsCount", { count: 7 }), "7 itens");
  const tEn = createTranslator("en");
  assert.equal(tEn("common.itemsCount", { count: 7 }), "7 items");
});

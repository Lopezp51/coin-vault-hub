import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseFinanceFrontmatter, stripWikilink } from "../src/data/parser";
import { DEFAULT_FOLDERS } from "../src/types";

test("stripWikilink resolves aliased and plain wikilinks cleanly", () => {
  assert.equal(stripWikilink("[[Cartão Roxo]]"), "Cartão Roxo");
  assert.equal(stripWikilink("[[Demo Cartão Roxo|Cartão Roxo]]"), "Cartão Roxo");
  assert.equal(stripWikilink("Nubank"), "Nubank");
});

test("parseFinanceFrontmatter parses Portuguese and English keys including product image/link", () => {
  const wish = parseFinanceFrontmatter(
    "Wishlist/GPU.md",
    "GPU",
    {
      tipo: "wish",
      nome: "GPU 12GB",
      projeto: "PC Novo",
      prioridade: "alta",
      preco_estimado: "3.200,50",
      loja: "Loja Tech",
      url: "https://example.com/gpu",
      imagem: "assets/produtos/gpu.webp",
      status: "planejado",
    },
    DEFAULT_FOLDERS,
    "Titular"
  );

  assert.ok(wish && wish.kind === "wish");
  assert.equal(wish.data.subtipo, "projeto_item");
  assert.equal(wish.data.precoEstimadoCents, 320050);
  assert.equal(wish.data.imagem, "assets/produtos/gpu.webp");
  assert.equal(wish.data.url, "https://example.com/gpu");
  assert.equal(wish.data.loja, "Loja Tech");

  const entryEn = parseFinanceFrontmatter(
    "Lançamentos/Monitor.md",
    "Monitor",
    {
      type: "entry",
      subtype: "installment",
      name: "27 inch Monitor",
      amount: 219.9,
      installments: 6,
      start_month: "2026-10",
      card: "[[Demo Card|Purple Card]]",
      owner: "Family A",
      image: "https://example.com/monitor.png",
      link: "https://example.com/monitor",
      store: "Tech Store",
    },
    DEFAULT_FOLDERS,
    "Owner"
  );

  assert.ok(entryEn && entryEn.kind === "entry");
  assert.equal(entryEn.data.meioPagamento, "Purple Card");
  assert.equal(entryEn.data.valorParcelaCents, 21990);
  assert.equal(entryEn.data.responsavel, "Family A");
  assert.equal(entryEn.data.imagem, "https://example.com/monitor.png");
  assert.equal(entryEn.data.url, "https://example.com/monitor");
});

test("src/data layer stays 100% pure with zero direct obsidian imports", () => {
  const dataDir = path.resolve(process.cwd(), "src", "data");
  const files = fs.readdirSync(dataDir).filter((f) => f.endsWith(".ts"));
  assert.ok(files.length > 0);
  for (const file of files) {
    const content = fs.readFileSync(path.join(dataDir, file), "utf8");
    assert.doesNotMatch(
      content,
      /from\s+["']obsidian["']/,
      `src/data/${file} must not import 'obsidian'`
    );
  }
});

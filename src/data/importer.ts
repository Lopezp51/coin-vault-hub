import type {
  AccountType,
  CardCategory,
  EntrySubtype,
  MonthKey,
  RecurrenceFrequency,
  WishPriority,
  WishStatus,
} from "../types";
import { addMonths, isValidMonthKey } from "./dates";
import { fromCents, toCents } from "./money";

export type ImportTargetKind = "entry" | "card" | "account" | "goal" | "wish";

export interface ParsedTableData {
  delimiter: "\t" | ";" | ",";
  headers: string[];
  rows: string[][];
}

export interface EntryImportRow {
  nome: string;
  subtipo: EntrySubtype;
  valorParcelaReais: number;
  totalParcelas: number;
  inicioCobranca: MonthKey;
  periodicidade: RecurrenceFrequency;
  meioPagamento: string;
  diaVencimento: number | null;
  categoria: string;
  responsavel: string;
  editora?: string;
  loja?: string;
  url?: string;
  imagem?: string;
}

export interface CardImportRow {
  nome: string;
  instituicao: string;
  categoriaCartao: CardCategory;
  limiteTotalReais: number;
  diaFechamento: number | null;
  diaVencimento: number | null;
}

export interface AccountImportRow {
  nome: string;
  instituicao: string;
  tipoConta: AccountType;
  saldoAtualReais: number;
}

export interface GoalImportRow {
  nome: string;
  metaReais: number;
  saldoAtualReais: number;
  aporteMensalReais: number;
  instituicao: string;
}

export interface WishImportRow {
  nome: string;
  projeto?: string;
  categoria: string;
  prioridade: WishPriority;
  precoEstimadoReais: number;
  epocaIdeal?: string;
  loja?: string;
  url?: string;
  imagem?: string;
  status: WishStatus;
}

export type NormalizedImportItem =
  | { kind: "entry"; data: EntryImportRow }
  | { kind: "card"; data: CardImportRow }
  | { kind: "account"; data: AccountImportRow }
  | { kind: "goal"; data: GoalImportRow }
  | { kind: "wish"; data: WishImportRow };

export interface ImportMappingDefaults {
  anchorMonth: MonthKey;
  primaryOwner: string;
  defaultSubtype: EntrySubtype;
  defaultCard: string;
  defaultCategory: string;
}

function detectDelimiter(sampleLines: string[]): "\t" | ";" | "," {
  let tabs = 0;
  let semis = 0;
  let commas = 0;
  for (const line of sampleLines.slice(0, 6)) {
    tabs += (line.match(/\t/g) ?? []).length;
    semis += (line.match(/;/g) ?? []).length;
    commas += (line.match(/,/g) ?? []).length;
  }
  if (tabs >= semis && tabs >= commas && tabs > 0) return "\t";
  if (semis >= commas && semis > 0) return ";";
  return ",";
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseTabularText(
  rawText: string,
  hasHeaderRow = true
): ParsedTableData {
  const lines = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return { delimiter: "\t", headers: [], rows: [] };
  }

  const delimiter = detectDelimiter(lines);
  const matrix = lines.map((line) => splitDelimitedLine(line, delimiter));
  const maxCols = Math.max(...matrix.map((r) => r.length));

  const padded = matrix.map((r) => {
    const copy = [...r];
    while (copy.length < maxCols) copy.push("");
    return copy;
  });

  if (hasHeaderRow && padded.length >= 1) {
    const first = padded[0] ?? [];
    const headers = first.map((h, idx) => h.trim() || `Col ${idx + 1}`);
    return { delimiter, headers, rows: padded.slice(1) };
  }

  const headers = Array.from({ length: maxCols }, (_, idx) => `Col ${idx + 1}`);
  return { delimiter, headers, rows: padded };
}

function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function findColumnIndex(
  headers: string[],
  aliases: readonly string[],
  fallbackIdx: number | null = null
): number | null {
  const normalized = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const exact = normalized.indexOf(alias);
    if (exact >= 0) return exact;
  }
  for (const alias of aliases) {
    const partial = normalized.findIndex((h) => h.includes(alias));
    if (partial >= 0) return partial;
  }
  return fallbackIdx !== null && fallbackIdx < headers.length ? fallbackIdx : null;
}

function cell(row: string[], idx: number | null): string {
  if (idx === null || idx < 0 || idx >= row.length) return "";
  return (row[idx] ?? "").trim();
}

/**
 * Parses installment expressions like "3/12", "10x", "12", or "Restam 5".
 * When formatted as "current/total" (e.g. "3/12"), shifts `inicioCobranca`
 * backwards by `current - 1` months relative to `anchorMonth`.
 */
export function parseInstallmentSpec(
  raw: string,
  anchorMonth: MonthKey
): { totalParcelas: number; inicioCobranca: MonthKey } {
  const clean = raw.trim();
  if (!clean) return { totalParcelas: 0, inicioCobranca: anchorMonth };

  const slashMatch = /^(\d{1,3})\s*\/\s*(\d{1,3})$/.exec(clean);
  if (slashMatch) {
    const current = Math.max(1, parseInt(slashMatch[1] ?? "1", 10));
    const total = Math.max(current, parseInt(slashMatch[2] ?? "1", 10));
    return {
      totalParcelas: total,
      inicioCobranca: addMonths(anchorMonth, -(current - 1)),
    };
  }

  const numMatch = /(\d{1,3})/.exec(clean);
  if (numMatch) {
    const count = Math.max(0, parseInt(numMatch[1] ?? "0", 10));
    return { totalParcelas: count, inicioCobranca: anchorMonth };
  }

  return { totalParcelas: 0, inicioCobranca: anchorMonth };
}

function parsePriority(raw: string): WishPriority {
  const low = normalizeHeader(raw);
  if (low.includes("alta") || low.includes("high")) return "alta";
  if (low.includes("baixa") || low.includes("low")) return "baixa";
  return "media";
}

function parseWishStatus(raw: string): WishStatus {
  const low = normalizeHeader(raw);
  if (
    low.includes("conquist") ||
    low.includes("alcanc") ||
    low.includes("comprad") ||
    low.includes("bought") ||
    low.includes("done")
  ) {
    return "conquistado";
  }
  if (low.includes("planej") || low.includes("plan")) return "planejado";
  if (low.includes("pesquis") || low.includes("research")) return "pesquisando";
  return "desejo";
}

function parseSubtype(raw: string, fallback: EntrySubtype, totalParcelas: number): EntrySubtype {
  const low = normalizeHeader(raw);
  if (low.includes("hq") || low.includes("manga") || low.includes("comic")) return "hq_manga";
  if (low.includes("assin") || low.includes("sub")) return "assinatura";
  if (low.includes("emprest") || low.includes("loan") || low.includes("consig")) return "emprestimo";
  if (low.includes("fix")) return "fixa";
  if (low.includes("parcel") || low.includes("install")) return "parcelado";
  if (totalParcelas > 1 && fallback === "assinatura") return "parcelado";
  return fallback;
}

export function mapTableToImportItems(
  table: ParsedTableData,
  targetKind: ImportTargetKind,
  defaults: ImportMappingDefaults
): NormalizedImportItem[] {
  const { headers, rows } = table;
  const out: NormalizedImportItem[] = [];

  if (targetKind === "entry") {
    const idxName = findColumnIndex(
      headers,
      ["nome", "item", "descricao", "produto", "servico", "conta", "titulo", "name", "title"],
      0
    );
    const idxVal = findColumnIndex(
      headers,
      ["valor_parcela", "parcela", "valor", "preco", "mensalidade", "amount", "value", "price"],
      1
    );
    const idxQty = findColumnIndex(
      headers,
      ["parcelas", "total_parcelas", "qtdd", "qtd", "vezes", "installments", "qty"],
      null
    );
    const idxCard = findColumnIndex(
      headers,
      ["cartao", "meio_pagamento", "banco", "pagamento", "card", "account", "payment"],
      null
    );
    const idxOwner = findColumnIndex(
      headers,
      ["responsavel", "pessoa", "dono", "quem", "owner", "person"],
      null
    );
    const idxCat = findColumnIndex(headers, ["categoria", "tipo_gasto", "category"], null);
    const idxSub = findColumnIndex(headers, ["subtipo", "tipo", "subtype"], null);
    const idxStart = findColumnIndex(headers, ["inicio", "inicio_cobranca", "mes", "start_month"], null);
    const idxDue = findColumnIndex(headers, ["vencimento", "dia_vencimento", "dia", "due_day"], null);
    const idxStore = findColumnIndex(headers, ["loja", "store"], null);
    const idxUrl = findColumnIndex(headers, ["url", "link"], null);

    for (const row of rows) {
      const nome = cell(row, idxName);
      if (!nome) continue;
      const valorReais = fromCents(toCents(cell(row, idxVal)));
      const spec = parseInstallmentSpec(cell(row, idxQty), defaults.anchorMonth);
      const rawStart = cell(row, idxStart);
      const inicioCobranca: MonthKey = isValidMonthKey(rawStart)
        ? rawStart
        : spec.inicioCobranca;
      const subtipo = parseSubtype(
        cell(row, idxSub),
        defaults.defaultSubtype,
        spec.totalParcelas
      );
      const dueRaw = parseInt(cell(row, idxDue), 10);
      const diaVencimento =
        Number.isFinite(dueRaw) && dueRaw >= 1 && dueRaw <= 31 ? dueRaw : null;

      out.push({
        kind: "entry",
        data: {
          nome,
          subtipo,
          valorParcelaReais: valorReais,
          totalParcelas: spec.totalParcelas,
          inicioCobranca,
          periodicidade: "mensal",
          meioPagamento: cell(row, idxCard) || defaults.defaultCard,
          diaVencimento,
          categoria: cell(row, idxCat) || defaults.defaultCategory || "Geral",
          responsavel: cell(row, idxOwner) || defaults.primaryOwner,
          loja: cell(row, idxStore) || undefined,
          url: cell(row, idxUrl) || undefined,
        },
      });
    }
    return out;
  }

  if (targetKind === "card") {
    const idxName = findColumnIndex(headers, ["nome", "cartao", "banco", "card", "name"], 0);
    const idxLimit = findColumnIndex(headers, ["limite_total", "limite", "limit", "credit_limit"], 1);
    const idxClose = findColumnIndex(headers, ["fechamento", "dia_fechamento", "closing_day"], null);
    const idxDue = findColumnIndex(headers, ["vencimento", "dia_vencimento", "due_day"], null);
    const idxInst = findColumnIndex(headers, ["instituicao", "banco", "institution"], null);

    for (const row of rows) {
      const nome = cell(row, idxName);
      if (!nome) continue;
      const closeNum = parseInt(cell(row, idxClose), 10);
      const dueNum = parseInt(cell(row, idxDue), 10);
      out.push({
        kind: "card",
        data: {
          nome,
          instituicao: cell(row, idxInst) || nome,
          categoriaCartao: "credito",
          limiteTotalReais: fromCents(toCents(cell(row, idxLimit))),
          diaFechamento: Number.isFinite(closeNum) && closeNum >= 1 && closeNum <= 31 ? closeNum : null,
          diaVencimento: Number.isFinite(dueNum) && dueNum >= 1 && dueNum <= 31 ? dueNum : null,
        },
      });
    }
    return out;
  }

  if (targetKind === "account") {
    const idxName = findColumnIndex(headers, ["nome", "conta", "banco", "account", "name"], 0);
    const idxBal = findColumnIndex(headers, ["saldo_atual", "saldo", "valor", "balance"], 1);
    const idxInst = findColumnIndex(headers, ["instituicao", "banco", "institution"], null);

    for (const row of rows) {
      const nome = cell(row, idxName);
      if (!nome) continue;
      out.push({
        kind: "account",
        data: {
          nome,
          instituicao: cell(row, idxInst) || nome,
          tipoConta: "corrente",
          saldoAtualReais: fromCents(toCents(cell(row, idxBal))),
        },
      });
    }
    return out;
  }

  if (targetKind === "goal") {
    const idxName = findColumnIndex(headers, ["nome", "objetivo", "meta_nome", "caixinha", "name", "goal"], 0);
    const idxTarget = findColumnIndex(headers, ["meta", "objetivo_valor", "target"], 1);
    const idxBal = findColumnIndex(headers, ["saldo_atual", "saldo", "guardado", "current"], 2);
    const idxContrib = findColumnIndex(headers, ["aporte_mensal", "aporte", "monthly"], null);
    const idxInst = findColumnIndex(headers, ["instituicao", "banco", "conta", "institution"], null);

    for (const row of rows) {
      const nome = cell(row, idxName);
      if (!nome) continue;
      out.push({
        kind: "goal",
        data: {
          nome,
          metaReais: fromCents(toCents(cell(row, idxTarget))),
          saldoAtualReais: fromCents(toCents(cell(row, idxBal))),
          aporteMensalReais: fromCents(toCents(cell(row, idxContrib))),
          instituicao: cell(row, idxInst),
        },
      });
    }
    return out;
  }

  // wish
  const idxName = findColumnIndex(headers, ["nome", "produto", "item", "peca", "desejo", "name", "product"], 0);
  const idxPrice = findColumnIndex(headers, ["preco_estimado", "preco", "valor", "price", "estimated_price"], 1);
  const idxPrio = findColumnIndex(headers, ["prioridade", "priority"], null);
  const idxProj = findColumnIndex(headers, ["projeto", "project"], null);
  const idxCat = findColumnIndex(headers, ["categoria", "category"], null);
  const idxTiming = findColumnIndex(headers, ["epoca_ideal", "epoca", "quando", "timing"], null);
  const idxStore = findColumnIndex(headers, ["loja", "store"], null);
  const idxUrl = findColumnIndex(headers, ["url", "link"], null);
  const idxStatus = findColumnIndex(headers, ["status", "estado"], null);

  for (const row of rows) {
    const nome = cell(row, idxName);
    if (!nome) continue;
    const projeto = cell(row, idxProj) || undefined;
    const rawStatus = cell(row, idxStatus);
    const status: WishStatus = rawStatus
      ? parseWishStatus(rawStatus)
      : projeto
        ? "planejado"
        : "desejo";
    out.push({
      kind: "wish",
      data: {
        nome,
        projeto,
        categoria: cell(row, idxCat) || defaults.defaultCategory || "Geral",
        prioridade: parsePriority(cell(row, idxPrio)),
        precoEstimadoReais: fromCents(toCents(cell(row, idxPrice))),
        epocaIdeal: cell(row, idxTiming) || undefined,
        loja: cell(row, idxStore) || undefined,
        url: cell(row, idxUrl) || undefined,
        status,
      },
    });
  }
  return out;
}

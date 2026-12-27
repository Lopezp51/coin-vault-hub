import type {
  AccountNote,
  AccountType,
  CardCategory,
  CardLimitMode,
  CardNote,
  Cents,
  EntryNote,
  EntrySubtype,
  ExtraIncome,
  GoalNote,
  GoalStatus,
  LoanPrepaymentMode,
  MonthKey,
  MonthlyCloseNote,
  RecurrenceFrequency,
  VaultFoldersConfig,
  WishNote,
  WishPriority,
  WishStatus,
  WishSubtype,
} from "../types";
import { getCurrentMonthKey, isValidMonthKey } from "./dates";
import { toCents } from "./money";

export type ParsedVaultNote =
  | { kind: "account"; data: AccountNote }
  | { kind: "card"; data: CardNote }
  | { kind: "entry"; data: EntryNote }
  | { kind: "close"; data: MonthlyCloseNote }
  | { kind: "goal"; data: GoalNote }
  | { kind: "wish"; data: WishNote };

export function stripWikilink(raw: string): string {
  const trimmed = raw.trim();
  const match = /^\[\[([^|\]]+)(?:\|([^\]]+))?\]\]$/.exec(trimmed);
  if (!match) return trimmed;
  return (match[2] ?? match[1] ?? "").trim();
}

function readFirst(
  fm: Record<string, unknown>,
  keys: readonly string[]
): unknown {
  for (const key of keys) {
    if (key in fm && fm[key] !== undefined && fm[key] !== null) {
      return fm[key];
    }
  }
  return undefined;
}

function readString(
  fm: Record<string, unknown>,
  keys: readonly string[],
  fallback = ""
): string {
  const v = readFirst(fm, keys);
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return fallback;
}

function readOptionalString(
  fm: Record<string, unknown>,
  keys: readonly string[]
): string | null {
  const value = readString(fm, keys, "");
  return value ? value : null;
}

function readBoolean(
  fm: Record<string, unknown>,
  keys: readonly string[],
  fallback: boolean
): boolean {
  const v = readFirst(fm, keys);
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const low = v.trim().toLowerCase();
    if (low === "true" || low === "sim" || low === "yes" || low === "1") {
      return true;
    }
    if (low === "false" || low === "nao" || low === "não" || low === "no" || low === "0") {
      return false;
    }
  }
  return fallback;
}

function readOptionalInt(
  fm: Record<string, unknown>,
  keys: readonly string[]
): number | null {
  const v = readFirst(fm, keys);
  if (typeof v === "number" && Number.isFinite(v)) return Math.trunc(v);
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v.trim());
    if (Number.isFinite(n)) return Math.trunc(n);
  }
  return null;
}

function readOptionalNumber(
  fm: Record<string, unknown>,
  keys: readonly string[]
): number | null {
  const v = readFirst(fm, keys);
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v.trim().replace(",", "."));
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function readStringList(
  fm: Record<string, unknown>,
  keys: readonly string[]
): string[] {
  const v = readFirst(fm, keys);
  if (Array.isArray(v)) {
    return v
      .map((item) => (typeof item === "string" ? stripWikilink(item) : String(item ?? "")))
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof v === "string" && v.trim()) {
    return v
      .split(",")
      .map((s) => stripWikilink(s))
      .filter(Boolean);
  }
  return [];
}

function readCentsRecord(
  fm: Record<string, unknown>,
  keys: readonly string[]
): Record<string, Cents> {
  const v = readFirst(fm, keys);
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, Cents> = {};
  for (const [k, rawVal] of Object.entries(v as Record<string, unknown>)) {
    const cleanKey = stripWikilink(k);
    if (cleanKey) out[cleanKey] = toCents(rawVal);
  }
  return out;
}

function readNumberRecord(
  fm: Record<string, unknown>,
  keys: readonly string[]
): Record<string, number> | null {
  const v = readFirst(fm, keys);
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out: Record<string, number> = {};
  for (const [k, rawVal] of Object.entries(v as Record<string, unknown>)) {
    const num =
      typeof rawVal === "number"
        ? rawVal
        : Number(String(rawVal ?? "").replace(",", "."));
    if (k.trim() && Number.isFinite(num) && num > 0) {
      out[k.trim()] = num;
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

function readExtraIncomes(fm: Record<string, unknown>): ExtraIncome[] {
  const raw = readFirst(fm, ["rendas_extras", "extra_incomes"]);
  if (typeof raw === "number" || typeof raw === "string") {
    const cents = toCents(raw);
    return cents !== 0 ? [{ descricao: "Extra", valorCents: cents }] : [];
  }
  if (!Array.isArray(raw)) return [];
  const list: ExtraIncome[] = [];
  for (const item of raw) {
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const obj = item as Record<string, unknown>;
      const desc = readString(obj, ["descricao", "description", "nome", "name"], "Extra");
      const cents = toCents(readFirst(obj, ["valor", "amount", "value"]));
      if (cents !== 0) list.push({ descricao: desc, valorCents: cents });
    }
  }
  return list;
}

function inferKindFromPath(
  filePath: string,
  folders: VaultFoldersConfig
): ParsedVaultNote["kind"] | null {
  const norm = filePath.replace(/\\/g, "/").toLowerCase();
  const checks: Array<[string, ParsedVaultNote["kind"]]> = [
    [folders.accounts, "account"],
    [folders.cards, "card"],
    [folders.entries, "entry"],
    [folders.closes, "close"],
    [folders.goals, "goal"],
    [folders.wish, "wish"],
  ];
  for (const [folder, kind] of checks) {
    const clean = folder.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").toLowerCase();
    if (clean && (norm.startsWith(`${clean}/`) || norm === clean)) {
      return kind;
    }
  }
  return null;
}

function normalizeKind(rawType: string): ParsedVaultNote["kind"] | null {
  const t = rawType.trim().toLowerCase();
  if (t === "conta" || t === "account" || t === "bank") return "account";
  if (t === "cartao" || t === "cartão" || t === "card" || t === "credit_card") {
    return "card";
  }
  if (
    t === "lancamento" ||
    t === "lançamento" ||
    t === "entry" ||
    t === "expense" ||
    t === "transaction" ||
    t === "parcelamento" ||
    t === "assinatura"
  ) {
    return "entry";
  }
  if (t === "fechamento" || t === "monthly_close" || t === "close") return "close";
  if (t === "caixinha" || t === "meta" || t === "goal" || t === "savings") return "goal";
  if (t === "wish" || t === "wishlist" || t === "desejo" || t === "conquista") {
    return "wish";
  }
  return null;
}

function normalizeEntrySubtype(raw: string, totalParcelas: number): EntrySubtype {
  const v = raw.trim().toLowerCase();
  if (v === "fixa" || v === "fixed") return "fixa";
  if (v === "parcelado" || v === "parcelamento" || v === "installment") return "parcelado";
  if (v === "assinatura" || v === "subscription") return "assinatura";
  if (v === "hq_manga" || v === "hq" || v === "manga" || v === "comics") return "hq_manga";
  if (v === "emprestimo" || v === "empréstimo" || v === "loan") return "emprestimo";
  if (v === "avulso" || v === "one_off" || v === "single") return "avulso";
  return totalParcelas > 1 ? "parcelado" : "assinatura";
}

function normalizeFrequency(raw: string): RecurrenceFrequency {
  const v = raw.trim().toLowerCase();
  if (v === "bimestral" || v === "bimonthly") return "bimestral";
  if (v === "trimestral" || v === "quarterly") return "trimestral";
  if (v === "anual" || v === "yearly" || v === "annual") return "anual";
  return "mensal";
}

function normalizeLoanPrepaymentMode(
  raw: string,
  subtipo: EntrySubtype,
  rate: number | null
): LoanPrepaymentMode {
  const v = raw.trim().toLowerCase();
  if (v === "ultimas" || v === "last" || v === "back") return "ultimas";
  if (v === "nenhum" || v === "none") return "nenhum";
  if (v === "qualquer" || v === "any") return "qualquer";
  if (subtipo === "emprestimo" && rate !== null && rate > 0) return "qualquer";
  return "nenhum";
}

function normalizeAccountType(raw: string): AccountType {
  const v = raw.trim().toLowerCase();
  if (v === "poupanca" || v === "poupança" || v === "savings") return "poupanca";
  if (v === "carteira" || v === "wallet" || v === "cash") return "carteira";
  if (v === "vr_va" || v === "vr" || v === "va" || v === "benefits") return "vr_va";
  return "corrente";
}

function normalizeCardCategory(raw: string): CardCategory {
  const v = raw.trim().toLowerCase();
  if (v === "loja_crediario" || v === "loja" || v === "store") return "loja_crediario";
  return "credito";
}

function normalizeLimitMode(raw: string): CardLimitMode {
  return raw.trim().toLowerCase() === "manual" ? "manual" : "auto";
}

function normalizeGoalStatus(raw: string): GoalStatus {
  const v = raw.trim().toLowerCase();
  if (v === "pausada" || v === "paused") return "pausada";
  if (v === "concluida" || v === "concluída" || v === "completed" || v === "done") {
    return "concluida";
  }
  return "ativa";
}

function normalizeWishPriority(raw: string): WishPriority {
  const v = raw.trim().toLowerCase();
  if (v === "alta" || v === "high") return "alta";
  if (v === "baixa" || v === "low") return "baixa";
  return "media";
}

function normalizeWishStatus(raw: string): WishStatus {
  const v = raw.trim().toLowerCase();
  if (v === "conquistado" || v === "alcancado" || v === "alcançado" || v === "bought" || v === "achieved") {
    return "conquistado";
  }
  if (v === "planejado" || v === "planned") return "planejado";
  if (v === "pesquisando" || v === "researching") return "pesquisando";
  return "desejo";
}

function normalizeWishSubtype(
  raw: string,
  status: WishStatus,
  projeto: string | null
): WishSubtype {
  const v = raw.trim().toLowerCase();
  if (v === "conquista" || v === "achieved") return "conquista";
  if (v === "projeto_item" || v === "projeto" || v === "project_item") return "projeto_item";
  if (v === "desejo" || v === "wish") return "desejo";
  if (status === "conquistado") return "conquista";
  if (projeto) return "projeto_item";
  return "desejo";
}

export function parseFinanceFrontmatter(
  filePath: string,
  basename: string,
  frontmatter: Record<string, unknown> | null | undefined,
  folders: VaultFoldersConfig,
  primaryOwner: string
): ParsedVaultNote | null {
  if (!frontmatter) return null;

  const rawType = readString(frontmatter, ["tipo", "type"], "");
  const kind = normalizeKind(rawType) ?? inferKindFromPath(filePath, folders);
  if (!kind) return null;

  if (kind === "account") {
    const nome = readString(frontmatter, ["nome", "name", "title"], basename);
    return {
      kind: "account",
      data: {
        path: filePath,
        basename,
        nome,
        instituicao: readString(frontmatter, ["instituicao", "institution", "bank"], nome),
        tipoConta: normalizeAccountType(readString(frontmatter, ["tipo_conta", "account_type"], "corrente")),
        saldoAtualCents: toCents(readFirst(frontmatter, ["saldo_atual", "balance", "saldo"])),
        incluirNoTotal: readBoolean(frontmatter, ["incluir_no_total", "include_in_total"], true),
        cor: readOptionalString(frontmatter, ["cor", "color"]),
        ultimaAtualizacao: readOptionalString(frontmatter, ["ultima_atualizacao", "updated_at"]),
        ativo: readBoolean(frontmatter, ["ativo", "active"], true),
      },
    };
  }

  if (kind === "card") {
    const nome = readString(frontmatter, ["nome", "name", "title"], basename);
    return {
      kind: "card",
      data: {
        path: filePath,
        basename,
        nome,
        instituicao: readString(frontmatter, ["instituicao", "institution", "bank"], nome),
        categoriaCartao: normalizeCardCategory(readString(frontmatter, ["categoria_cartao", "card_category"], "credito")),
        limiteTotalCents: toCents(readFirst(frontmatter, ["limite_total", "credit_limit", "limit"])),
        modoLimite: normalizeLimitMode(readString(frontmatter, ["modo_limite", "limit_mode"], "auto")),
        limiteUsadoManualCents: toCents(readFirst(frontmatter, ["limite_usado_manual", "limite_usado", "used_limit"])),
        diaFechamento: readOptionalInt(frontmatter, ["dia_fechamento", "closing_day"]),
        diaVencimento: readOptionalInt(frontmatter, ["dia_vencimento", "due_day"]),
        cor: readOptionalString(frontmatter, ["cor", "color"]),
        ativo: readBoolean(frontmatter, ["ativo", "active"], true),
      },
    };
  }

  if (kind === "entry") {
    const nome = readString(frontmatter, ["nome", "name", "title"], basename);
    const totalParcelas = Math.max(
      0,
      readOptionalInt(frontmatter, ["total_parcelas", "installments", "parcelas"]) ?? 0
    );
    const rawStart = readString(frontmatter, ["inicio_cobranca", "start_month", "inicio"], "");
    const inicioCobranca: MonthKey = isValidMonthKey(rawStart)
      ? rawStart
      : getCurrentMonthKey();
    const rawEnd = readString(frontmatter, ["fim_cobranca", "end_month", "fim"], "");
    const fimCobranca: MonthKey | null = isValidMonthKey(rawEnd) ? rawEnd : null;

    const rawPayment = readString(
      frontmatter,
      ["meio_pagamento", "cartao", "card", "account", "payment_method"],
      ""
    );

    const subtipo = normalizeEntrySubtype(
      readString(frontmatter, ["subtipo", "subtype", "entry_type"], ""),
      totalParcelas
    );
    const taxaJurosMensal = readOptionalNumber(frontmatter, [
      "taxa_juros_mensal",
      "monthly_interest_rate",
      "juros_mensal",
    ]);

    return {
      kind: "entry",
      data: {
        path: filePath,
        basename,
        nome,
        subtipo,
        valorParcelaCents: toCents(
          readFirst(frontmatter, ["valor_parcela", "valor", "amount", "installment_amount"])
        ),
        totalParcelas,
        inicioCobranca,
        fimCobranca,
        parcelasAntecipadas: Math.max(
          0,
          readOptionalInt(frontmatter, ["parcelas_antecipadas", "prepaid_installments"]) ?? 0
        ),
        parcelasPagas: Math.max(
          0,
          readOptionalInt(frontmatter, ["parcelas_pagas", "paid_installments"]) ?? 0
        ),
        periodicidade: normalizeFrequency(
          readString(frontmatter, ["periodicidade", "frequency"], "mensal")
        ),
        meioPagamento: stripWikilink(rawPayment),
        diaVencimento: readOptionalInt(frontmatter, ["dia_vencimento", "due_day", "vencimento"]),
        taxaJurosMensal,
        modoAntecipacao: normalizeLoanPrepaymentMode(
          readString(frontmatter, ["modo_antecipacao", "prepayment_mode"], ""),
          subtipo,
          taxaJurosMensal
        ),
        descontadoEmFolha: readBoolean(
          frontmatter,
          ["descontado_em_folha", "payroll_deducted", "consignado"],
          false
        ),
        diaUtilAnterior: readBoolean(
          frontmatter,
          ["dia_util_anterior", "previous_business_day"],
          false
        ),
        categoria: readString(frontmatter, ["categoria", "category"], "Geral"),
        editora: readOptionalString(frontmatter, ["editora", "publisher"]),
        responsavel: readString(frontmatter, ["responsavel", "owner", "person"], primaryOwner),
        divisao: readNumberRecord(frontmatter, ["divisao", "split"]),
        imagem: readOptionalString(frontmatter, ["imagem", "image", "cover"]),
        url: readOptionalString(frontmatter, ["url", "link"]),
        loja: readOptionalString(frontmatter, ["loja", "store"]),
        ativo: readBoolean(frontmatter, ["ativo", "active"], true),
        tags: readStringList(frontmatter, ["tags"]),
      },
    };
  }

  if (kind === "close") {
    const rawMes = readString(frontmatter, ["mes", "month"], basename);
    const mes: MonthKey = isValidMonthKey(rawMes) ? rawMes : getCurrentMonthKey();
    return {
      kind: "close",
      data: {
        path: filePath,
        basename,
        mes,
        salarioLiquidoCents: toCents(
          readFirst(frontmatter, ["salario_liquido", "salario", "net_salary", "salary"])
        ),
        rendasExtras: readExtraIncomes(frontmatter),
        pagos: readStringList(frontmatter, ["pagos", "paid"]),
        ajustesFaturaCents: readCentsRecord(frontmatter, ["ajustes_fatura", "invoice_adjustments"]),
        terceirosAcertados: readStringList(frontmatter, ["terceiros_acertados", "settled_people"]),
        saldosFechamentoCents: readCentsRecord(frontmatter, ["saldos_fechamento", "closing_balances"]),
        ultimaRevisao: readOptionalString(frontmatter, ["ultima_revisao", "last_review"]),
      },
    };
  }

  if (kind === "goal") {
    const nome = readString(frontmatter, ["nome", "name", "title"], basename);
    return {
      kind: "goal",
      data: {
        path: filePath,
        basename,
        nome,
        metaCents: toCents(readFirst(frontmatter, ["meta", "target", "target_amount"])),
        saldoAtualCents: toCents(readFirst(frontmatter, ["saldo_atual", "current_amount", "saldo"])),
        aporteMensalCents: toCents(readFirst(frontmatter, ["aporte_mensal", "monthly_contribution", "aporte"])),
        instituicao: stripWikilink(readString(frontmatter, ["instituicao", "institution", "conta"], "")),
        rendimentoAnualPct: readOptionalNumber(frontmatter, ["rendimento_anual_pct", "annual_yield_pct"]),
        status: normalizeGoalStatus(readString(frontmatter, ["status"], "ativa")),
        projetoVinculado: readOptionalString(frontmatter, ["projeto_vinculado", "linked_project"]),
        cor: readOptionalString(frontmatter, ["cor", "color"]),
      },
    };
  }

  // wish
  const nome = readString(frontmatter, ["nome", "name", "title"], basename);
  const status = normalizeWishStatus(readString(frontmatter, ["status"], "desejo"));
  const projeto = readOptionalString(frontmatter, ["projeto", "project"]);
  return {
    kind: "wish",
    data: {
      path: filePath,
      basename,
      nome,
      subtipo: normalizeWishSubtype(readString(frontmatter, ["subtipo", "subtype"], ""), status, projeto),
      projeto,
      categoria: readString(frontmatter, ["categoria", "category"], "Geral"),
      prioridade: normalizeWishPriority(readString(frontmatter, ["prioridade", "priority"], "media")),
      precoEstimadoCents: toCents(readFirst(frontmatter, ["preco_estimado", "estimated_price", "preco"])),
      precoPagoCents: toCents(readFirst(frontmatter, ["preco_pago", "paid_price"])),
      epocaIdeal: readOptionalString(frontmatter, ["epoca_ideal", "ideal_timing"]),
      loja: readOptionalString(frontmatter, ["loja", "store"]),
      url: readOptionalString(frontmatter, ["url", "link"]),
      imagem: readOptionalString(frontmatter, ["imagem", "image", "cover"]),
      status,
      anoConquista: readOptionalInt(frontmatter, ["ano_conquista", "achieved_year"]),
      dataCompra: readOptionalString(frontmatter, ["data_compra", "purchase_date"]),
    },
  };
}

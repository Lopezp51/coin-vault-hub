import { normalizePath, TFile, type App } from "obsidian";
import { buildObsidianBaseFiles } from "../data/basesGenerator";
import { getTodayIsoDate } from "../data/dates";
import type { NormalizedImportItem } from "../data/importer";
import { buildGenericSampleFiles } from "../data/sampleData";
import type {
  AccountType,
  CardCategory,
  CardLimitMode,
  CoinVaultSettings,
  EntrySubtype,
  GoalStatus,
  LoanPrepaymentMode,
  MonthKey,
  RecurrenceFrequency,
  ResolvedLanguage,
  VaultFoldersConfig,
  WishPriority,
  WishStatus,
} from "../types";
import { getDemoFiles } from "./indexer";

export async function ensureFolder(app: App, folderPath: string): Promise<void> {
  const clean = normalizePath(folderPath.trim());
  if (!clean || clean === "/" || clean === ".") return;

  const segments = clean.split("/").filter(Boolean);
  let current = "";
  for (const segment of segments) {
    current = current ? `${current}/${segment}` : segment;
    const existing = app.vault.getAbstractFileByPath(current);
    if (!existing) {
      await app.vault.createFolder(current);
    }
  }
}

export async function ensureDefaultFolders(
  app: App,
  folders: VaultFoldersConfig
): Promise<void> {
  const targets = [
    folders.accounts,
    folders.cards,
    folders.entries,
    `${folders.entries}/Fixas`,
    `${folders.entries}/Assinaturas`,
    `${folders.entries}/HQs e Mangás`,
    `${folders.entries}/Parcelamentos`,
    `${folders.entries}/Empréstimos`,
    folders.closes,
    folders.goals,
    folders.wish,
    folders.simulations,
    folders.bases,
    folders.assets,
  ];
  for (const dir of targets) {
    await ensureFolder(app, dir);
  }
}

/**
 * Safely updates frontmatter via Obsidian's processFrontMatter, preserving
 * unknown YAML properties and the user's Markdown note body intact.
 */
export async function updateNoteFrontmatter(
  app: App,
  file: TFile,
  updater: (fm: Record<string, unknown>) => void
): Promise<void> {
  await app.fileManager.processFrontMatter(file, (fm) => {
    updater(fm as Record<string, unknown>);
  });
}

export function sanitizeFilename(name: string): string {
  return name
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function yamlStr(value: string): string {
  return JSON.stringify(value);
}

async function createUniqueNote(
  app: App,
  folderPath: string,
  baseName: string,
  content: string
): Promise<TFile> {
  await ensureFolder(app, folderPath);
  const safeBase = sanitizeFilename(baseName) || `Nota-${Date.now()}`;
  let target = normalizePath(`${folderPath}/${safeBase}.md`);
  let counter = 2;
  while (app.vault.getAbstractFileByPath(target)) {
    target = normalizePath(`${folderPath}/${safeBase} (${counter}).md`);
    counter += 1;
  }
  return await app.vault.create(target, content);
}

export async function saveProductImage(
  app: App,
  folders: VaultFoldersConfig,
  rawName: string,
  data: ArrayBuffer
): Promise<string> {
  await ensureFolder(app, folders.assets);
  const safe = sanitizeFilename(rawName) || `produto-${Date.now()}.png`;
  let targetPath = normalizePath(`${folders.assets}/${safe}`);

  if (app.vault.getAbstractFileByPath(targetPath)) {
    const dotIdx = safe.lastIndexOf(".");
    const base = dotIdx > 0 ? safe.slice(0, dotIdx) : safe;
    const ext = dotIdx > 0 ? safe.slice(dotIdx) : ".png";
    targetPath = normalizePath(`${folders.assets}/${base}-${Date.now()}${ext}`);
  }

  await app.vault.createBinary(targetPath, data);
  return targetPath;
}

export async function ensureMonthlyCloseFile(
  app: App,
  settings: CoinVaultSettings,
  month: MonthKey
): Promise<TFile> {
  await ensureFolder(app, settings.folders.closes);
  const target = normalizePath(`${settings.folders.closes}/${month}.md`);
  const existing = app.vault.getAbstractFileByPath(target);
  if (existing instanceof TFile) return existing;

  const today = getTodayIsoDate();
  const content = `---
tipo: fechamento
mes: ${yamlStr(month)}
salario_liquido: ${settings.defaultMonthlySalary}
rendas_extras: []
pagos: []
ajustes_fatura: {}
terceiros_acertados: []
saldos_fechamento: {}
ultima_revisao: ${today}
---

# Fechamento ${month}
`;
  return await app.vault.create(target, content);
}

export async function toggleBillPaidInClose(
  app: App,
  settings: CoinVaultSettings,
  month: MonthKey,
  billId: string
): Promise<boolean> {
  const file = await ensureMonthlyCloseFile(app, settings, month);
  let nowPaid = false;
  await updateNoteFrontmatter(app, file, (fm) => {
    const current = Array.isArray(fm.pagos)
      ? fm.pagos.map((x) => String(x))
      : [];
    const norm = billId.trim().toLowerCase();
    const existsIdx = current.findIndex((x) => x.trim().toLowerCase() === norm);
    if (existsIdx >= 0) {
      current.splice(existsIdx, 1);
      nowPaid = false;
    } else {
      current.push(billId);
      nowPaid = true;
    }
    fm.pagos = current;
    fm.ultima_revisao = getTodayIsoDate();
  });
  return nowPaid;
}

export async function setInvoiceAdjustmentInClose(
  app: App,
  settings: CoinVaultSettings,
  month: MonthKey,
  cardName: string,
  adjustmentReais: number
): Promise<void> {
  const file = await ensureMonthlyCloseFile(app, settings, month);
  const rounded = Math.round(adjustmentReais * 100) / 100;
  await updateNoteFrontmatter(app, file, (fm) => {
    const map =
      fm.ajustes_fatura &&
      typeof fm.ajustes_fatura === "object" &&
      !Array.isArray(fm.ajustes_fatura)
        ? { ...(fm.ajustes_fatura as Record<string, unknown>) }
        : {};
    if (rounded === 0) {
      delete map[cardName];
    } else {
      map[cardName] = rounded;
    }
    fm.ajustes_fatura = map;
    fm.ultima_revisao = getTodayIsoDate();
  });
}

export async function togglePersonSettledInClose(
  app: App,
  settings: CoinVaultSettings,
  month: MonthKey,
  personName: string
): Promise<boolean> {
  const file = await ensureMonthlyCloseFile(app, settings, month);
  let nowSettled = false;
  await updateNoteFrontmatter(app, file, (fm) => {
    const current = Array.isArray(fm.terceiros_acertados)
      ? fm.terceiros_acertados.map((x) => String(x))
      : [];
    const norm = personName.trim().toLowerCase();
    const existsIdx = current.findIndex((x) => x.trim().toLowerCase() === norm);
    if (existsIdx >= 0) {
      current.splice(existsIdx, 1);
      nowSettled = false;
    } else {
      current.push(personName);
      nowSettled = true;
    }
    fm.terceiros_acertados = current;
    fm.ultima_revisao = getTodayIsoDate();
  });
  return nowSettled;
}

export async function updateMonthlySalaryInClose(
  app: App,
  settings: CoinVaultSettings,
  month: MonthKey,
  salaryReais: number
): Promise<void> {
  const file = await ensureMonthlyCloseFile(app, settings, month);
  const rounded = Math.max(0, Math.round(salaryReais * 100) / 100);
  await updateNoteFrontmatter(app, file, (fm) => {
    fm.salario_liquido = rounded;
    fm.ultima_revisao = getTodayIsoDate();
  });
}

export async function markMonthReviewedToday(
  app: App,
  settings: CoinVaultSettings,
  month: MonthKey
): Promise<void> {
  const file = await ensureMonthlyCloseFile(app, settings, month);
  await updateNoteFrontmatter(app, file, (fm) => {
    fm.ultima_revisao = getTodayIsoDate();
  });
}

export async function updateAccountBalance(
  app: App,
  accountPath: string,
  newBalanceReais: number
): Promise<void> {
  const file = app.vault.getAbstractFileByPath(accountPath);
  if (!(file instanceof TFile)) return;
  const rounded = Math.round(newBalanceReais * 100) / 100;
  await updateNoteFrontmatter(app, file, (fm) => {
    fm.saldo_atual = rounded;
    fm.ultima_atualizacao = getTodayIsoDate();
  });
}

export interface CreateEntryInput {
  nome: string;
  subtipo: EntrySubtype;
  valorParcelaReais: number;
  totalParcelas: number;
  inicioCobranca: MonthKey;
  periodicidade: RecurrenceFrequency;
  meioPagamento: string;
  diaVencimento: number | null;
  taxaJurosMensal?: number | null;
  modoAntecipacao?: LoanPrepaymentMode;
  descontadoEmFolha?: boolean;
  diaUtilAnterior?: boolean;
  parcelasPagas?: number;
  categoria: string;
  editora?: string;
  responsavel: string;
  loja?: string;
  url?: string;
  imagem?: string;
}

export async function createEntryNote(
  app: App,
  folders: VaultFoldersConfig,
  input: CreateEntryInput
): Promise<TFile> {
  const subFolderMap: Record<EntrySubtype, string> = {
    fixa: "Fixas",
    assinatura: "Assinaturas",
    hq_manga: "HQs e Mangás",
    parcelado: "Parcelamentos",
    emprestimo: "Empréstimos",
    avulso: "Parcelamentos",
  };
  const folder = `${folders.entries}/${subFolderMap[input.subtipo]}`;
  const rounded = Math.round(input.valorParcelaReais * 100) / 100;

  const lines = [
    "---",
    "tipo: lancamento",
    `subtipo: ${input.subtipo}`,
    `nome: ${yamlStr(input.nome)}`,
    `valor_parcela: ${rounded}`,
    `total_parcelas: ${Math.max(0, Math.trunc(input.totalParcelas))}`,
    `inicio_cobranca: ${yamlStr(input.inicioCobranca)}`,
    "parcelas_antecipadas: 0",
  ];
  if (input.parcelasPagas && input.parcelasPagas > 0) {
    lines.push(`parcelas_pagas: ${Math.trunc(input.parcelasPagas)}`);
  }
  lines.push(
    `periodicidade: ${input.periodicidade}`,
    `meio_pagamento: ${yamlStr(input.meioPagamento)}`
  );
  if (input.diaVencimento !== null) {
    lines.push(`dia_vencimento: ${Math.trunc(input.diaVencimento)}`);
  }
  if (input.taxaJurosMensal !== undefined && input.taxaJurosMensal !== null) {
    lines.push(`taxa_juros_mensal: ${input.taxaJurosMensal}`);
  }
  if (input.modoAntecipacao && input.subtipo === "emprestimo") {
    lines.push(`modo_antecipacao: ${input.modoAntecipacao}`);
  }
  if (input.descontadoEmFolha) {
    lines.push("descontado_em_folha: true");
  }
  if (input.diaUtilAnterior) {
    lines.push("dia_util_anterior: true");
  }
  lines.push(`categoria: ${yamlStr(input.categoria || "Geral")}`);
  if (input.editora?.trim()) {
    lines.push(`editora: ${yamlStr(input.editora.trim())}`);
  }
  lines.push(`responsavel: ${yamlStr(input.responsavel)}`);
  if (input.loja?.trim()) lines.push(`loja: ${yamlStr(input.loja.trim())}`);
  if (input.url?.trim()) lines.push(`url: ${yamlStr(input.url.trim())}`);
  if (input.imagem?.trim()) lines.push(`imagem: ${yamlStr(input.imagem.trim())}`);
  lines.push("ativo: true", "---", "", `# ${input.nome}`, "");

  return await createUniqueNote(app, folder, input.nome, lines.join("\n"));
}

export interface CreateWishInput {
  nome: string;
  projeto?: string;
  categoria: string;
  prioridade: WishPriority;
  precoEstimadoReais: number;
  epocaIdeal?: string;
  loja?: string;
  url?: string;
  imagem?: string;
  status?: WishStatus;
}

export async function createWishNote(
  app: App,
  folders: VaultFoldersConfig,
  input: CreateWishInput
): Promise<TFile> {
  const projeto = input.projeto?.trim() ?? "";
  const status: WishStatus = input.status ?? (projeto ? "planejado" : "desejo");
  const subtipo =
    status === "conquistado"
      ? "conquista"
      : projeto
        ? "projeto_item"
        : "desejo";
  const rounded = Math.round(input.precoEstimadoReais * 100) / 100;

  const lines = [
    "---",
    "tipo: wish",
    `subtipo: ${subtipo}`,
    `nome: ${yamlStr(input.nome)}`,
  ];
  if (projeto) lines.push(`projeto: ${yamlStr(projeto)}`);
  lines.push(
    `categoria: ${yamlStr(input.categoria || "Geral")}`,
    `prioridade: ${input.prioridade}`,
    `preco_estimado: ${rounded}`,
    "preco_pago: 0"
  );
  if (input.epocaIdeal?.trim()) {
    lines.push(`epoca_ideal: ${yamlStr(input.epocaIdeal.trim())}`);
  }
  if (input.loja?.trim()) lines.push(`loja: ${yamlStr(input.loja.trim())}`);
  if (input.url?.trim()) lines.push(`url: ${yamlStr(input.url.trim())}`);
  if (input.imagem?.trim()) lines.push(`imagem: ${yamlStr(input.imagem.trim())}`);
  lines.push(`status: ${status}`, "---", "", `# ${input.nome}`, "");

  return await createUniqueNote(app, folders.wish, input.nome, lines.join("\n"));
}

export interface CreateAccountInput {
  nome: string;
  instituicao: string;
  tipoConta: AccountType;
  saldoAtualReais: number;
  cor?: string;
}

export async function createAccountNote(
  app: App,
  folders: VaultFoldersConfig,
  input: CreateAccountInput
): Promise<TFile> {
  const rounded = Math.round(input.saldoAtualReais * 100) / 100;
  const lines = [
    "---",
    "tipo: conta",
    `nome: ${yamlStr(input.nome)}`,
    `instituicao: ${yamlStr(input.instituicao || input.nome)}`,
    `tipo_conta: ${input.tipoConta}`,
    `saldo_atual: ${rounded}`,
    "incluir_no_total: true",
  ];
  if (input.cor?.trim()) lines.push(`cor: ${yamlStr(input.cor.trim())}`);
  lines.push(`ultima_atualizacao: ${getTodayIsoDate()}`, "ativo: true", "---", "", `# ${input.nome}`, "");
  return await createUniqueNote(app, folders.accounts, input.nome, lines.join("\n"));
}

export interface CreateCardInput {
  nome: string;
  instituicao: string;
  categoriaCartao: CardCategory;
  limiteTotalReais: number;
  modoLimite: CardLimitMode;
  diaFechamento: number | null;
  diaVencimento: number | null;
  cor?: string;
}

export async function createCardNote(
  app: App,
  folders: VaultFoldersConfig,
  input: CreateCardInput
): Promise<TFile> {
  const rounded = Math.round(input.limiteTotalReais * 100) / 100;
  const lines = [
    "---",
    "tipo: cartao",
    `nome: ${yamlStr(input.nome)}`,
    `instituicao: ${yamlStr(input.instituicao || input.nome)}`,
    `categoria_cartao: ${input.categoriaCartao}`,
    `limite_total: ${rounded}`,
    `modo_limite: ${input.modoLimite}`,
    "limite_usado_manual: 0",
  ];
  if (input.diaFechamento !== null) {
    lines.push(`dia_fechamento: ${Math.trunc(input.diaFechamento)}`);
  }
  if (input.diaVencimento !== null) {
    lines.push(`dia_vencimento: ${Math.trunc(input.diaVencimento)}`);
  }
  if (input.cor?.trim()) lines.push(`cor: ${yamlStr(input.cor.trim())}`);
  lines.push("ativo: true", "---", "", `# ${input.nome}`, "");
  return await createUniqueNote(app, folders.cards, input.nome, lines.join("\n"));
}

export interface UpdateEntryPatch {
  nome: string;
  valorParcelaReais: number;
  totalParcelas: number;
  inicioCobranca: MonthKey;
  parcelasAntecipadas: number;
  parcelasPagas?: number;
  periodicidade: RecurrenceFrequency;
  meioPagamento: string;
  diaVencimento: number | null;
  taxaJurosMensal?: number | null;
  modoAntecipacao?: LoanPrepaymentMode;
  descontadoEmFolha?: boolean;
  diaUtilAnterior?: boolean;
  categoria: string;
  editora: string | null;
  responsavel: string;
  loja: string | null;
  url: string | null;
  imagem: string | null;
  ativo: boolean;
}

export async function updateEntryNote(
  app: App,
  entryPath: string,
  patch: UpdateEntryPatch
): Promise<void> {
  const file = app.vault.getAbstractFileByPath(entryPath);
  if (!(file instanceof TFile)) return;
  const rounded = Math.round(patch.valorParcelaReais * 100) / 100;
  await updateNoteFrontmatter(app, file, (fm) => {
    fm.nome = patch.nome.trim();
    fm.valor_parcela = rounded;
    fm.total_parcelas = Math.max(0, Math.trunc(patch.totalParcelas));
    fm.inicio_cobranca = patch.inicioCobranca;
    fm.parcelas_antecipadas = Math.max(0, Math.trunc(patch.parcelasAntecipadas));
    if (patch.parcelasPagas !== undefined) {
      const cleanPaid = Math.max(0, Math.trunc(patch.parcelasPagas));
      if (cleanPaid > 0) fm.parcelas_pagas = cleanPaid;
      else delete fm.parcelas_pagas;
    }
    fm.periodicidade = patch.periodicidade;
    fm.meio_pagamento = patch.meioPagamento.trim();
    if (patch.diaVencimento !== null) {
      fm.dia_vencimento = Math.trunc(patch.diaVencimento);
    } else {
      delete fm.dia_vencimento;
    }
    if (patch.taxaJurosMensal !== undefined) {
      if (patch.taxaJurosMensal !== null && Number.isFinite(patch.taxaJurosMensal) && patch.taxaJurosMensal > 0) {
        fm.taxa_juros_mensal = Math.round(patch.taxaJurosMensal * 1000) / 1000;
      } else {
        delete fm.taxa_juros_mensal;
      }
    }
    if (patch.modoAntecipacao !== undefined) {
      fm.modo_antecipacao = patch.modoAntecipacao;
    }
    if (patch.descontadoEmFolha !== undefined) {
      if (patch.descontadoEmFolha) fm.descontado_em_folha = true;
      else delete fm.descontado_em_folha;
    }
    if (patch.diaUtilAnterior !== undefined) {
      if (patch.diaUtilAnterior) fm.dia_util_anterior = true;
      else delete fm.dia_util_anterior;
    }
    fm.categoria = patch.categoria.trim() || "Geral";
    if (patch.editora?.trim()) fm.editora = patch.editora.trim();
    else delete fm.editora;
    fm.responsavel = patch.responsavel.trim();
    if (patch.loja?.trim()) fm.loja = patch.loja.trim();
    else delete fm.loja;
    if (patch.url?.trim()) fm.url = patch.url.trim();
    else delete fm.url;
    if (patch.imagem?.trim()) fm.imagem = patch.imagem.trim();
    else delete fm.imagem;
    fm.ativo = patch.ativo;
  });
}

export async function prepayEntryInstallments(
  app: App,
  entryPath: string,
  newTotalPrepaid: number,
  options?: { newPaidFront?: number; newMonthlyRatePct?: number | null }
): Promise<void> {
  const file = app.vault.getAbstractFileByPath(entryPath);
  if (!(file instanceof TFile)) return;
  await updateNoteFrontmatter(app, file, (fm) => {
    const total = Number(fm.total_parcelas ?? 0) || 0;
    const clamped = Math.max(0, Math.min(total, Math.trunc(newTotalPrepaid)));
    fm.parcelas_antecipadas = clamped;
    if (options?.newPaidFront !== undefined) {
      const clampedFront = Math.max(
        0,
        Math.min(total - clamped, Math.trunc(options.newPaidFront))
      );
      if (clampedFront > 0) fm.parcelas_pagas = clampedFront;
      else delete fm.parcelas_pagas;
    }
    if (options?.newMonthlyRatePct !== undefined) {
      if (
        options.newMonthlyRatePct !== null &&
        Number.isFinite(options.newMonthlyRatePct) &&
        options.newMonthlyRatePct > 0
      ) {
        fm.taxa_juros_mensal = Math.round(options.newMonthlyRatePct * 1000) / 1000;
      } else {
        delete fm.taxa_juros_mensal;
      }
    }
  });
}

export async function toggleEntryActive(
  app: App,
  entryPath: string,
  nextActive: boolean
): Promise<void> {
  const file = app.vault.getAbstractFileByPath(entryPath);
  if (!(file instanceof TFile)) return;
  await updateNoteFrontmatter(app, file, (fm) => {
    fm.ativo = nextActive;
  });
}

export async function trashVaultNote(app: App, path: string): Promise<void> {
  const file = app.vault.getAbstractFileByPath(path);
  if (file instanceof TFile) {
    await app.vault.trash(file, true);
  }
}

export interface UpdateCardPatch {
  limiteTotalReais: number;
  modoLimite: CardLimitMode;
  limiteUsadoManualReais: number;
  diaFechamento: number | null;
  diaVencimento: number | null;
  cor: string | null;
}

export async function updateCardNote(
  app: App,
  cardPath: string,
  patch: UpdateCardPatch
): Promise<void> {
  const file = app.vault.getAbstractFileByPath(cardPath);
  if (!(file instanceof TFile)) return;
  await updateNoteFrontmatter(app, file, (fm) => {
    fm.limite_total = Math.max(0, Math.round(patch.limiteTotalReais * 100) / 100);
    fm.modo_limite = patch.modoLimite;
    fm.limite_usado_manual = Math.max(
      0,
      Math.round(patch.limiteUsadoManualReais * 100) / 100
    );
    if (patch.diaFechamento !== null) {
      fm.dia_fechamento = Math.trunc(patch.diaFechamento);
    } else {
      delete fm.dia_fechamento;
    }
    if (patch.diaVencimento !== null) {
      fm.dia_vencimento = Math.trunc(patch.diaVencimento);
    } else {
      delete fm.dia_vencimento;
    }
    if (patch.cor?.trim()) fm.cor = patch.cor.trim();
    else delete fm.cor;
  });
}

export interface CreateGoalInput {
  nome: string;
  metaReais: number;
  saldoAtualReais: number;
  aporteMensalReais: number;
  instituicao: string;
  rendimentoAnualPct: number | null;
  status: GoalStatus;
  projetoVinculado: string | null;
  cor: string | null;
}

export async function createGoalNote(
  app: App,
  folders: VaultFoldersConfig,
  input: CreateGoalInput
): Promise<TFile> {
  const r = (v: number) => Math.max(0, Math.round(v * 100) / 100);
  const lines = [
    "---",
    "tipo: caixinha",
    `nome: ${yamlStr(input.nome.trim())}`,
    `meta: ${r(input.metaReais)}`,
    `saldo_atual: ${r(input.saldoAtualReais)}`,
    `aporte_mensal: ${r(input.aporteMensalReais)}`,
    `instituicao: ${yamlStr(input.instituicao.trim())}`,
  ];
  if (input.rendimentoAnualPct !== null) {
    lines.push(`rendimento_anual_pct: ${input.rendimentoAnualPct}`);
  }
  lines.push(`status: ${input.status}`);
  if (input.projetoVinculado?.trim()) {
    lines.push(`projeto_vinculado: ${yamlStr(input.projetoVinculado.trim())}`);
  }
  if (input.cor?.trim()) {
    lines.push(`cor: ${yamlStr(input.cor.trim())}`);
  }
  lines.push(
    "---",
    "",
    `# ${input.nome.trim()}`,
    "",
    "## Histórico de Aportes",
    ""
  );
  return await createUniqueNote(app, folders.goals, input.nome, lines.join("\n"));
}

export async function updateGoalNote(
  app: App,
  goalPath: string,
  patch: CreateGoalInput
): Promise<void> {
  const file = app.vault.getAbstractFileByPath(goalPath);
  if (!(file instanceof TFile)) return;
  const r = (v: number) => Math.max(0, Math.round(v * 100) / 100);
  await updateNoteFrontmatter(app, file, (fm) => {
    fm.nome = patch.nome.trim();
    fm.meta = r(patch.metaReais);
    fm.saldo_atual = r(patch.saldoAtualReais);
    fm.aporte_mensal = r(patch.aporteMensalReais);
    fm.instituicao = patch.instituicao.trim();
    if (patch.rendimentoAnualPct !== null) {
      fm.rendimento_anual_pct = patch.rendimentoAnualPct;
    } else {
      delete fm.rendimento_anual_pct;
    }
    fm.status = patch.status;
    if (patch.projetoVinculado?.trim()) {
      fm.projeto_vinculado = patch.projetoVinculado.trim();
    } else {
      delete fm.projeto_vinculado;
    }
    if (patch.cor?.trim()) fm.cor = patch.cor.trim();
    else delete fm.cor;
  });
}

export async function recordGoalContribution(
  app: App,
  goalPath: string,
  deltaReais: number,
  noteText: string,
  optionalAccountPath: string | null
): Promise<void> {
  const file = app.vault.getAbstractFileByPath(goalPath);
  if (!(file instanceof TFile)) return;
  const deltaRounded = Math.round(deltaReais * 100) / 100;
  if (deltaRounded === 0) return;

  await updateNoteFrontmatter(app, file, (fm) => {
    const current = Number(fm.saldo_atual ?? 0) || 0;
    const next = Math.max(0, Math.round((current + deltaRounded) * 100) / 100);
    fm.saldo_atual = next;
    const meta = Number(fm.meta ?? 0) || 0;
    if (meta > 0 && next >= meta && fm.status === "ativa") {
      fm.status = "concluida";
    }
  });

  // Append dated log entry preserving all existing user Markdown content
  const today = getTodayIsoDate();
  const sign = deltaRounded >= 0 ? "+" : "-";
  const formattedAmt = Math.abs(deltaRounded).toFixed(2).replace(".", ",");
  const suffix = noteText.trim() ? ` (${noteText.trim()})` : "";
  const logLine = `- ${today}: ${sign}R$ ${formattedAmt}${suffix}`;

  await app.vault.process(file, (content) => {
    if (content.includes("## Histórico de Aportes")) {
      return `${content.trimEnd()}\n${logLine}\n`;
    }
    return `${content.trimEnd()}\n\n## Histórico de Aportes\n${logLine}\n`;
  });

  // Optionally deduct contribution from (or return withdrawal to) selected bank account
  if (optionalAccountPath) {
    const accFile = app.vault.getAbstractFileByPath(optionalAccountPath);
    if (accFile instanceof TFile) {
      await updateNoteFrontmatter(app, accFile, (fm) => {
        const cur = Number(fm.saldo_atual ?? 0) || 0;
        fm.saldo_atual = Math.round((cur - deltaRounded) * 100) / 100;
        fm.ultima_atualizacao = today;
      });
    }
  }
}

export interface UpdateWishPatch {
  nome: string;
  projeto: string | null;
  categoria: string;
  prioridade: WishPriority;
  precoEstimadoReais: number;
  precoPagoReais: number;
  epocaIdeal: string | null;
  loja: string | null;
  url: string | null;
  imagem: string | null;
  status: WishStatus;
  anoConquista: number | null;
  dataCompra: string | null;
}

export async function updateWishNote(
  app: App,
  wishPath: string,
  patch: UpdateWishPatch
): Promise<void> {
  const file = app.vault.getAbstractFileByPath(wishPath);
  if (!(file instanceof TFile)) return;
  const r = (v: number) => Math.max(0, Math.round(v * 100) / 100);
  const subtipo =
    patch.status === "conquistado"
      ? "conquista"
      : patch.projeto?.trim()
        ? "projeto_item"
        : "desejo";

  await updateNoteFrontmatter(app, file, (fm) => {
    fm.nome = patch.nome.trim();
    fm.subtipo = subtipo;
    if (patch.projeto?.trim()) fm.projeto = patch.projeto.trim();
    else delete fm.projeto;
    fm.categoria = patch.categoria.trim() || "Geral";
    fm.prioridade = patch.prioridade;
    fm.preco_estimado = r(patch.precoEstimadoReais);
    fm.preco_pago = r(patch.precoPagoReais);
    if (patch.epocaIdeal?.trim()) fm.epoca_ideal = patch.epocaIdeal.trim();
    else delete fm.epoca_ideal;
    if (patch.loja?.trim()) fm.loja = patch.loja.trim();
    else delete fm.loja;
    if (patch.url?.trim()) fm.url = patch.url.trim();
    else delete fm.url;
    if (patch.imagem?.trim()) fm.imagem = patch.imagem.trim();
    else delete fm.imagem;
    fm.status = patch.status;
    if (patch.anoConquista !== null) fm.ano_conquista = Math.trunc(patch.anoConquista);
    else delete fm.ano_conquista;
    if (patch.dataCompra?.trim()) fm.data_compra = patch.dataCompra.trim();
    else delete fm.data_compra;
  });
}

export async function markWishAsAchieved(
  app: App,
  wishPath: string,
  paidPriceReais: number,
  purchaseDateIso: string
): Promise<void> {
  const file = app.vault.getAbstractFileByPath(wishPath);
  if (!(file instanceof TFile)) return;
  const rounded = Math.max(0, Math.round(paidPriceReais * 100) / 100);
  const cleanDate = purchaseDateIso.trim() || getTodayIsoDate();
  const year = Number(cleanDate.slice(0, 4)) || new Date().getFullYear();

  await updateNoteFrontmatter(app, file, (fm) => {
    fm.status = "conquistado";
    if (!fm.projeto) {
      fm.subtipo = "conquista";
    }
    fm.preco_pago = rounded;
    fm.data_compra = cleanDate;
    fm.ano_conquista = year;
  });
}

export async function saveSimulationNote(
  app: App,
  folders: VaultFoldersConfig,
  title: string,
  markdownBody: string
): Promise<TFile> {
  const today = getTodayIsoDate();
  const content = `---
tipo: simulacao
nome: ${yamlStr(title)}
criado_em: ${today}
---

# ${title}

${markdownBody}
`;
  return await createUniqueNote(app, folders.simulations, title, content);
}

export async function createGenericDemoData(
  app: App,
  settings: CoinVaultSettings,
  baseMonth: MonthKey
): Promise<number> {
  await ensureDefaultFolders(app, settings.folders);
  const files = buildGenericSampleFiles(
    settings.folders,
    baseMonth,
    settings.primaryOwner
  );
  let created = 0;

  for (const item of files) {
    const normalized = normalizePath(item.path);
    const parentIdx = normalized.lastIndexOf("/");
    if (parentIdx > 0) {
      await ensureFolder(app, normalized.slice(0, parentIdx));
    }
    if (!app.vault.getAbstractFileByPath(normalized)) {
      await app.vault.create(normalized, item.content);
      created += 1;
    }
  }

  return created;
}

export async function removeGenericDemoData(app: App): Promise<number> {
  const demoFiles = getDemoFiles(app);
  let removed = 0;
  for (const file of demoFiles) {
    await app.vault.trash(file, true);
    removed += 1;
  }
  return removed;
}

export async function generateObsidianBaseViews(
  app: App,
  settings: CoinVaultSettings,
  lang: ResolvedLanguage
): Promise<number> {
  await ensureFolder(app, settings.folders.bases);
  const files = buildObsidianBaseFiles(settings.folders, lang);
  let written = 0;
  for (const item of files) {
    const target = normalizePath(`${settings.folders.bases}/${item.filename}`);
    const existing = app.vault.getAbstractFileByPath(target);
    if (existing instanceof TFile) {
      await app.vault.modify(existing, item.content);
    } else {
      await app.vault.create(target, item.content);
    }
    written += 1;
  }
  return written;
}

export async function importNormalizedItemsToVault(
  app: App,
  folders: VaultFoldersConfig,
  items: NormalizedImportItem[]
): Promise<number> {
  let created = 0;
  for (const item of items) {
    if (item.kind === "entry") {
      await createEntryNote(app, folders, item.data);
      created += 1;
    } else if (item.kind === "card") {
      await createCardNote(app, folders, {
        ...item.data,
        modoLimite: "auto",
      });
      created += 1;
    } else if (item.kind === "account") {
      await createAccountNote(app, folders, item.data);
      created += 1;
    } else if (item.kind === "goal") {
      await createGoalNote(app, folders, {
        ...item.data,
        rendimentoAnualPct: null,
        status: "ativa",
        projetoVinculado: null,
        cor: null,
      });
      created += 1;
    } else if (item.kind === "wish") {
      await createWishNote(app, folders, item.data);
      created += 1;
    }
  }
  return created;
}

export async function saveAnalyticsReportNote(
  app: App,
  folders: VaultFoldersConfig,
  year: number,
  markdownContent: string
): Promise<TFile> {
  await ensureFolder(app, folders.closes);
  const target = normalizePath(`${folders.closes}/Retrospectiva-${year}.md`);
  const existing = app.vault.getAbstractFileByPath(target);
  if (existing instanceof TFile) {
    await app.vault.modify(existing, markdownContent);
    return existing;
  }
  return await app.vault.create(target, markdownContent);
}

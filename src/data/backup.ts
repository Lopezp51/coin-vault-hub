import type {
  CoinVaultSettings,
  VaultFinanceSnapshot,
} from "../types";
import { DEFAULT_FOLDERS, DEFAULT_SETTINGS } from "../types";
import { fromCents } from "./money";

export interface SettingsBackupEnvelope {
  schema: "coin-vault-hub-settings-v1";
  exportedAt: string;
  settings: CoinVaultSettings;
}

export function serializeSettingsBackup(settings: CoinVaultSettings): string {
  const payload: SettingsBackupEnvelope = {
    schema: "coin-vault-hub-settings-v1",
    exportedAt: new Date().toISOString(),
    settings,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseSettingsBackup(rawJson: string): CoinVaultSettings | null {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return null;

    const candidate =
      parsed.schema === "coin-vault-hub-settings-v1" &&
      parsed.settings &&
      typeof parsed.settings === "object"
        ? (parsed.settings as Record<string, unknown>)
        : parsed;

    const foldersRaw =
      candidate.folders && typeof candidate.folders === "object"
        ? (candidate.folders as Record<string, unknown>)
        : {};

    const readStr = (obj: Record<string, unknown>, key: string, fb: string) =>
      typeof obj[key] === "string" && (obj[key] as string).trim()
        ? (obj[key] as string).trim()
        : fb;

    const readBool = (obj: Record<string, unknown>, key: string, fb: boolean) =>
      typeof obj[key] === "boolean" ? (obj[key] as boolean) : fb;

    const people = Array.isArray(candidate.knownPeople)
      ? candidate.knownPeople
          .map((x) => (typeof x === "string" ? x.trim() : ""))
          .filter(Boolean)
      : DEFAULT_SETTINGS.knownPeople;

    const lang = candidate.language;
    const currency = candidate.currency;
    const layout = candidate.settingsLayout;
    const wishMode = candidate.wishViewMode;

    return {
      language:
        lang === "auto" || lang === "pt-BR" || lang === "en"
          ? lang
          : DEFAULT_SETTINGS.language,
      currency:
        currency === "auto" ||
        currency === "BRL" ||
        currency === "USD" ||
        currency === "EUR"
          ? currency
          : DEFAULT_SETTINGS.currency,
      primaryOwner: readStr(
        candidate,
        "primaryOwner",
        DEFAULT_SETTINGS.primaryOwner
      ),
      knownPeople: people.length > 0 ? people : [...DEFAULT_SETTINGS.knownPeople],
      defaultMonthlySalary:
        typeof candidate.defaultMonthlySalary === "number" &&
        Number.isFinite(candidate.defaultMonthlySalary)
          ? Math.max(0, candidate.defaultMonthlySalary)
          : DEFAULT_SETTINGS.defaultMonthlySalary,
      enableDynamicBankTheme: readBool(
        candidate,
        "enableDynamicBankTheme",
        DEFAULT_SETTINGS.enableDynamicBankTheme
      ),
      privacyModeDefault: readBool(
        candidate,
        "privacyModeDefault",
        DEFAULT_SETTINGS.privacyModeDefault
      ),
      enableInvestmentsModule: readBool(
        candidate,
        "enableInvestmentsModule",
        DEFAULT_SETTINGS.enableInvestmentsModule
      ),
      settingsLayout:
        layout === "tabs" || layout === "list"
          ? layout
          : DEFAULT_SETTINGS.settingsLayout,
      wishViewMode:
        wishMode === "cards" || wishMode === "list" || wishMode === "table"
          ? wishMode
          : DEFAULT_SETTINGS.wishViewMode,
      folders: {
        accounts: readStr(foldersRaw, "accounts", DEFAULT_FOLDERS.accounts),
        cards: readStr(foldersRaw, "cards", DEFAULT_FOLDERS.cards),
        entries: readStr(foldersRaw, "entries", DEFAULT_FOLDERS.entries),
        closes: readStr(foldersRaw, "closes", DEFAULT_FOLDERS.closes),
        goals: readStr(foldersRaw, "goals", DEFAULT_FOLDERS.goals),
        wish: readStr(foldersRaw, "wish", DEFAULT_FOLDERS.wish),
        simulations: readStr(
          foldersRaw,
          "simulations",
          DEFAULT_FOLDERS.simulations
        ),
        bases: readStr(foldersRaw, "bases", DEFAULT_FOLDERS.bases),
        assets: readStr(foldersRaw, "assets", DEFAULT_FOLDERS.assets),
      },
    };
  } catch {
    return null;
  }
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[;"\n\r,]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportEntriesToCsv(snapshot: VaultFinanceSnapshot): string {
  const header = [
    "Nome",
    "Subtipo",
    "Valor Parcela",
    "Total Parcelas",
    "Inicio Cobranca",
    "Parcelas Pagas",
    "Parcelas Antecipadas",
    "Periodicidade",
    "Meio Pagamento",
    "Dia Vencimento",
    "Taxa Juros Mensal %",
    "Consignado",
    "Categoria",
    "Responsavel",
    "Ativo",
    "Loja",
    "URL",
  ];

  const rows = snapshot.entries.map((e) => [
    e.nome,
    e.subtipo,
    fromCents(e.valorParcelaCents).toFixed(2),
    e.totalParcelas,
    e.inicioCobranca,
    e.parcelasPagas,
    e.parcelasAntecipadas,
    e.periodicidade,
    e.meioPagamento,
    e.diaVencimento ?? "",
    e.taxaJurosMensal ?? "",
    e.descontadoEmFolha ? "sim" : "nao",
    e.categoria,
    e.responsavel,
    e.ativo ? "sim" : "nao",
    e.loja ?? "",
    e.url ?? "",
  ]);

  const lines = [header, ...rows].map((r) => r.map(escapeCsvCell).join(";"));
  return "\uFEFF" + lines.join("\n") + "\n";
}

export function exportWishesToCsv(snapshot: VaultFinanceSnapshot): string {
  const header = [
    "Nome",
    "Status",
    "Projeto",
    "Categoria",
    "Prioridade",
    "Preco Estimado",
    "Preco Pago",
    "Epoca Ideal",
    "Loja",
    "URL",
    "Ano Conquista",
    "Data Compra",
  ];

  const rows = snapshot.wishes.map((w) => [
    w.nome,
    w.status,
    w.projeto ?? "",
    w.categoria,
    w.prioridade,
    fromCents(w.precoEstimadoCents).toFixed(2),
    fromCents(w.precoPagoCents).toFixed(2),
    w.epocaIdeal ?? "",
    w.loja ?? "",
    w.url ?? "",
    w.anoConquista ?? "",
    w.dataCompra ?? "",
  ]);

  const lines = [header, ...rows].map((r) => r.map(escapeCsvCell).join(";"));
  return "\uFEFF" + lines.join("\n") + "\n";
}

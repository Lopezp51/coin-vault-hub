export type MonthKey = `${number}-${string}`;
export type Cents = number;

export type HubTab =
  | "overview"
  | "expenses"
  | "projection"
  | "limits"
  | "goals"
  | "wish"
  | "investments";

export type LanguageSetting = "auto" | "pt-BR" | "en";
export type ResolvedLanguage = "pt-BR" | "en";
export type CurrencySetting = "auto" | "BRL" | "USD" | "EUR";
export type ResolvedCurrency = "BRL" | "USD" | "EUR";
export type SettingsLayoutMode = "tabs" | "list";
export type ProductViewMode = "cards" | "list" | "table";

export interface NavigationEntry {
  tab: HubTab;
  month: MonthKey;
  cardFilter: string | null;
  ownerFilter: string | null;
  projectFilter: string | null;
  search: string;
}

export type AccountType = "corrente" | "poupanca" | "carteira" | "vr_va";

export interface AccountNote {
  path: string;
  basename: string;
  nome: string;
  instituicao: string;
  tipoConta: AccountType;
  saldoAtualCents: Cents;
  incluirNoTotal: boolean;
  cor: string | null;
  ultimaAtualizacao: string | null;
  ativo: boolean;
}

export type CardCategory = "credito" | "loja_crediario";
export type CardLimitMode = "auto" | "manual";

export interface CardNote {
  path: string;
  basename: string;
  nome: string;
  instituicao: string;
  categoriaCartao: CardCategory;
  limiteTotalCents: Cents;
  modoLimite: CardLimitMode;
  limiteUsadoManualCents: Cents;
  diaFechamento: number | null;
  diaVencimento: number | null;
  cor: string | null;
  ativo: boolean;
}

export type EntrySubtype =
  | "fixa"
  | "parcelado"
  | "assinatura"
  | "hq_manga"
  | "emprestimo"
  | "avulso";

export type RecurrenceFrequency = "mensal" | "bimestral" | "trimestral" | "anual";

export type LoanPrepaymentMode = "qualquer" | "ultimas" | "nenhum";

export interface EntryNote {
  path: string;
  basename: string;
  nome: string;
  subtipo: EntrySubtype;
  valorParcelaCents: Cents;
  totalParcelas: number;
  inicioCobranca: MonthKey;
  fimCobranca: MonthKey | null;
  parcelasAntecipadas: number;
  parcelasPagas: number;
  periodicidade: RecurrenceFrequency;
  meioPagamento: string;
  diaVencimento: number | null;
  taxaJurosMensal: number | null;
  modoAntecipacao: LoanPrepaymentMode;
  descontadoEmFolha: boolean;
  diaUtilAnterior: boolean;
  categoria: string;
  editora: string | null;
  responsavel: string;
  divisao: Record<string, number> | null;
  imagem: string | null;
  url: string | null;
  loja: string | null;
  ativo: boolean;
  tags: string[];
}

export interface ExtraIncome {
  descricao: string;
  valorCents: Cents;
}

export interface MonthlyCloseNote {
  path: string;
  basename: string;
  mes: MonthKey;
  salarioLiquidoCents: Cents;
  rendasExtras: ExtraIncome[];
  pagos: string[];
  ajustesFaturaCents: Record<string, Cents>;
  terceirosAcertados: string[];
  saldosFechamentoCents: Record<string, Cents>;
  ultimaRevisao: string | null;
}

export type GoalStatus = "ativa" | "pausada" | "concluida";

export interface GoalNote {
  path: string;
  basename: string;
  nome: string;
  metaCents: Cents;
  saldoAtualCents: Cents;
  aporteMensalCents: Cents;
  instituicao: string;
  rendimentoAnualPct: number | null;
  status: GoalStatus;
  projetoVinculado: string | null;
  cor: string | null;
}

export type WishSubtype = "desejo" | "projeto_item" | "conquista";
export type WishPriority = "alta" | "media" | "baixa";
export type WishStatus = "desejo" | "planejado" | "pesquisando" | "conquistado";

export interface WishNote {
  path: string;
  basename: string;
  nome: string;
  subtipo: WishSubtype;
  projeto: string | null;
  categoria: string;
  prioridade: WishPriority;
  precoEstimadoCents: Cents;
  precoPagoCents: Cents;
  epocaIdeal: string | null;
  loja: string | null;
  url: string | null;
  imagem: string | null;
  status: WishStatus;
  anoConquista: number | null;
  dataCompra: string | null;
}

export interface VaultFinanceSnapshot {
  accounts: AccountNote[];
  cards: CardNote[];
  entries: EntryNote[];
  closes: MonthlyCloseNote[];
  goals: GoalNote[];
  wishes: WishNote[];
  indexedAt: number;
}

export interface VaultFoldersConfig {
  accounts: string;
  cards: string;
  entries: string;
  closes: string;
  goals: string;
  wish: string;
  simulations: string;
  bases: string;
  assets: string;
}

export interface CoinVaultSettings {
  language: LanguageSetting;
  currency: CurrencySetting;
  primaryOwner: string;
  knownPeople: string[];
  defaultMonthlySalary: number;
  enableDynamicBankTheme: boolean;
  privacyModeDefault: boolean;
  enableInvestmentsModule: boolean;
  settingsLayout: SettingsLayoutMode;
  wishViewMode: ProductViewMode;
  folders: VaultFoldersConfig;
}

export const DEFAULT_FOLDERS: VaultFoldersConfig = {
  accounts: "Contas",
  cards: "Cartões",
  entries: "Lançamentos",
  closes: "Fechamentos",
  goals: "Caixinhas",
  wish: "Wishlist",
  simulations: "Simulações",
  bases: "Bases",
  assets: "assets/produtos",
};

export const DEFAULT_SETTINGS: CoinVaultSettings = {
  language: "auto",
  currency: "auto",
  primaryOwner: "Titular",
  knownPeople: ["Titular"],
  defaultMonthlySalary: 0,
  enableDynamicBankTheme: true,
  privacyModeDefault: false,
  enableInvestmentsModule: false,
  settingsLayout: "tabs",
  wishViewMode: "cards",
  folders: { ...DEFAULT_FOLDERS },
};

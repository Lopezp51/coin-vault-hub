import { ItemView, Notice, type WorkspaceLeaf } from "obsidian";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  IconArrowLeft,
  IconArrowRight,
  IconBarChart,
  IconCalculator,
  IconChevronLeft,
  IconChevronRight,
  IconCoins,
  IconCreditCard,
  IconEye,
  IconEyeOff,
  IconLayoutGrid,
  IconPiggyBank,
  IconPlus,
  IconReceipt,
  IconRefresh,
  IconSettings,
  IconShoppingBag,
  IconTable,
  IconTrendingUp,
} from "../components/Icons";
import { addMonths, getCurrentMonthKey } from "../data/dates";
import { computeMonthlyClose } from "../data/monthlyClose";
import type { NormalizedImportItem } from "../data/importer";
import { fromCents } from "../data/money";
import {
  canGoBack,
  canGoForward,
  createNavStack,
  getCurrentNavEntry,
  goBack,
  goForward,
  pushNavEntry,
  replaceCurrentNavEntry,
  type NavigationStack,
} from "../data/navigation";
import type { ActiveSimulationOverlay } from "../data/simulator";
import {
  createTranslator,
  formatMonthLabel,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../i18n";
import type CoinVaultHubPlugin from "../main";
import { AnalyticsModal } from "../modals/AnalyticsModal";
import { EntryDetailModal } from "../modals/EntryDetailModal";
import { GoalActionModal, type GoalModalMode } from "../modals/GoalActionModal";
import { ImportModal } from "../modals/ImportModal";
import { QuickAddModal, type QuickAddTabId } from "../modals/QuickAddModal";
import { SimulatorModal } from "../modals/SimulatorModal";
import {
  WishDetailModal,
  type WishModalInitialMode,
} from "../modals/WishDetailModal";
import type {
  CoinVaultSettings,
  EntryNote,
  HubTab,
  MonthKey,
  ProductViewMode,
  VaultFinanceSnapshot,
  WishNote,
} from "../types";
import { getTotalSnapshotCount } from "../vault/indexer";
import type {
  CreateAccountInput,
  CreateCardInput,
  CreateEntryInput,
  CreateGoalInput,
  CreateWishInput,
  UpdateCardPatch,
  UpdateEntryPatch,
  UpdateWishPatch,
} from "../vault/writer";
import { ExpensesTab } from "./ExpensesTab";
import { GoalsTab } from "./GoalsTab";
import { LimitsTab } from "./LimitsTab";
import { OverviewTab } from "./OverviewTab";
import { ProjectionTab } from "./ProjectionTab";
import { WishTab } from "./WishTab";

export const COIN_VAULT_VIEW_TYPE = "coin-vault-hub-view";

const MONTH_SCOPED_TABS = new Set<HubTab>(["overview", "expenses", "projection"]);

interface HubAppProps {
  plugin: CoinVaultHubPlugin;
  snapshot: VaultFinanceSnapshot;
  settings: CoinVaultSettings;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  privacyMode: boolean;
  demoCount: number;
  onTogglePrivacy: () => void;
  onReindex: () => void;
  onOpenSettings: () => void;
  onCreateFolders: () => Promise<void>;
  onGenerateDemo: (month: MonthKey) => Promise<void>;
  onRemoveDemo: () => Promise<void>;
  onToggleBillPaid: (month: MonthKey, billId: string) => Promise<void>;
  onSaveInvoiceAdjustment: (
    month: MonthKey,
    cardName: string,
    reais: number
  ) => Promise<void>;
  onTogglePersonSettled: (month: MonthKey, personName: string) => Promise<void>;
  onUpdateSalary: (month: MonthKey, reais: number) => Promise<void>;
  onMarkReviewed: (month: MonthKey) => Promise<void>;
  onUpdateAccountBalance: (accountPath: string, reais: number) => Promise<void>;
  onOpenNote: (path: string) => void;
  resolveImageSrc: (rawPathOrUrl: string | null) => string | null;
  onSaveProductImage: (filename: string, data: ArrayBuffer) => Promise<string>;
  onCreateEntry: (input: CreateEntryInput) => Promise<void>;
  onCreateWish: (input: CreateWishInput) => Promise<void>;
  onCreateAccount: (input: CreateAccountInput) => Promise<void>;
  onCreateCard: (input: CreateCardInput) => Promise<void>;
  onUpdateEntry: (path: string, patch: UpdateEntryPatch) => Promise<void>;
  onPrepayEntry: (
    path: string,
    newTotalPrepaid: number,
    options?: { newPaidFront?: number; newMonthlyRatePct?: number | null }
  ) => Promise<void>;
  onToggleEntryActive: (path: string, nextActive: boolean) => Promise<void>;
  onDeleteNote: (path: string, name?: string) => Promise<void>;
  onSaveSimulationDraft: (title: string, body: string) => Promise<void>;
  onUpdateCard: (cardPath: string, patch: UpdateCardPatch) => Promise<void>;
  onCreateGoal: (input: CreateGoalInput) => Promise<void>;
  onUpdateGoal: (goalPath: string, patch: CreateGoalInput) => Promise<void>;
  onRecordGoalContribution: (
    goalPath: string,
    deltaReais: number,
    noteText: string,
    accountPath: string | null
  ) => Promise<void>;
  onUpdateWish: (path: string, patch: UpdateWishPatch) => Promise<void>;
  onMarkWishAchieved: (
    path: string,
    paidPriceReais: number,
    purchaseDateIso: string,
    optionalEntry?: CreateEntryInput
  ) => Promise<void>;
  onChangeWishViewMode: (mode: ProductViewMode) => void;
  onImportItems: (items: NormalizedImportItem[]) => Promise<void>;
  onExportAnalyticsMd: (year: number, content: string) => Promise<void>;
}

const HubApp: React.FC<HubAppProps> = ({
  snapshot,
  settings,
  resolvedLang,
  resolvedCurrency,
  privacyMode,
  demoCount,
  onTogglePrivacy,
  onReindex,
  onOpenSettings,
  onCreateFolders,
  onGenerateDemo,
  onRemoveDemo,
  onToggleBillPaid,
  onSaveInvoiceAdjustment,
  onTogglePersonSettled,
  onUpdateSalary,
  onMarkReviewed,
  onUpdateAccountBalance,
  onOpenNote,
  resolveImageSrc,
  onSaveProductImage,
  onCreateEntry,
  onCreateWish,
  onCreateAccount,
  onCreateCard,
  onUpdateEntry,
  onPrepayEntry,
  onToggleEntryActive,
  onDeleteNote,
  onSaveSimulationDraft,
  onUpdateCard,
  onCreateGoal,
  onUpdateGoal,
  onRecordGoalContribution,
  onUpdateWish,
  onMarkWishAchieved,
  onChangeWishViewMode,
  onImportItems,
  onExportAnalyticsMd,
}) => {
  const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);

  const [navStack, setNavStack] = useState<NavigationStack>(() => {
    const current = getCurrentMonthKey();
    const currentSummary = computeMonthlyClose(snapshot, current, settings);
    const initialMonth =
      currentSummary.totalBillsCount > 0 &&
      currentSummary.paidBillsCount === currentSummary.totalBillsCount
        ? addMonths(current, 1)
        : current;
    return createNavStack({
      tab: "overview",
      month: initialMonth,
      cardFilter: null,
      ownerFilter: null,
      projectFilter: null,
      search: "",
    });
  });
  const [confirmPopover, setConfirmPopover] = useState<"demo" | "remove" | null>(
    null
  );
  const [quickAddState, setQuickAddState] = useState<{
    tab: QuickAddTabId;
    project?: string;
  } | null>(null);
  const [selectedEntryPath, setSelectedEntryPath] = useState<string | null>(null);
  const [selectedWishState, setSelectedWishState] = useState<{
    path: string;
    mode: WishModalInitialMode;
  } | null>(null);
  const [goalModalMode, setGoalModalMode] = useState<GoalModalMode | null>(null);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [activeSimulation, setActiveSimulation] =
    useState<ActiveSimulationOverlay | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedEntry: EntryNote | null = useMemo(
    () =>
      selectedEntryPath
        ? snapshot.entries.find((e) => e.path === selectedEntryPath) ?? null
        : null,
    [selectedEntryPath, snapshot.entries]
  );

  const selectedWish: WishNote | null = useMemo(
    () =>
      selectedWishState
        ? snapshot.wishes.find((w) => w.path === selectedWishState.path) ?? null
        : null,
    [selectedWishState, snapshot.wishes]
  );

  const currentNav = getCurrentNavEntry(navStack);
  const backAvailable = canGoBack(navStack);
  const forwardAvailable = canGoForward(navStack);

  const navigate = useCallback((patch: Partial<typeof currentNav>) => {
    setNavStack((prev) => {
      const curr = getCurrentNavEntry(prev);
      return pushNavEntry(prev, { ...curr, ...patch });
    });
  }, []);

  const updateCurrentNav = useCallback((patch: Partial<typeof currentNav>) => {
    setNavStack((prev) => replaceCurrentNavEntry(prev, patch));
  }, []);

  const handleBack = useCallback(() => {
    setNavStack((prev) => goBack(prev));
  }, []);

  const handleForward = useCallback(() => {
    setNavStack((prev) => goForward(prev));
  }, []);

  const openQuickAdd = useCallback(
    (initial: QuickAddTabId = "installment", project?: string) => {
      setQuickAddState({ tab: initial, project });
    },
    []
  );

  // Keyboard shortcuts shared across vaults: Alt+Left/Right, P (Privacy), N (New)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (event.altKey && event.key === "ArrowLeft") {
        event.preventDefault();
        handleBack();
        return;
      }
      if (event.altKey && event.key === "ArrowRight") {
        event.preventDefault();
        handleForward();
        return;
      }
      if (isEditing || event.ctrlKey || event.metaKey || event.altKey) return;

      const anyModal = Boolean(
        quickAddState ||
          selectedEntry ||
          selectedWish ||
          simulatorOpen ||
          goalModalMode ||
          importOpen ||
          analyticsOpen
      );
      const lower = event.key.toLowerCase();
      if (lower === "p" && !anyModal) {
        event.preventDefault();
        onTogglePrivacy();
      } else if (lower === "n" && !anyModal) {
        event.preventDefault();
        if (currentNav.tab === "goals") {
          setGoalModalMode({ kind: "create" });
        } else {
          setQuickAddState({
            tab:
              currentNav.tab === "wish"
                ? "product"
                : currentNav.tab === "limits"
                  ? "accountCard"
                  : "installment",
          });
        }
      } else if (lower === "s" && !anyModal) {
        event.preventDefault();
        setSimulatorOpen(true);
      }
    };

    const onMouseUp = (event: MouseEvent) => {
      if (event.button === 3) {
        event.preventDefault();
        handleBack();
      } else if (event.button === 4) {
        event.preventDefault();
        handleForward();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [
    handleBack,
    handleForward,
    onTogglePrivacy,
    quickAddState,
    selectedEntry,
    selectedWish,
    simulatorOpen,
    goalModalMode,
    importOpen,
    analyticsOpen,
    currentNav.tab,
  ]);

  const totalRecords = useMemo(
    () => getTotalSnapshotCount(snapshot),
    [snapshot]
  );

  const tabs = useMemo(() => {
    const base: Array<{
      id: HubTab;
      label: string;
      icon: React.ReactNode;
    }> = [
      { id: "overview", label: t("nav.overview"), icon: <IconLayoutGrid size={14} /> },
      { id: "expenses", label: t("nav.expenses"), icon: <IconReceipt size={14} /> },
      { id: "projection", label: t("nav.projection"), icon: <IconTrendingUp size={14} /> },
      { id: "limits", label: t("nav.limits"), icon: <IconCreditCard size={14} /> },
      { id: "goals", label: t("nav.goals"), icon: <IconPiggyBank size={14} /> },
      { id: "wish", label: t("nav.wish"), icon: <IconShoppingBag size={14} /> },
    ];
    if (settings.enableInvestmentsModule) {
      base.push({
        id: "investments",
        label: t("nav.investments"),
        icon: <IconTrendingUp size={14} />,
      });
    }
    return base;
  }, [t, settings.enableInvestmentsModule]);

  const isCurrentMonth = currentNav.month === getCurrentMonthKey();

  const monthLabel = useMemo(
    () => formatMonthLabel(currentNav.month, resolvedLang),
    [currentNav.month, resolvedLang]
  );

  const runConfirmed = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
      setConfirmPopover(null);
    }
  };

  const handleCopyNotice = useCallback((msg: string) => {
    new Notice(msg);
  }, []);

  return (
    <div
      className={`cvh-root ${
        quickAddState ||
        selectedEntry ||
        selectedWish ||
        simulatorOpen ||
        goalModalMode ||
        importOpen ||
        analyticsOpen
          ? "has-modal-open"
          : ""
      }`}
    >
      <header className="cvh-toolbar">
        <div className="cvh-toolbar-left">
          <div className="cvh-nav-history">
            <button
              type="button"
              className="cvh-ghost-icon"
              aria-label={`${t("nav.back")} (Alt+←)`}
              disabled={!backAvailable}
              onClick={handleBack}
            >
              <IconArrowLeft size={15} />
            </button>
            <button
              type="button"
              className="cvh-ghost-icon"
              aria-label={`${t("nav.forward")} (Alt+→)`}
              disabled={!forwardAvailable}
              onClick={handleForward}
            >
              <IconArrowRight size={15} />
            </button>
          </div>

          <span className="cvh-toolbar-divider" aria-hidden="true" />

          <div className="cvh-brand">
            <span className="cvh-brand-icon">
              <IconCoins size={16} />
            </span>
            <span className="cvh-brand-name">Coin Vault</span>
          </div>

          <nav className="cvh-tabs" role="tablist">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={currentNav.tab === tab.id}
                className={`cvh-tab-btn ${currentNav.tab === tab.id ? "is-active" : ""}`}
                onClick={() => navigate({ tab: tab.id })}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="cvh-toolbar-right">
          {MONTH_SCOPED_TABS.has(currentNav.tab) && (
            <div className="cvh-month-switcher">
              <button
                type="button"
                className="cvh-month-nav-btn"
                aria-label={t("nav.prevMonth")}
                onClick={() =>
                  navigate({ month: addMonths(currentNav.month, -1) })
                }
              >
                <IconChevronLeft size={14} />
              </button>
              <button
                type="button"
                className={`cvh-month-label ${!isCurrentMonth ? "is-offset" : ""}`}
                aria-label={t("nav.today")}
                onClick={() => navigate({ month: getCurrentMonthKey() })}
              >
                {monthLabel}
              </button>
              <button
                type="button"
                className="cvh-month-nav-btn"
                aria-label={t("nav.nextMonth")}
                onClick={() =>
                  navigate({ month: addMonths(currentNav.month, 1) })
                }
              >
                <IconChevronRight size={14} />
              </button>
            </div>
          )}

          <button
            type="button"
            className="cvh-btn-toolbar-cta"
            aria-label={`${t("nav.quickAdd")} (N)`}
            onClick={() =>
              openQuickAdd(currentNav.tab === "wish" ? "product" : "installment")
            }
          >
            <IconPlus size={14} />
            <span>{t("nav.quickAdd")}</span>
          </button>

          <span className="cvh-toolbar-divider" aria-hidden="true" />

          <div className="cvh-toolbar-utils">
            <button
              type="button"
              className={`cvh-ghost-icon ${activeSimulation ? "is-toggled" : ""}`}
              aria-label={`${t("nav.simulate")} (S)`}
              onClick={() => setSimulatorOpen(true)}
            >
              <IconCalculator size={15} />
            </button>

            <button
              type="button"
              className="cvh-ghost-icon"
              aria-label={t("nav.analytics")}
              onClick={() => setAnalyticsOpen(true)}
            >
              <IconBarChart size={15} />
            </button>

            <button
              type="button"
              className="cvh-ghost-icon"
              aria-label={t("nav.import")}
              onClick={() => setImportOpen(true)}
            >
              <IconTable size={15} />
            </button>

            <button
              type="button"
              className={`cvh-ghost-icon ${privacyMode ? "is-toggled" : ""}`}
              aria-label={privacyMode ? t("nav.privacyOff") : t("nav.privacyOn")}
              onClick={onTogglePrivacy}
            >
              {privacyMode ? <IconEyeOff size={15} /> : <IconEye size={15} />}
            </button>

            <button
              type="button"
              className="cvh-ghost-icon"
              aria-label={t("nav.refresh")}
              onClick={onReindex}
            >
              <IconRefresh size={15} />
            </button>

            <button
              type="button"
              className="cvh-ghost-icon"
              aria-label={t("nav.settings")}
              onClick={onOpenSettings}
            >
              <IconSettings size={15} />
            </button>
          </div>
        </div>
      </header>

      <main className="cvh-main">
        {totalRecords === 0 ? (
          <section className="cvh-empty-state">
            <span className="cvh-pill">{t("shell.foundationBadge")}</span>
            <h1>{t("shell.emptyTitle")}</h1>
            <p>{t("shell.emptyDesc")}</p>
            <div className="cvh-btn-group">
              <button
                type="button"
                className="cvh-btn"
                disabled={busy}
                onClick={() => void runConfirmed(onCreateFolders)}
              >
                {t("shell.createFoldersBtn")}
              </button>
              <button
                type="button"
                className="cvh-btn mod-cta"
                disabled={busy}
                onClick={() => setConfirmPopover("demo")}
              >
                {t("shell.generateDemoBtn")}
              </button>
            </div>
          </section>
        ) : currentNav.tab === "overview" ? (
          <OverviewTab
            snapshot={snapshot}
            settings={settings}
            month={currentNav.month}
            resolvedLang={resolvedLang}
            resolvedCurrency={resolvedCurrency}
            privacyMode={privacyMode}
            resolveImageSrc={resolveImageSrc}
            onToggleBillPaid={(billId) =>
              onToggleBillPaid(currentNav.month, billId)
            }
            onSaveInvoiceAdjustment={(cardName, reais) =>
              onSaveInvoiceAdjustment(currentNav.month, cardName, reais)
            }
            onTogglePersonSettled={(personName) =>
              onTogglePersonSettled(currentNav.month, personName)
            }
            onUpdateSalary={(reais) => onUpdateSalary(currentNav.month, reais)}
            onMarkReviewed={() => onMarkReviewed(currentNav.month)}
            onUpdateAccountBalance={onUpdateAccountBalance}
            onOpenNote={onOpenNote}
            onSelectEntry={(entry) => setSelectedEntryPath(entry.path)}
            onCopyNotice={handleCopyNotice}
            onJumpToMonth={(m) => navigate({ month: m })}
            onNavigateTab={(tab) => navigate({ tab })}
            onOpenQuickAdd={() => openQuickAdd("installment")}
          />
        ) : currentNav.tab === "expenses" ? (
          <ExpensesTab
            snapshot={snapshot}
            settings={settings}
            month={currentNav.month}
            cardFilter={currentNav.cardFilter}
            ownerFilter={currentNav.ownerFilter}
            search={currentNav.search}
            resolvedLang={resolvedLang}
            resolvedCurrency={resolvedCurrency}
            privacyMode={privacyMode}
            resolveImageSrc={resolveImageSrc}
            onChangeCardFilter={(card) => navigate({ cardFilter: card })}
            onChangeOwnerFilter={(owner) => navigate({ ownerFilter: owner })}
            onChangeSearch={(value) => updateCurrentNav({ search: value })}
            onClearAllFilters={() =>
              navigate({ cardFilter: null, ownerFilter: null, search: "" })
            }
            onSelectEntry={(entry) => setSelectedEntryPath(entry.path)}
            onToggleEntryActive={onToggleEntryActive}
          />
        ) : currentNav.tab === "projection" ? (
          <ProjectionTab
            snapshot={snapshot}
            settings={settings}
            anchorMonth={currentNav.month}
            resolvedLang={resolvedLang}
            resolvedCurrency={resolvedCurrency}
            privacyMode={privacyMode}
            activeSimulation={activeSimulation}
            onSelectEntry={(entry) => setSelectedEntryPath(entry.path)}
            onJumpToMonthOverview={(m) => navigate({ tab: "overview", month: m })}
            onOpenSimulator={() => setSimulatorOpen(true)}
            onCommitSimulation={async () => {
              if (!activeSimulation) return;
              const r = activeSimulation.result;
              await onCreateEntry({
                nome: r.nome,
                subtipo: "parcelado",
                valorParcelaReais: fromCents(r.installmentCents),
                totalParcelas: r.installments,
                inicioCobranca: r.startMonth,
                periodicidade: "mensal",
                meioPagamento: r.cardName,
                diaVencimento: null,
                categoria: "Geral",
                responsavel: r.owner || settings.primaryOwner,
              });
              setActiveSimulation(null);
            }}
            onClearSimulation={() => setActiveSimulation(null)}
          />
        ) : currentNav.tab === "limits" ? (
          <LimitsTab
            snapshot={snapshot}
            settings={settings}
            month={currentNav.month}
            resolvedLang={resolvedLang}
            resolvedCurrency={resolvedCurrency}
            privacyMode={privacyMode}
            onUpdateCard={onUpdateCard}
            onOpenNote={onOpenNote}
            onFilterExpensesByCard={(cardName) =>
              navigate({ tab: "expenses", cardFilter: cardName })
            }
            onOpenAddCard={() => openQuickAdd("accountCard")}
          />
        ) : currentNav.tab === "goals" ? (
          <GoalsTab
            snapshot={snapshot}
            month={currentNav.month}
            resolvedLang={resolvedLang}
            resolvedCurrency={resolvedCurrency}
            privacyMode={privacyMode}
            onOpenGoalModal={setGoalModalMode}
            onOpenNote={onOpenNote}
            onJumpToWishProject={(projectName) =>
              navigate({ tab: "wish", projectFilter: projectName })
            }
          />
        ) : currentNav.tab === "wish" ? (
          <WishTab
            snapshot={snapshot}
            settings={settings}
            month={currentNav.month}
            projectFilter={currentNav.projectFilter}
            search={currentNav.search}
            resolvedLang={resolvedLang}
            resolvedCurrency={resolvedCurrency}
            privacyMode={privacyMode}
            resolveImageSrc={resolveImageSrc}
            onChangeViewMode={onChangeWishViewMode}
            onChangeProjectFilter={(proj) => navigate({ projectFilter: proj })}
            onChangeSearch={(value) => updateCurrentNav({ search: value })}
            onSelectWish={(wish, mode = "view") =>
              setSelectedWishState({ path: wish.path, mode })
            }
            onOpenAddProduct={(presetProject) =>
              openQuickAdd("product", presetProject)
            }
            onJumpToGoals={() => navigate({ tab: "goals" })}
          />
        ) : (
          <section className="cvh-panel">
            <div className="cvh-panel-head">
              <h2>{tabs.find((tb) => tb.id === currentNav.tab)?.label}</h2>
              {demoCount > 0 && (
                <button
                  type="button"
                  className="cvh-btn cvh-btn-danger"
                  disabled={busy}
                  onClick={() => setConfirmPopover("remove")}
                >
                  {t("shell.removeDemoBtn")} ({demoCount})
                </button>
              )}
            </div>
            <p className="cvh-muted">{t("shell.phaseComingSoonDesc")}</p>
          </section>
        )}

        {confirmPopover && (
          <div className="cvh-confirm-card">
            <strong>
              {confirmPopover === "demo"
                ? t("shell.confirmDemoTitle")
                : t("shell.confirmRemoveDemoTitle")}
            </strong>
            <p>
              {confirmPopover === "demo"
                ? t("shell.confirmDemoDesc")
                : t("shell.confirmRemoveDemoDesc")}
            </p>
            <div className="cvh-btn-group">
              <button
                type="button"
                className={
                  confirmPopover === "remove"
                    ? "cvh-btn cvh-btn-danger"
                    : "cvh-btn mod-cta"
                }
                disabled={busy}
                onClick={() =>
                  void runConfirmed(
                    confirmPopover === "demo"
                      ? () => onGenerateDemo(currentNav.month)
                      : onRemoveDemo
                  )
                }
              >
                {t("common.confirm")}
              </button>
              <button
                type="button"
                className="cvh-btn-ghost"
                disabled={busy}
                onClick={() => setConfirmPopover(null)}
              >
                {t("common.cancel")}
              </button>
            </div>
          </div>
        )}
      </main>

      {quickAddState && (
        <QuickAddModal
          initialTab={quickAddState.tab}
          initialProject={quickAddState.project}
          activeMonth={currentNav.month}
          snapshot={snapshot}
          settings={settings}
          resolvedLang={resolvedLang}
          resolvedCurrency={resolvedCurrency}
          resolveImageSrc={resolveImageSrc}
          onSaveProductImage={onSaveProductImage}
          onCreateEntry={onCreateEntry}
          onCreateWish={onCreateWish}
          onCreateAccount={onCreateAccount}
          onCreateCard={onCreateCard}
          onClose={() => setQuickAddState(null)}
        />
      )}
      {selectedEntry && (
        <EntryDetailModal
          entry={selectedEntry}
          activeMonth={currentNav.month}
          snapshot={snapshot}
          settings={settings}
          resolvedLang={resolvedLang}
          resolvedCurrency={resolvedCurrency}
          privacyMode={privacyMode}
          resolveImageSrc={resolveImageSrc}
          onSaveProductImage={onSaveProductImage}
          onUpdateEntry={onUpdateEntry}
          onPrepayEntry={onPrepayEntry}
          onToggleActive={onToggleEntryActive}
          onDeleteEntry={(path) => onDeleteNote(path, selectedEntry.nome)}
          onOpenNote={onOpenNote}
          onClose={() => setSelectedEntryPath(null)}
        />
      )}
      {simulatorOpen && (
        <SimulatorModal
          activeMonth={currentNav.month}
          snapshot={snapshot}
          settings={settings}
          resolvedLang={resolvedLang}
          resolvedCurrency={resolvedCurrency}
          privacyMode={privacyMode}
          existingOverlay={activeSimulation}
          onApplyOverlay={(overlay) => {
            setActiveSimulation(overlay);
            navigate({ tab: "projection" });
          }}
          onCommitEntry={onCreateEntry}
          onSaveDraft={onSaveSimulationDraft}
          onCopyNotice={handleCopyNotice}
          onClose={() => setSimulatorOpen(false)}
        />
      )}
      {goalModalMode && (
        <GoalActionModal
          mode={goalModalMode}
          snapshot={snapshot}
          resolvedLang={resolvedLang}
          resolvedCurrency={resolvedCurrency}
          onRecordContribution={onRecordGoalContribution}
          onCreateGoal={onCreateGoal}
          onUpdateGoal={onUpdateGoal}
          onDeleteGoal={(path, name) => onDeleteNote(path, name)}
          onClose={() => setGoalModalMode(null)}
        />
      )}

      {selectedWish && selectedWishState && (
        <WishDetailModal
          wish={selectedWish}
          initialMode={selectedWishState.mode}
          activeMonth={currentNav.month}
          snapshot={snapshot}
          settings={settings}
          resolvedLang={resolvedLang}
          resolvedCurrency={resolvedCurrency}
          privacyMode={privacyMode}
          resolveImageSrc={resolveImageSrc}
          onSaveProductImage={onSaveProductImage}
          onUpdateWish={onUpdateWish}
          onMarkAchieved={onMarkWishAchieved}
          onDeleteWish={(path, name) => onDeleteNote(path, name)}
          onOpenNote={onOpenNote}
          onClose={() => setSelectedWishState(null)}
        />
      )}

      {importOpen && (
        <ImportModal
          activeMonth={currentNav.month}
          snapshot={snapshot}
          settings={settings}
          resolvedLang={resolvedLang}
          resolvedCurrency={resolvedCurrency}
          onImportItems={onImportItems}
          onClose={() => setImportOpen(false)}
        />
      )}

      {analyticsOpen && (
        <AnalyticsModal
          activeMonth={currentNav.month}
          snapshot={snapshot}
          settings={settings}
          resolvedLang={resolvedLang}
          resolvedCurrency={resolvedCurrency}
          privacyMode={privacyMode}
          onExportMarkdown={onExportAnalyticsMd}
          onClose={() => setAnalyticsOpen(false)}
        />
      )}
    </div>
  );
};

export class CoinVaultHubView extends ItemView {
  private readonly plugin: CoinVaultHubPlugin;
  private root: Root | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: CoinVaultHubPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return COIN_VAULT_VIEW_TYPE;
  }

  getDisplayText(): string {
    return "Coin Vault Hub";
  }

  getIcon(): string {
    return "coins";
  }

  async onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass("cvh-view-container");
    this.root = createRoot(this.contentEl);
    this.render();
  }

  render(): void {
    if (!this.root) return;
    this.root.render(
      <HubApp
        plugin={this.plugin}
        snapshot={this.plugin.snapshot}
        settings={this.plugin.settings}
        resolvedLang={this.plugin.getResolvedLanguage()}
        resolvedCurrency={this.plugin.getResolvedCurrency()}
        privacyMode={this.plugin.privacyMode}
        demoCount={this.plugin.getDemoFilesCount()}
        onTogglePrivacy={() => this.plugin.togglePrivacyMode()}
        onReindex={() => this.plugin.reindexVault(true)}
        onOpenSettings={() => this.plugin.openPluginSettings()}
        onCreateFolders={() => this.plugin.runCreateDefaultFolders()}
        onGenerateDemo={(month) => this.plugin.runGenerateDemoData(month)}
        onRemoveDemo={() => this.plugin.runRemoveDemoData()}
        onToggleBillPaid={(month, id) => this.plugin.runToggleBillPaid(month, id)}
        onSaveInvoiceAdjustment={(month, card, reais) =>
          this.plugin.runSaveInvoiceAdjustment(month, card, reais)
        }
        onTogglePersonSettled={(month, person) =>
          this.plugin.runTogglePersonSettled(month, person)
        }
        onUpdateSalary={(month, reais) =>
          this.plugin.runUpdateSalary(month, reais)
        }
        onMarkReviewed={(month) => this.plugin.runMarkReviewed(month)}
        onUpdateAccountBalance={(path, reais) =>
          this.plugin.runUpdateAccountBalance(path, reais)
        }
        onOpenNote={(path) => this.plugin.openVaultNote(path)}
        resolveImageSrc={(raw) => this.plugin.resolveImageSrc(raw)}
        onSaveProductImage={(name, data) =>
          this.plugin.runSaveProductImage(name, data)
        }
        onCreateEntry={(input) => this.plugin.runCreateEntry(input)}
        onCreateWish={(input) => this.plugin.runCreateWish(input)}
        onCreateAccount={(input) => this.plugin.runCreateAccount(input)}
        onCreateCard={(input) => this.plugin.runCreateCard(input)}
        onUpdateEntry={(path, patch) => this.plugin.runUpdateEntry(path, patch)}
        onPrepayEntry={(path, next, options) =>
          this.plugin.runPrepayEntry(path, next, options)
        }
        onToggleEntryActive={(path, active) =>
          this.plugin.runToggleEntryActive(path, active)
        }
        onDeleteNote={(path, name) => this.plugin.runDeleteNote(path, name)}
        onSaveSimulationDraft={(title, body) =>
          this.plugin.runSaveSimulationDraft(title, body)
        }
        onUpdateCard={(path, patch) => this.plugin.runUpdateCard(path, patch)}
        onCreateGoal={(input) => this.plugin.runCreateGoal(input)}
        onUpdateGoal={(path, patch) => this.plugin.runUpdateGoal(path, patch)}
        onRecordGoalContribution={(path, delta, note, acc) =>
          this.plugin.runRecordGoalContribution(path, delta, note, acc)
        }
        onUpdateWish={(path, patch) => this.plugin.runUpdateWish(path, patch)}
        onMarkWishAchieved={(path, paid, date, entry) =>
          this.plugin.runMarkWishAchieved(path, paid, date, entry)
        }
        onChangeWishViewMode={(mode) => {
          void this.plugin.updateSettings({ wishViewMode: mode });
        }}
        onImportItems={(items) => this.plugin.runImportItems(items)}
        onExportAnalyticsMd={(year, md) =>
          this.plugin.runSaveAnalyticsReport(year, md)
        }
      />
    );
  }

  async onClose(): Promise<void> {
    this.root?.unmount();
    this.root = null;
  }
}

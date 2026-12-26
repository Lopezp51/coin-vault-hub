import { Notice, Plugin, TFile, getLanguage } from "obsidian";
import {
  exportEntriesToCsv,
  exportWishesToCsv,
  parseSettingsBackup,
  serializeSettingsBackup,
} from "./data/backup";
import { getCurrentMonthKey, getTodayIsoDate } from "./data/dates";
import type { NormalizedImportItem } from "./data/importer";
import {
  createTranslator,
  resolveCurrency,
  resolveLanguage,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "./i18n";
import { CoinVaultSettingTab } from "./settings";
import {
  DEFAULT_FOLDERS,
  DEFAULT_SETTINGS,
  type CoinVaultSettings,
  type MonthKey,
  type VaultFinanceSnapshot,
} from "./types";
import {
  getDemoFiles,
  getTotalSnapshotCount,
  indexVaultFinance,
} from "./vault/indexer";
import {
  createAccountNote,
  createCardNote,
  createEntryNote,
  createGenericDemoData,
  createGoalNote,
  createWishNote,
  ensureDefaultFolders,
  generateObsidianBaseViews,
  importNormalizedItemsToVault,
  markMonthReviewedToday,
  markWishAsAchieved,
  prepayEntryInstallments,
  recordGoalContribution,
  removeGenericDemoData,
  saveAnalyticsReportNote,
  saveProductImage,
  saveSimulationNote,
  setInvoiceAdjustmentInClose,
  toggleBillPaidInClose,
  toggleEntryActive,
  togglePersonSettledInClose,
  trashVaultNote,
  updateAccountBalance,
  updateCardNote,
  updateEntryNote,
  updateGoalNote,
  updateMonthlySalaryInClose,
  updateWishNote,
  type CreateAccountInput,
  type CreateCardInput,
  type CreateEntryInput,
  type CreateGoalInput,
  type CreateWishInput,
  type UpdateCardPatch,
  type UpdateEntryPatch,
  type UpdateWishPatch,
} from "./vault/writer";
import { COIN_VAULT_VIEW_TYPE, CoinVaultHubView } from "./views/HubView";

interface ObsidianAppWithSetting {
  setting?: {
    open?: () => void;
    openTabById?: (id: string) => void;
  };
}

export default class CoinVaultHubPlugin extends Plugin {
  settings: CoinVaultSettings = {
    ...DEFAULT_SETTINGS,
    folders: { ...DEFAULT_FOLDERS },
  };
  snapshot: VaultFinanceSnapshot = {
    accounts: [],
    cards: [],
    entries: [],
    closes: [],
    goals: [],
    wishes: [],
    indexedAt: 0,
  };
  privacyMode = false;

  private reindexTimer: number | null = null;
  private settingTab: CoinVaultSettingTab | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.privacyMode = this.settings.privacyModeDefault;

    this.registerView(
      COIN_VAULT_VIEW_TYPE,
      (leaf) => new CoinVaultHubView(leaf, this)
    );

    const t = createTranslator(this.getResolvedLanguage());

    this.addRibbonIcon("coins", t("app.ribbonTitle"), () => {
      void this.activateHubView();
    });

    this.addCommand({
      id: "open-hub",
      name: t("app.commandOpen"),
      callback: () => {
        void this.activateHubView();
      },
    });

    this.addCommand({
      id: "toggle-privacy",
      name: t("app.commandTogglePrivacy"),
      callback: () => {
        this.togglePrivacyMode();
      },
    });

    this.settingTab = new CoinVaultSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);

    this.app.workspace.onLayoutReady(() => {
      this.reindexVault(false);
      // Re-mount any stale hub leaf after hot-reload without detaching it
      for (const leaf of this.app.workspace.getLeavesOfType(COIN_VAULT_VIEW_TYPE)) {
        if (!(leaf.view instanceof CoinVaultHubView)) {
          const isActive = this.app.workspace.activeLeaf === leaf;
          void leaf
            .setViewState({ type: "empty" })
            .then(() =>
              leaf.setViewState({
                type: COIN_VAULT_VIEW_TYPE,
                active: isActive,
              })
            );
        }
      }
    });

    this.registerEvent(
      this.app.metadataCache.on("resolved", () => {
        this.scheduleReindex();
      })
    );
    this.registerEvent(
      this.app.metadataCache.on("changed", () => {
        this.scheduleReindex();
      })
    );
    this.registerEvent(
      this.app.vault.on("create", () => {
        this.scheduleReindex();
      })
    );
    this.registerEvent(
      this.app.vault.on("delete", () => {
        this.scheduleReindex();
      })
    );
    this.registerEvent(
      this.app.vault.on("rename", () => {
        this.scheduleReindex();
      })
    );
  }

  onunload(): void {
    if (this.reindexTimer !== null) {
      window.clearTimeout(this.reindexTimer);
      this.reindexTimer = null;
    }
  }

  getResolvedLanguage(): ResolvedLanguage {
    return resolveLanguage(this.settings.language, getLanguage());
  }

  getResolvedCurrency(): ResolvedCurrency {
    return resolveCurrency(this.settings.currency, this.getResolvedLanguage());
  }

  getDemoFilesCount(): number {
    return getDemoFiles(this.app).length;
  }

  async loadSettings(): Promise<void> {
    const raw = (await this.loadData()) as Partial<CoinVaultSettings> | null;
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...(raw ?? {}),
      folders: {
        ...DEFAULT_FOLDERS,
        ...(raw?.folders ?? {}),
      },
    };
  }

  async updateSettings(patch: Partial<CoinVaultSettings>): Promise<void> {
    this.settings = {
      ...this.settings,
      ...patch,
      folders: {
        ...this.settings.folders,
        ...(patch.folders ?? {}),
      },
    };
    await this.saveData(this.settings);
    this.reindexVault(false);
  }

  togglePrivacyMode(): void {
    this.privacyMode = !this.privacyMode;
    this.refreshOpenViews();
  }

  openPluginSettings(): void {
    const settingApi = (this.app as unknown as ObsidianAppWithSetting).setting;
    settingApi?.open?.();
    settingApi?.openTabById?.(this.manifest.id);
  }

  openVaultNote(path: string): void {
    void this.app.workspace.openLinkText(path, "", true);
  }

  resolveImageSrc(rawPathOrUrl: string | null): string | null {
    if (!rawPathOrUrl) return null;
    const trimmed = rawPathOrUrl.trim();
    if (!trimmed) return null;
    if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:")) {
      return trimmed;
    }
    const clean = trimmed.replace(/^\[\[|\]\]$/g, "");
    const file = this.app.vault.getAbstractFileByPath(clean);
    if (file instanceof TFile) {
      return this.app.vault.getResourcePath(file);
    }
    return this.app.vault.adapter.getResourcePath(clean);
  }

  async activateHubView(): Promise<void> {
    const { workspace } = this.app;
    const existing = workspace.getLeavesOfType(COIN_VAULT_VIEW_TYPE);
    const leaf = existing[0] ?? workspace.getLeaf("tab");

    await leaf.setViewState({
      type: COIN_VAULT_VIEW_TYPE,
      active: true,
    });
    await workspace.revealLeaf(leaf);
  }

  scheduleReindex(): void {
    if (this.reindexTimer !== null) {
      window.clearTimeout(this.reindexTimer);
    }
    this.reindexTimer = window.setTimeout(() => {
      this.reindexTimer = null;
      this.reindexVault(false);
    }, 150);
  }

  reindexVault(showNotice = false): void {
    this.snapshot = indexVaultFinance(this.app, this.settings);
    this.refreshOpenViews();
    this.settingTab?.render();

    if (showNotice) {
      const t = createTranslator(this.getResolvedLanguage());
      new Notice(
        t("common.reindexed", { count: getTotalSnapshotCount(this.snapshot) })
      );
    }
  }

  refreshOpenViews(): void {
    const leaves = this.app.workspace.getLeavesOfType(COIN_VAULT_VIEW_TYPE);
    for (const leaf of leaves) {
      if (leaf.view instanceof CoinVaultHubView) {
        leaf.view.render();
      }
    }
  }

  async runCreateDefaultFolders(): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    await ensureDefaultFolders(this.app, this.settings.folders);
    new Notice(t("common.foldersCreated"));
  }

  async runGenerateDemoData(
    month: MonthKey = getCurrentMonthKey()
  ): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    const created = await createGenericDemoData(this.app, this.settings, month);
    new Notice(t("common.demoCreated", { count: created }));
    this.scheduleReindex();
  }

  async runRemoveDemoData(): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    const removed = await removeGenericDemoData(this.app);
    new Notice(t("common.demoRemoved", { count: removed }));
    this.scheduleReindex();
  }

  async runToggleBillPaid(month: MonthKey, billId: string): Promise<void> {
    await toggleBillPaidInClose(this.app, this.settings, month, billId);
    this.scheduleReindex();
  }

  async runSaveInvoiceAdjustment(
    month: MonthKey,
    cardName: string,
    reais: number
  ): Promise<void> {
    await setInvoiceAdjustmentInClose(
      this.app,
      this.settings,
      month,
      cardName,
      reais
    );
    this.scheduleReindex();
  }

  async runTogglePersonSettled(
    month: MonthKey,
    personName: string
  ): Promise<void> {
    await togglePersonSettledInClose(this.app, this.settings, month, personName);
    this.scheduleReindex();
  }

  async runUpdateSalary(month: MonthKey, reais: number): Promise<void> {
    await updateMonthlySalaryInClose(this.app, this.settings, month, reais);
    this.scheduleReindex();
  }

  async runMarkReviewed(month: MonthKey): Promise<void> {
    await markMonthReviewedToday(this.app, this.settings, month);
    this.scheduleReindex();
  }

  async runUpdateAccountBalance(
    accountPath: string,
    reais: number
  ): Promise<void> {
    await updateAccountBalance(this.app, accountPath, reais);
    this.scheduleReindex();
  }

  async runSaveProductImage(
    filename: string,
    data: ArrayBuffer
  ): Promise<string> {
    const t = createTranslator(this.getResolvedLanguage());
    const path = await saveProductImage(
      this.app,
      this.settings.folders,
      filename,
      data
    );
    new Notice(t("quickAdd.imageSaved", { path }));
    return path;
  }

  async runCreateEntry(input: CreateEntryInput): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    await createEntryNote(this.app, this.settings.folders, input);
    new Notice(t("quickAdd.createdNotice", { name: input.nome }));
    this.scheduleReindex();
  }

  async runCreateWish(input: CreateWishInput): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    await createWishNote(this.app, this.settings.folders, input);
    new Notice(t("quickAdd.createdNotice", { name: input.nome }));
    this.scheduleReindex();
  }

  async runCreateAccount(input: CreateAccountInput): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    await createAccountNote(this.app, this.settings.folders, input);
    new Notice(t("quickAdd.createdNotice", { name: input.nome }));
    this.scheduleReindex();
  }

  async runCreateCard(input: CreateCardInput): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    await createCardNote(this.app, this.settings.folders, input);
    new Notice(t("quickAdd.createdNotice", { name: input.nome }));
    this.scheduleReindex();
  }

  async runUpdateEntry(path: string, patch: UpdateEntryPatch): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    await updateEntryNote(this.app, path, patch);
    new Notice(t("detail.savedNotice", { name: patch.nome }));
    this.scheduleReindex();
  }

  async runPrepayEntry(
    path: string,
    newTotalPrepaid: number,
    options?: { newPaidFront?: number; newMonthlyRatePct?: number | null }
  ): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    const found = this.snapshot.entries.find((e) => e.path === path);
    await prepayEntryInstallments(this.app, path, newTotalPrepaid, options);
    new Notice(t("detail.prepayNotice", { name: found?.nome ?? path }));
    this.scheduleReindex();
  }

  async runToggleEntryActive(path: string, nextActive: boolean): Promise<void> {
    await toggleEntryActive(this.app, path, nextActive);
    this.scheduleReindex();
  }

  async runDeleteNote(path: string, name?: string): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    await trashVaultNote(this.app, path);
    new Notice(t("detail.deletedNotice", { name: name ?? path }));
    this.scheduleReindex();
  }

  async runSaveSimulationDraft(
    title: string,
    markdownBody: string
  ): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    await saveSimulationNote(this.app, this.settings.folders, title, markdownBody);
    new Notice(t("sim.savedDraftNotice", { name: title }));
  }

  async runUpdateCard(cardPath: string, patch: UpdateCardPatch): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    const found = this.snapshot.cards.find((c) => c.path === cardPath);
    await updateCardNote(this.app, cardPath, patch);
    new Notice(t("limits.cardUpdated", { name: found?.nome ?? cardPath }));
    this.scheduleReindex();
  }

  async runCreateGoal(input: CreateGoalInput): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    await createGoalNote(this.app, this.settings.folders, input);
    new Notice(t("goals.savedNotice", { name: input.nome }));
    this.scheduleReindex();
  }

  async runUpdateGoal(goalPath: string, patch: CreateGoalInput): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    await updateGoalNote(this.app, goalPath, patch);
    new Notice(t("goals.savedNotice", { name: patch.nome }));
    this.scheduleReindex();
  }

  async runRecordGoalContribution(
    goalPath: string,
    deltaReais: number,
    noteText: string,
    accountPath: string | null
  ): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    const found = this.snapshot.goals.find((g) => g.path === goalPath);
    await recordGoalContribution(
      this.app,
      goalPath,
      deltaReais,
      noteText,
      accountPath
    );
    new Notice(t("goals.contribNotice", { name: found?.nome ?? goalPath }));
    this.scheduleReindex();
  }

  async runUpdateWish(path: string, patch: UpdateWishPatch): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    await updateWishNote(this.app, path, patch);
    new Notice(t("wish.updatedNotice", { name: patch.nome }));
    this.scheduleReindex();
  }

  async runMarkWishAchieved(
    path: string,
    paidPriceReais: number,
    purchaseDateIso: string,
    optionalEntry?: CreateEntryInput
  ): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    const found = this.snapshot.wishes.find((w) => w.path === path);
    await markWishAsAchieved(this.app, path, paidPriceReais, purchaseDateIso);
    if (optionalEntry) {
      await createEntryNote(this.app, this.settings.folders, optionalEntry);
    }
    new Notice(t("wish.achievedNotice", { name: found?.nome ?? path }));
    this.scheduleReindex();
  }

  async runGenerateObsidianBases(): Promise<void> {
    const lang = this.getResolvedLanguage();
    const t = createTranslator(lang);
    const count = await generateObsidianBaseViews(this.app, this.settings, lang);
    new Notice(
      t("settings.basesGeneratedNotice", {
        count,
        folder: this.settings.folders.bases,
      })
    );
  }

  async runImportItems(items: NormalizedImportItem[]): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    const count = await importNormalizedItemsToVault(
      this.app,
      this.settings.folders,
      items
    );
    new Notice(t("import.importedNotice", { count }));
    this.scheduleReindex();
  }

  async runSaveAnalyticsReport(
    year: number,
    markdownContent: string
  ): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    const file = await saveAnalyticsReportNote(
      this.app,
      this.settings.folders,
      year,
      markdownContent
    );
    new Notice(t("analytics.exportedMdNotice", { path: file.path }));
    this.openVaultNote(file.path);
  }

  private triggerFileDownload(
    filename: string,
    content: string,
    mimeType: string
  ): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  runExportSettingsJson(): void {
    const t = createTranslator(this.getResolvedLanguage());
    const name = `coin-vault-settings-${getTodayIsoDate()}.json`;
    this.triggerFileDownload(
      name,
      serializeSettingsBackup(this.settings),
      "application/json;charset=utf-8"
    );
    new Notice(t("settings.exportedNotice", { name }));
  }

  async runRestoreSettingsJson(rawJson: string): Promise<void> {
    const t = createTranslator(this.getResolvedLanguage());
    const restored = parseSettingsBackup(rawJson);
    if (!restored) {
      new Notice(t("settings.settingsRestoreError"));
      return;
    }
    this.settings = restored;
    await this.saveData(this.settings);
    this.reindexVault(false);
    new Notice(t("settings.settingsRestoredNotice"));
  }

  runExportEntriesCsv(): void {
    const t = createTranslator(this.getResolvedLanguage());
    const name = `coin-vault-lancamentos-${getTodayIsoDate()}.csv`;
    this.triggerFileDownload(
      name,
      exportEntriesToCsv(this.snapshot),
      "text/csv;charset=utf-8"
    );
    new Notice(t("settings.exportedNotice", { name }));
  }

  runExportWishesCsv(): void {
    const t = createTranslator(this.getResolvedLanguage());
    const name = `coin-vault-wishlist-${getTodayIsoDate()}.csv`;
    this.triggerFileDownload(
      name,
      exportWishesToCsv(this.snapshot),
      "text/csv;charset=utf-8"
    );
    new Notice(t("settings.exportedNotice", { name }));
  }
}

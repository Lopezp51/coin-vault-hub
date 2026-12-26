import React, { useRef, useState } from "react";
import type { CoinVaultSettings, ProductViewMode, SettingsLayoutMode } from "../types";
import { DEFAULT_FOLDERS } from "../types";
import { createTranslator, type ResolvedLanguage } from "../i18n";

export interface SettingsViewProps {
  settings: CoinVaultSettings;
  resolvedLang: ResolvedLanguage;
  version: string;
  demoCount: number;
  onUpdateSettings: (patch: Partial<CoinVaultSettings>) => void;
  onCreateFolders: () => Promise<void>;
  onGenerateDemo: () => Promise<void>;
  onRemoveDemo: () => Promise<void>;
  onGenerateBases: () => Promise<void>;
  onExportSettingsJson: () => void;
  onRestoreSettingsJson: (rawJson: string) => Promise<void>;
  onExportEntriesCsv: () => void;
  onExportWishesCsv: () => void;
}

type SettingsTabId = "general" | "folders" | "appearance" | "data" | "about";

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  resolvedLang,
  version,
  demoCount,
  onUpdateSettings,
  onCreateFolders,
  onGenerateDemo,
  onRemoveDemo,
  onGenerateBases,
  onExportSettingsJson,
  onRestoreSettingsJson,
  onExportEntriesCsv,
  onExportWishesCsv,
}) => {
  const t = createTranslator(resolvedLang);
  const [activeTab, setActiveTab] = useState<SettingsTabId>("general");
  const [confirmAction, setConfirmAction] = useState<"demo" | "remove" | null>(null);
  const [busy, setBusy] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const layout: SettingsLayoutMode = settings.settingsLayout;
  const showSection = (id: SettingsTabId) => layout === "list" || activeTab === id;

  const updateFolder = (key: keyof CoinVaultSettings["folders"], value: string) => {
    onUpdateSettings({
      folders: {
        ...settings.folders,
        [key]: value,
      },
    });
  };

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  };

  const tabs: Array<{ id: SettingsTabId; label: string }> = [
    { id: "general", label: t("settings.tabGeneral") },
    { id: "folders", label: t("settings.tabFolders") },
    { id: "appearance", label: t("settings.tabAppearance") },
    { id: "data", label: t("settings.tabData") },
    { id: "about", label: t("settings.tabAbout") },
  ];

  return (
    <div className="cvh-settings">
      <div className="cvh-settings-header">
        <div className="cvh-settings-title-wrap">
          <h2 className="cvh-settings-title">🪙 {t("settings.title")}</h2>
        </div>
        <div className="cvh-segmented" role="tablist">
          <button
            type="button"
            className={`cvh-seg-btn ${layout === "tabs" ? "is-active" : ""}`}
            onClick={() => onUpdateSettings({ settingsLayout: "tabs" })}
          >
            {t("settings.layoutTabs")}
          </button>
          <button
            type="button"
            className={`cvh-seg-btn ${layout === "list" ? "is-active" : ""}`}
            onClick={() => onUpdateSettings({ settingsLayout: "list" })}
          >
            {t("settings.layoutList")}
          </button>
        </div>
      </div>

      {layout === "tabs" && (
        <div className="cvh-settings-tabs" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`cvh-settings-tab ${activeTab === tab.id ? "is-active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {showSection("general") && (
        <section className="cvh-settings-section">
          <h3>{t("settings.tabGeneral")}</h3>

          <div className="cvh-setting-row">
            <div>
              <div className="cvh-setting-name">{t("settings.language")}</div>
              <div className="cvh-setting-desc">{t("settings.languageDesc")}</div>
            </div>
            <select
              className="dropdown"
              value={settings.language}
              onChange={(e) =>
                onUpdateSettings({
                  language: e.target.value as CoinVaultSettings["language"],
                })
              }
            >
              <option value="auto">{t("settings.languageAuto")}</option>
              <option value="pt-BR">Português (BR)</option>
              <option value="en">English</option>
            </select>
          </div>

          <div className="cvh-setting-row">
            <div>
              <div className="cvh-setting-name">{t("settings.currency")}</div>
              <div className="cvh-setting-desc">{t("settings.currencyDesc")}</div>
            </div>
            <select
              className="dropdown"
              value={settings.currency}
              onChange={(e) =>
                onUpdateSettings({
                  currency: e.target.value as CoinVaultSettings["currency"],
                })
              }
            >
              <option value="auto">{t("settings.currencyAuto")}</option>
              <option value="BRL">BRL (R$)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
            </select>
          </div>

          <div className="cvh-setting-row">
            <div>
              <div className="cvh-setting-name">{t("settings.primaryOwner")}</div>
              <div className="cvh-setting-desc">{t("settings.primaryOwnerDesc")}</div>
            </div>
            <input
              type="text"
              className="cvh-input"
              value={settings.primaryOwner}
              onChange={(e) =>
                onUpdateSettings({ primaryOwner: e.target.value })
              }
            />
          </div>

          <div className="cvh-setting-row">
            <div>
              <div className="cvh-setting-name">{t("settings.knownPeople")}</div>
              <div className="cvh-setting-desc">{t("settings.knownPeopleDesc")}</div>
            </div>
            <input
              type="text"
              className="cvh-input"
              value={settings.knownPeople.join(", ")}
              onChange={(e) => {
                const list = e.target.value
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean);
                onUpdateSettings({ knownPeople: list });
              }}
            />
          </div>

          <div className="cvh-setting-row">
            <div>
              <div className="cvh-setting-name">{t("settings.defaultSalary")}</div>
              <div className="cvh-setting-desc">{t("settings.defaultSalaryDesc")}</div>
            </div>
            <input
              type="number"
              min={0}
              step={50}
              className="cvh-input cvh-input-num"
              value={settings.defaultMonthlySalary}
              onChange={(e) =>
                onUpdateSettings({
                  defaultMonthlySalary: Math.max(0, Number(e.target.value) || 0),
                })
              }
            />
          </div>
        </section>
      )}

      {showSection("folders") && (
        <section className="cvh-settings-section">
          <div className="cvh-settings-section-head">
            <h3>{t("settings.tabFolders")}</h3>
            <button
              type="button"
              className="cvh-btn-ghost"
              onClick={() => onUpdateSettings({ folders: { ...DEFAULT_FOLDERS } })}
            >
              {t("settings.resetFolders")}
            </button>
          </div>

          {(
            [
              ["accounts", "settings.folderAccounts"],
              ["cards", "settings.folderCards"],
              ["entries", "settings.folderEntries"],
              ["closes", "settings.folderCloses"],
              ["goals", "settings.folderGoals"],
              ["wish", "settings.folderWish"],
              ["simulations", "settings.folderSimulations"],
              ["bases", "settings.folderBases"],
              ["assets", "settings.folderAssets"],
            ] as const
          ).map(([key, labelKey]) => (
            <div className="cvh-setting-row" key={key}>
              <div className="cvh-setting-name">{t(labelKey)}</div>
              <input
                type="text"
                className="cvh-input"
                value={settings.folders[key]}
                onChange={(e) => updateFolder(key, e.target.value)}
              />
            </div>
          ))}
        </section>
      )}

      {showSection("appearance") && (
        <section className="cvh-settings-section">
          <h3>{t("settings.tabAppearance")}</h3>

          <div className="cvh-setting-row">
            <div>
              <div className="cvh-setting-name">{t("settings.dynamicTheme")}</div>
              <div className="cvh-setting-desc">{t("settings.dynamicThemeDesc")}</div>
            </div>
            <input
              type="checkbox"
              checked={settings.enableDynamicBankTheme}
              onChange={(e) =>
                onUpdateSettings({ enableDynamicBankTheme: e.target.checked })
              }
            />
          </div>

          <div className="cvh-setting-row">
            <div>
              <div className="cvh-setting-name">{t("settings.privacyDefault")}</div>
              <div className="cvh-setting-desc">{t("settings.privacyDefaultDesc")}</div>
            </div>
            <input
              type="checkbox"
              checked={settings.privacyModeDefault}
              onChange={(e) =>
                onUpdateSettings({ privacyModeDefault: e.target.checked })
              }
            />
          </div>

          <div className="cvh-setting-row">
            <div>
              <div className="cvh-setting-name">{t("settings.wishViewMode")}</div>
              <div className="cvh-setting-desc">{t("settings.wishViewModeDesc")}</div>
            </div>
            <select
              className="dropdown"
              value={settings.wishViewMode}
              onChange={(e) =>
                onUpdateSettings({
                  wishViewMode: e.target.value as ProductViewMode,
                })
              }
            >
              <option value="cards">{t("settings.viewCards")}</option>
              <option value="list">{t("settings.viewList")}</option>
              <option value="table">{t("settings.viewTable")}</option>
            </select>
          </div>

          <div className="cvh-setting-row">
            <div>
              <div className="cvh-setting-name">{t("settings.investmentsModule")}</div>
              <div className="cvh-setting-desc">{t("settings.investmentsModuleDesc")}</div>
            </div>
            <input
              type="checkbox"
              checked={settings.enableInvestmentsModule}
              onChange={(e) =>
                onUpdateSettings({ enableInvestmentsModule: e.target.checked })
              }
            />
          </div>
        </section>
      )}

      {showSection("data") && (
        <section className="cvh-settings-section">
          <h3>{t("settings.demoSectionTitle")}</h3>
          <p className="cvh-setting-desc">{t("settings.demoSectionDesc")}</p>

          <div className="cvh-btn-group">
            <button
              type="button"
              className="cvh-btn"
              disabled={busy}
              onClick={() => void runAction(onCreateFolders)}
            >
              {t("shell.createFoldersBtn")}
            </button>
            <button
              type="button"
              className="cvh-btn mod-cta"
              disabled={busy}
              onClick={() => setConfirmAction("demo")}
            >
              {t("shell.generateDemoBtn")}
            </button>
            {demoCount > 0 && (
              <button
                type="button"
                className="cvh-btn cvh-btn-danger"
                disabled={busy}
                onClick={() => setConfirmAction("remove")}
              >
                {t("shell.removeDemoBtn")} ({demoCount})
              </button>
            )}
          </div>

          {confirmAction && (
            <div className="cvh-confirm-card">
              <strong>
                {confirmAction === "demo"
                  ? t("shell.confirmDemoTitle")
                  : t("shell.confirmRemoveDemoTitle")}
              </strong>
              <p>
                {confirmAction === "demo"
                  ? t("shell.confirmDemoDesc")
                  : t("shell.confirmRemoveDemoDesc")}
              </p>
              <div className="cvh-btn-group">
                <button
                  type="button"
                  className={
                    confirmAction === "remove"
                      ? "cvh-btn cvh-btn-danger"
                      : "cvh-btn mod-cta"
                  }
                  disabled={busy}
                  onClick={() =>
                    void runAction(
                      confirmAction === "demo" ? onGenerateDemo : onRemoveDemo
                    )
                  }
                >
                  {t("common.confirm")}
                </button>
                <button
                  type="button"
                  className="cvh-btn-ghost"
                  disabled={busy}
                  onClick={() => setConfirmAction(null)}
                >
                  {t("common.cancel")}
                </button>
              </div>
            </div>
          )}

          <hr className="cvh-settings-sep" />

          <h3>{t("settings.basesSectionTitle")}</h3>
          <p className="cvh-setting-desc">{t("settings.basesSectionDesc")}</p>
          <div className="cvh-btn-group">
            <button
              type="button"
              className="cvh-btn mod-cta"
              disabled={busy}
              onClick={() => void runAction(onGenerateBases)}
            >
              {t("settings.generateBasesBtn")}
            </button>
          </div>

          <hr className="cvh-settings-sep" />

          <h3>{t("settings.backupSectionTitle")}</h3>
          <p className="cvh-setting-desc">{t("settings.backupSectionDesc")}</p>
          <div className="cvh-btn-group">
            <button
              type="button"
              className="cvh-btn"
              disabled={busy}
              onClick={onExportSettingsJson}
            >
              {t("settings.exportSettingsBtn")}
            </button>
            <input
              ref={restoreInputRef}
              type="file"
              accept="application/json,.json"
              className="cvh-hidden-file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void file.text().then((txt) => onRestoreSettingsJson(txt));
                  e.target.value = "";
                }
              }}
            />
            <button
              type="button"
              className="cvh-btn"
              disabled={busy}
              onClick={() => restoreInputRef.current?.click()}
            >
              {t("settings.restoreSettingsBtn")}
            </button>
            <button
              type="button"
              className="cvh-btn"
              disabled={busy}
              onClick={onExportEntriesCsv}
            >
              {t("settings.exportEntriesCsvBtn")}
            </button>
            <button
              type="button"
              className="cvh-btn"
              disabled={busy}
              onClick={onExportWishesCsv}
            >
              {t("settings.exportWishesCsvBtn")}
            </button>
          </div>
        </section>
      )}

      {showSection("about") && (
        <section className="cvh-settings-section">
          <h3>🪙 {t("app.name")}</h3>
          <p className="cvh-setting-desc">{t("settings.aboutDesc")}</p>
          <div className="cvh-about-meta">
            <span>
              <strong>{t("settings.aboutVersion")}:</strong> v{version}
            </span>
            <span>
              <strong>{t("settings.aboutRepo")}:</strong> Lopezp51/coin-vault-hub
            </span>
          </div>
        </section>
      )}
    </div>
  );
};

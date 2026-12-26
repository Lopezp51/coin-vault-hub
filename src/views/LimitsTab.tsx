import React, { useMemo, useState } from "react";
import {
  IconAward,
  IconCreditCard,
  IconEdit,
  IconFileText,
  IconPlus,
  IconSparkles,
  IconWallet,
} from "../components/Icons";
import { MoneyValue } from "../components/MoneyValue";
import { computeLimitsView, type CardLimitItem } from "../data/limits";
import { formatCurrency, fromCents, toCents } from "../data/money";
import {
  createTranslator,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../i18n";
import type {
  CardLimitMode,
  CoinVaultSettings,
  MonthKey,
  VaultFinanceSnapshot,
} from "../types";
import type { UpdateCardPatch } from "../vault/writer";

export interface LimitsTabProps {
  snapshot: VaultFinanceSnapshot;
  settings: CoinVaultSettings;
  month: MonthKey;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  privacyMode: boolean;
  onUpdateCard: (cardPath: string, patch: UpdateCardPatch) => Promise<void>;
  onOpenNote: (path: string) => void;
  onFilterExpensesByCard: (cardName: string) => void;
  onOpenAddCard: () => void;
}

export const LimitsTab: React.FC<LimitsTabProps> = ({
  snapshot,
  settings,
  month,
  resolvedLang,
  resolvedCurrency,
  privacyMode,
  onUpdateCard,
  onOpenNote,
  onFilterExpensesByCard,
  onOpenAddCard,
}) => {
  const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);
  const summary = useMemo(
    () => computeLimitsView(snapshot, month),
    [snapshot, month]
  );

  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [editingPath, setEditingPath] = useState<string | null>(null);
  const [limitDraft, setLimitDraft] = useState("");
  const [modeDraft, setModeDraft] = useState<CardLimitMode>("auto");
  const [manualUsedDraft, setManualUsedDraft] = useState("");
  const [closingDraft, setClosingDraft] = useState("");
  const [dueDraft, setDueDraft] = useState("");
  const [colorDraft, setColorDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const startEdit = (item: CardLimitItem) => {
    setEditingPath(item.card.path);
    setLimitDraft(
      String(fromCents(item.card.limiteTotalCents)).replace(".", ",")
    );
    setModeDraft(item.card.modoLimite);
    setManualUsedDraft(
      String(fromCents(item.card.limiteUsadoManualCents)).replace(".", ",")
    );
    setClosingDraft(
      item.card.diaFechamento !== null ? String(item.card.diaFechamento) : ""
    );
    setDueDraft(
      item.card.diaVencimento !== null ? String(item.card.diaVencimento) : ""
    );
    setColorDraft(item.card.cor ?? "");
  };

  const commitEdit = async (cardPath: string) => {
    setSaving(true);
    try {
      await onUpdateCard(cardPath, {
        limiteTotalReais: fromCents(toCents(limitDraft)),
        modoLimite: modeDraft,
        limiteUsadoManualReais: fromCents(toCents(manualUsedDraft)),
        diaFechamento: closingDraft ? parseInt(closingDraft, 10) || null : null,
        diaVencimento: dueDraft ? parseInt(dueDraft, 10) || null : null,
        cor: colorDraft.trim() || null,
      });
      setEditingPath(null);
    } finally {
      setSaving(false);
    }
  };

  const renderCycleText = (item: CardLimitItem) => {
    if (
      item.card.diaFechamento !== null &&
      item.card.diaVencimento !== null &&
      item.bestPurchaseDay !== null
    ) {
      return t("limits.cycleInfo", {
        close: item.card.diaFechamento,
        due: item.card.diaVencimento,
        best: item.bestPurchaseDay,
      });
    }
    if (item.card.diaVencimento !== null) {
      return t("limits.cyclePartial", { due: item.card.diaVencimento });
    }
    return t("limits.noCycleData");
  };

  const healthClass = (h: CardLimitItem["health"]) =>
    h === "critical"
      ? "is-danger"
      : h === "warning"
        ? "is-warning"
        : "is-positive";

  return (
    <div className="cvh-limits">
      {/* Header */}
      <div className="cvh-overview-header-bar">
        <div className="cvh-overview-title-group">
          <h1 className="cvh-page-title">{t("limits.title")}</h1>
        </div>

        <div className="cvh-proj-controls">
          <div className="cvh-segmented" role="tablist">
            <button
              type="button"
              className={`cvh-seg-btn ${viewMode === "cards" ? "is-active" : ""}`}
              onClick={() => setViewMode("cards")}
            >
              {t("settings.viewCards")}
            </button>
            <button
              type="button"
              className={`cvh-seg-btn ${viewMode === "table" ? "is-active" : ""}`}
              onClick={() => setViewMode("table")}
            >
              {t("settings.viewTable")}
            </button>
          </div>

          <button
            type="button"
            className="cvh-btn-sm cvh-btn-with-icon"
            onClick={onOpenAddCard}
          >
            <IconPlus size={14} />
            <span>{t("limits.addCard").replace(/^\+\s*/, "")}</span>
          </button>
        </div>
      </div>

      {/* 4 Full-Width KPIs */}
      <section className="cvh-kpi-grid">
        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("limits.kpiTotal")}</span>
            <IconCreditCard size={15} className="cvh-kpi-icon" />
          </div>
          <div className="cvh-kpi-value">
            <MoneyValue
              cents={summary.totalLimitCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {summary.cards.length} {t("shell.cards").toLowerCase()}
          </span>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("limits.kpiUsed")}</span>
            <IconWallet size={15} className="cvh-kpi-icon" />
          </div>
          <div className="cvh-kpi-value">
            <MoneyValue
              cents={summary.totalUsedCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <div className="cvh-kpi-meter">
            <div className="cvh-mini-track">
              <div
                className={`cvh-mini-fill ${
                  summary.globalUtilizationPct >= 75
                    ? "is-danger"
                    : summary.globalUtilizationPct >= 40
                      ? "is-warning"
                      : "is-positive"
                }`}
                style={{ width: `${Math.min(100, summary.globalUtilizationPct)}%` }}
              />
            </div>
            <span className="cvh-kpi-sub">
              {summary.globalUtilizationPct.toFixed(1)}% {t("limits.usedLabel").toLowerCase()}
            </span>
          </div>
        </article>

        <article className="cvh-kpi-card cvh-kpi-featured is-positive-accent">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("limits.kpiAvailable")}</span>
            <IconSparkles size={15} className="cvh-kpi-icon is-positive" />
          </div>
          <div
            className={`cvh-kpi-value ${
              summary.totalAvailableCents >= 0 ? "is-positive" : "is-danger"
            }`}
          >
            <MoneyValue
              cents={summary.totalAvailableCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {(100 - Math.min(100, summary.globalUtilizationPct)).toFixed(1)}%{" "}
            {t("limits.availableLabel").toLowerCase()}
          </span>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("limits.kpiBestCard")}</span>
            <IconAward size={15} className="cvh-kpi-icon is-positive" />
          </div>
          <div className="cvh-kpi-value cvh-kpi-value-text">
            {summary.bestCardToday ? summary.bestCardToday.card.nome : "—"}
          </div>
          <span className="cvh-kpi-sub">
            {summary.bestCardToday && summary.bestCardToday.graceDays !== null
              ? t("limits.graceDays", { days: summary.bestCardToday.graceDays })
              : t("limits.noCycleData")}
          </span>
        </article>
      </section>

      {summary.cards.length === 0 ? (
        <section className="cvh-panel">
          <div className="cvh-empty-inline">{t("limits.empty")}</div>
        </section>
      ) : viewMode === "cards" ? (
        <div className="cvh-limits-grid">
          {summary.cards.map((item) => {
            const isEditing = editingPath === item.card.path;
            const accent =
              settings.enableDynamicBankTheme && item.color
                ? item.color
                : "var(--interactive-accent)";

            return (
              <article
                key={item.card.path}
                className="cvh-panel cvh-limit-card"
                style={{ "--cvh-group-accent": accent } as React.CSSProperties}
              >
                <div className="cvh-limit-card-head">
                  <div className="cvh-limit-title-row">
                    <span className="cvh-dot" style={{ background: accent }} />
                    <h3>{item.card.nome}</h3>
                    <span className="cvh-chip-subtle">
                      {item.card.modoLimite === "manual"
                        ? t("limits.modeManual")
                        : t("limits.modeAuto")}
                    </span>
                    {item.isBestCardToday && (
                      <span className="cvh-badge is-positive">
                        {t("limits.bestTodayBadge")}
                      </span>
                    )}
                  </div>
                  <strong
                    className={`cvh-limit-pct ${
                      item.health === "critical"
                        ? "cvh-text-danger"
                        : item.health === "warning"
                          ? "cvh-text-warning"
                          : "cvh-text-positive"
                    }`}
                  >
                    {item.utilizationPct.toFixed(1)}%
                  </strong>
                </div>

                {/* Progress Bar */}
                <div className="cvh-mini-track cvh-limit-track">
                  <div
                    className={`cvh-mini-fill ${healthClass(item.health)}`}
                    style={{ width: `${Math.min(100, item.utilizationPct)}%` }}
                  />
                </div>

                {/* 3 Aligned Numbers */}
                <div className="cvh-limit-numbers">
                  <div className="cvh-limit-num-box">
                    <span className="cvh-limit-num-label">
                      {t("limits.totalLabel")}
                    </span>
                    <strong>
                      <MoneyValue
                        cents={item.card.limiteTotalCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel="•••"
                      />
                    </strong>
                  </div>
                  <div className="cvh-limit-num-box">
                    <span className="cvh-limit-num-label">
                      {t("limits.usedLabel")}
                    </span>
                    <strong>
                      <MoneyValue
                        cents={item.effectiveUsedCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel="•••"
                      />
                    </strong>
                  </div>
                  <div className="cvh-limit-num-box">
                    <span className="cvh-limit-num-label">
                      {t("limits.availableLabel")}
                    </span>
                    <strong
                      className={
                        item.availableCents >= 0
                          ? "cvh-text-positive"
                          : "cvh-text-danger"
                      }
                    >
                      <MoneyValue
                        cents={item.availableCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel="•••"
                      />
                    </strong>
                  </div>
                </div>

                {/* Cycle & Breakdown Info */}
                <div className="cvh-limit-meta">
                  <span>{renderCycleText(item)}</span>
                  {item.card.modoLimite === "auto" && (
                    <span className="cvh-muted">
                      {t("limits.autoBreakdown", {
                        inst: privacyMode
                          ? "•••"
                          : formatCurrency(
                              item.autoInstallmentsRemainingCents,
                              resolvedCurrency,
                              resolvedLang
                            ),
                        extra: privacyMode
                          ? "•••"
                          : formatCurrency(
                              item.autoCurrentRecurringCents +
                                item.autoAdjustmentCents +
                                item.card.limiteUsadoManualCents,
                              resolvedCurrency,
                              resolvedLang
                            ),
                      })}
                    </span>
                  )}
                </div>

                {/* Inline Editor Drawer */}
                {isEditing ? (
                  <div className="cvh-limit-editor">
                    <div className="cvh-form-grid">
                      <div className="cvh-field">
                        <label>{t("quickAdd.creditLimit")}</label>
                        <input
                          type="text"
                          className="cvh-field-input cvh-money"
                          value={limitDraft}
                          onChange={(e) => setLimitDraft(e.target.value)}
                        />
                      </div>
                      <div className="cvh-field">
                        <label>{t("limits.modeField")}</label>
                        <select
                          className="cvh-field-input"
                          value={modeDraft}
                          onChange={(e) =>
                            setModeDraft(e.target.value as CardLimitMode)
                          }
                        >
                          <option value="auto">{t("limits.modeAutoDesc")}</option>
                          <option value="manual">
                            {t("limits.modeManualDesc")}
                          </option>
                        </select>
                      </div>
                      <div className="cvh-field cvh-span-2">
                        <label>{t("limits.manualUsedField")}</label>
                        <input
                          type="text"
                          className="cvh-field-input cvh-money"
                          value={manualUsedDraft}
                          onChange={(e) => setManualUsedDraft(e.target.value)}
                        />
                      </div>
                      <div className="cvh-field">
                        <label>{t("quickAdd.closingDay")}</label>
                        <input
                          type="number"
                          min={1}
                          max={31}
                          className="cvh-field-input"
                          value={closingDraft}
                          onChange={(e) => setClosingDraft(e.target.value)}
                        />
                      </div>
                      <div className="cvh-field">
                        <label>{t("quickAdd.dueDay")}</label>
                        <input
                          type="number"
                          min={1}
                          max={31}
                          className="cvh-field-input"
                          value={dueDraft}
                          onChange={(e) => setDueDraft(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="cvh-btn-group">
                      <button
                        type="button"
                        className="cvh-btn-sm mod-cta"
                        disabled={saving}
                        onClick={() => void commitEdit(item.card.path)}
                      >
                        {t("common.save")}
                      </button>
                      <button
                        type="button"
                        className="cvh-btn-sm"
                        disabled={saving}
                        onClick={() => setEditingPath(null)}
                      >
                        {t("common.cancel")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="cvh-limit-actions">
                    <button
                      type="button"
                      className="cvh-btn-xs cvh-btn-with-icon"
                      onClick={() => startEdit(item)}
                    >
                      <IconEdit size={12} />
                      <span>{t("limits.adjustCard")}</span>
                    </button>
                    <button
                      type="button"
                      className="cvh-btn-xs"
                      onClick={() => onFilterExpensesByCard(item.card.nome)}
                    >
                      {t("limits.viewExpenses")} ({item.activeEntriesCount})
                    </button>
                    <button
                      type="button"
                      className="cvh-icon-btn-flat"
                      aria-label={t("overview.openNote")}
                      onClick={() => onOpenNote(item.card.path)}
                    >
                      <IconFileText size={13} />
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <section className="cvh-panel cvh-mx-panel">
          <div className="cvh-mx-scroll">
            <table className="cvh-mx-table cvh-simple-table">
              <thead>
                <tr>
                  <th>{t("limits.colCard")}</th>
                  <th>{t("limits.colCycle")}</th>
                  <th className="cvh-mx-th">{t("limits.totalLabel")}</th>
                  <th className="cvh-mx-th">{t("limits.usedLabel")}</th>
                  <th className="cvh-mx-th">{t("limits.availableLabel")}</th>
                  <th className="cvh-mx-th">{t("limits.colUsage")}</th>
                </tr>
              </thead>
              <tbody>
                {summary.cards.map((item) => (
                  <tr
                    key={item.card.path}
                    className="cvh-mx-group-row"
                    onClick={() => {
                      setViewMode("cards");
                      startEdit(item);
                    }}
                  >
                    <td>
                      <div className="cvh-mx-group-label">
                        <span
                          className="cvh-dot"
                          style={{
                            background: item.color ?? "var(--interactive-accent)",
                          }}
                        />
                        <span>{item.card.nome}</span>
                        {item.isBestCardToday && (
                          <span className="cvh-badge is-positive">
                            {t("limits.bestTodayBadge")}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="cvh-muted">{renderCycleText(item)}</td>
                    <td className="cvh-mx-cell">
                      <MoneyValue
                        cents={item.card.limiteTotalCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel="•••"
                      />
                    </td>
                    <td className="cvh-mx-cell">
                      <MoneyValue
                        cents={item.effectiveUsedCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel="•••"
                      />
                    </td>
                    <td
                      className={`cvh-mx-cell ${
                        item.availableCents >= 0
                          ? "cvh-text-positive"
                          : "cvh-text-danger"
                      }`}
                    >
                      <MoneyValue
                        cents={item.availableCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel="•••"
                      />
                    </td>
                    <td className="cvh-mx-cell">
                      <strong>{item.utilizationPct.toFixed(1)}%</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="cvh-mx-foot-row is-surplus">
                  <td colSpan={2}>{t("limits.totalRow")}</td>
                  <td className="cvh-mx-cell">
                    <MoneyValue
                      cents={summary.totalLimitCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel="•••"
                    />
                  </td>
                  <td className="cvh-mx-cell">
                    <MoneyValue
                      cents={summary.totalUsedCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel="•••"
                    />
                  </td>
                  <td className="cvh-mx-cell cvh-text-positive">
                    <MoneyValue
                      cents={summary.totalAvailableCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel="•••"
                    />
                  </td>
                  <td className="cvh-mx-cell">
                    {summary.globalUtilizationPct.toFixed(1)}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};

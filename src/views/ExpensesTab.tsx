import React, { useMemo, useState } from "react";
import {
  IconBookOpen,
  IconClock,
  IconCreditCard,
  IconExternalLink,
  IconPause,
  IconPlay,
  IconReceipt,
  IconSearch,
  IconSparkles,
  IconX,
} from "../components/Icons";
import { MoneyValue } from "../components/MoneyValue";
import { computeExpensesView, type ExpenseRowItem } from "../data/expenses";
import { formatCurrency } from "../data/money";
import {
  createTranslator,
  formatMonthLabel,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../i18n";
import type {
  CoinVaultSettings,
  EntryNote,
  EntrySubtype,
  MonthKey,
  VaultFinanceSnapshot,
} from "../types";

export interface ExpensesTabProps {
  snapshot: VaultFinanceSnapshot;
  settings: CoinVaultSettings;
  month: MonthKey;
  cardFilter: string | null;
  ownerFilter: string | null;
  search: string;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  privacyMode: boolean;
  resolveImageSrc: (rawPathOrUrl: string | null) => string | null;
  onChangeCardFilter: (card: string | null) => void;
  onChangeOwnerFilter: (owner: string | null) => void;
  onChangeSearch: (value: string) => void;
  onClearAllFilters: () => void;
  onSelectEntry: (entry: EntryNote) => void;
  onToggleEntryActive: (path: string, nextActive: boolean) => Promise<void>;
}

export const ExpensesTab: React.FC<ExpensesTabProps> = ({
  snapshot,
  settings,
  month,
  cardFilter,
  ownerFilter,
  search,
  resolvedLang,
  resolvedCurrency,
  privacyMode,
  resolveImageSrc,
  onChangeCardFilter,
  onChangeOwnerFilter,
  onChangeSearch,
  onClearAllFilters,
  onSelectEntry,
  onToggleEntryActive,
}) => {
  const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);
  const monthLabel = useMemo(
    () => formatMonthLabel(month, resolvedLang),
    [month, resolvedLang]
  );

  const [subtype, setSubtype] = useState<EntrySubtype | "all">("all");
  const [showInactive, setShowInactive] = useState(false);

  const view = useMemo(
    () =>
      computeExpensesView(snapshot, month, settings, {
        subtype,
        card: cardFilter,
        owner: ownerFilter,
        search,
        showInactive,
      }),
    [snapshot, month, settings, subtype, cardFilter, ownerFilter, search, showInactive]
  );

  const hasAnyFilter =
    subtype !== "all" ||
    cardFilter !== null ||
    ownerFilter !== null ||
    search.trim() !== "" ||
    showInactive;

  const handleClearFilters = () => {
    setSubtype("all");
    setShowInactive(false);
    onClearAllFilters();
  };

  // Level-1 Type pills (auto-hide subtypes with 0 items, blueprint pattern!)
  const subtypePills = useMemo(() => {
    const defs: Array<{ id: EntrySubtype | "all"; label: string }> = [
      { id: "all", label: t("expenses.filterAll") },
      { id: "parcelado", label: t("expenses.filterParcelado") },
      { id: "assinatura", label: t("expenses.filterAssinatura") },
      { id: "hq_manga", label: t("expenses.filterHq") },
      { id: "fixa", label: t("expenses.filterFixa") },
      { id: "emprestimo", label: t("expenses.filterEmprestimo") },
    ];
    return defs.filter(
      (d) =>
        d.id === "all" ||
        d.id === subtype ||
        (view.subtypeCounts[d.id] ?? 0) > 0
    );
  }, [t, subtype, view.subtypeCounts]);

  const frequencyLabel = (freq: EntryNote["periodicidade"]) => {
    if (freq === "bimestral") return t("quickAdd.freqBimonthly");
    if (freq === "trimestral") return t("quickAdd.freqTrimonthly");
    if (freq === "anual") return t("quickAdd.freqAnnual");
    return t("quickAdd.freqMonthly");
  };

  const renderInstallmentRow = (row: ExpenseRowItem) => {
    const { entry, state } = row;
    const thumb = resolveImageSrc(entry.imagem);
    const isThirdParty =
      entry.responsavel.trim().toLowerCase() !==
      settings.primaryOwner.trim().toLowerCase();

    return (
      <div
        key={entry.path}
        className={`cvh-inst-row ${row.isFinished ? "is-dimmed" : ""}`}
        onClick={() => onSelectEntry(entry)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelectEntry(entry);
          }
        }}
      >
        <div className="cvh-inst-top">
          <div className="cvh-inst-title-wrap">
            {thumb && (
              <img
                src={thumb}
                alt={entry.nome}
                className="cvh-mini-thumb"
                loading="lazy"
              />
            )}
            <span className="cvh-inst-name">{entry.nome}</span>
            {entry.descontadoEmFolha && (
              <span className="cvh-badge is-positive">
                {t("loan.payrollBadge")}
              </span>
            )}
            {entry.taxaJurosMensal !== null && entry.taxaJurosMensal > 0 && (
              <span className="cvh-chip-subtle">
                {entry.taxaJurosMensal.toFixed(2).replace(".", ",")}% a.m.
              </span>
            )}
            {isThirdParty && (
              <span className="cvh-chip-shared">{entry.responsavel}</span>
            )}
            {entry.url && (
              <a
                href={entry.url}
                className="cvh-ext-icon"
                target="_blank"
                rel="noopener noreferrer"
                aria-label={entry.loja || entry.url}
                onClick={(e) => e.stopPropagation()}
              >
                <IconExternalLink size={12} />
              </a>
            )}
          </div>

          <div className="cvh-inst-values">
            <strong className="cvh-inst-monthly">
              <MoneyValue
                cents={entry.valorParcelaCents}
                currency={resolvedCurrency}
                lang={resolvedLang}
                privacyMode={privacyMode}
                hiddenLabel={t("common.privacyHidden")}
              />
            </strong>
            <span className="cvh-inst-rem">
              {t("expenses.remainingSubtotal", {
                value: privacyMode
                  ? t("common.privacyHidden")
                  : formatCurrency(
                      state.remainingTotalCentsFromMonth,
                      resolvedCurrency,
                      resolvedLang
                    ),
              })}
            </span>
          </div>
        </div>

        <div className="cvh-inst-progress-row">
          <div className="cvh-mini-track cvh-inst-track">
            <div
              className={`cvh-mini-fill ${
                state.isFinalMonth ? "is-positive" : "is-accent"
              }`}
              style={{ width: `${row.progressPct}%` }}
            />
          </div>
          <div className="cvh-inst-meta">
            <span>
              {state.currentInstallment && state.effectiveTotalInstallments
                ? `${state.currentInstallment}/${state.effectiveTotalInstallments}`
                : row.isFinished
                  ? t("expenses.finishedBadge")
                  : `${entry.totalParcelas}x`}
              {state.remainingInstallmentsFromMonth !== null &&
                state.remainingInstallmentsFromMonth > 0 && (
                  <>
                    {" · "}
                    {t("expenses.remainingLeft", {
                      count: state.remainingInstallmentsFromMonth,
                    })}
                  </>
                )}
            </span>
            <span>
              {state.isFinalMonth ? (
                <span className="cvh-text-positive">
                  {t("expenses.lastInstallment")}
                </span>
              ) : state.endMonth ? (
                t("expenses.endsIn", {
                  month: formatMonthLabel(state.endMonth, resolvedLang),
                })
              ) : null}
            </span>
          </div>
        </div>
      </div>
    );
  };

  const renderRecurringCard = (row: ExpenseRowItem, isHq = false) => {
    const { entry } = row;
    const thumb = resolveImageSrc(entry.imagem);
    const isShared =
      (entry.divisao && Object.keys(entry.divisao).length > 1) ||
      entry.responsavel.trim().toLowerCase() !==
        settings.primaryOwner.trim().toLowerCase();

    return (
      <div
        key={entry.path}
        className={`cvh-rec-card ${!entry.ativo || row.isOffCycleThisMonth ? "is-dimmed" : ""}`}
        onClick={() => onSelectEntry(entry)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelectEntry(entry);
          }
        }}
      >
        <div className="cvh-rec-main">
          <div className="cvh-rec-title-line">
            {thumb && (
              <img
                src={thumb}
                alt={entry.nome}
                className="cvh-mini-thumb"
                loading="lazy"
              />
            )}
            <span className="cvh-rec-name">{entry.nome}</span>
            {entry.url && (
              <a
                href={entry.url}
                className="cvh-ext-icon"
                target="_blank"
                rel="noopener noreferrer"
                aria-label={entry.loja || entry.url}
                onClick={(e) => e.stopPropagation()}
              >
                <IconExternalLink size={12} />
              </a>
            )}
          </div>

          <div className="cvh-rec-badges">
            {entry.meioPagamento && (
              <span className="cvh-chip-subtle">{entry.meioPagamento}</span>
            )}
            {isHq && entry.editora && (
              <span className="cvh-chip-subtle">{entry.editora}</span>
            )}
            {(isHq || entry.periodicidade !== "mensal") && (
              <span className="cvh-chip-subtle">
                {frequencyLabel(entry.periodicidade)}
              </span>
            )}
            {entry.totalParcelas > 0 && row.state.effectiveTotalInstallments && (
              <span className="cvh-chip-subtle">
                {row.state.currentInstallment
                  ? `${row.state.currentInstallment}/${row.state.effectiveTotalInstallments}`
                  : `${row.state.effectiveTotalInstallments}x`}
                {row.state.endMonth
                  ? ` · ${formatMonthLabel(row.state.endMonth, resolvedLang)}`
                  : ""}
              </span>
            )}
            {isShared && (
              <span className="cvh-chip-shared">{entry.responsavel}</span>
            )}
            {!entry.ativo && (
              <span className="cvh-badge is-warning">
                {t("expenses.pausedBadge")}
              </span>
            )}
            {row.isOffCycleThisMonth && row.nextBillingMonth && (
              <span className="cvh-badge">
                {t("expenses.offCycle", {
                  month: formatMonthLabel(row.nextBillingMonth, resolvedLang),
                })}
              </span>
            )}
          </div>
        </div>

        <div className="cvh-rec-right">
          <div className="cvh-rec-price-wrap">
            <strong className="cvh-rec-price">
              <MoneyValue
                cents={entry.valorParcelaCents}
                currency={resolvedCurrency}
                lang={resolvedLang}
                privacyMode={privacyMode}
                hiddenLabel={t("common.privacyHidden")}
              />
            </strong>
            <span className="cvh-rec-annual">
              {privacyMode
                ? "≈ •••/ano"
                : t("expenses.kpiSubsAnnual", {
                    value: formatCurrency(
                      row.annualizedCents,
                      resolvedCurrency,
                      resolvedLang
                    ),
                  })}
            </span>
          </div>

          <button
            type="button"
            className="cvh-icon-btn-flat"
            aria-label={entry.ativo ? t("detail.pause") : t("detail.resume")}
            onClick={(e) => {
              e.stopPropagation();
              void onToggleEntryActive(entry.path, !entry.ativo);
            }}
          >
            {entry.ativo ? <IconPause size={13} /> : <IconPlay size={13} />}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="cvh-expenses">
      {/* 4 Full-Width KPI Cards */}
      <section className="cvh-kpi-grid">
        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">
              {t("expenses.kpiActive", { month: monthLabel })}
            </span>
            <IconReceipt size={15} className="cvh-kpi-icon" />
          </div>
          <div className="cvh-kpi-value">
            <MoneyValue
              cents={view.totalMonthlyActiveCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {t("overview.myShare")}:{" "}
            <MoneyValue
              cents={view.personalMonthlyActiveCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
            {view.thirdPartyMonthlyActiveCents > 0 && (
              <>
                {" · "}
                <span className="cvh-text-shared">
                  {t("overview.thirdPartyShare")}:{" "}
                  <MoneyValue
                    cents={view.thirdPartyMonthlyActiveCents}
                    currency={resolvedCurrency}
                    lang={resolvedLang}
                    privacyMode={privacyMode}
                    hiddenLabel={t("common.privacyHidden")}
                  />
                </span>
              </>
            )}
          </span>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("expenses.kpiRemaining")}</span>
            <IconCreditCard size={15} className="cvh-kpi-icon" />
          </div>
          <div className="cvh-kpi-value">
            <MoneyValue
              cents={view.totalRemainingInstallmentsCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {t("expenses.kpiRemainingSub", {
              count: view.activeInstallmentsCount,
            })}
          </span>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("expenses.kpiSubs")}</span>
            <IconSparkles size={15} className="cvh-kpi-icon is-shared" />
          </div>
          <div className="cvh-kpi-value is-shared">
            <MoneyValue
              cents={view.subscriptionsMonthlyCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {privacyMode
              ? "≈ •••/ano"
              : t("expenses.kpiSubsAnnual", {
                  value: formatCurrency(
                    view.subscriptionsAnnualizedCents,
                    resolvedCurrency,
                    resolvedLang
                  ),
                })}
          </span>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("expenses.kpiHq")}</span>
            <IconBookOpen size={15} className="cvh-kpi-icon is-positive" />
          </div>
          <div className="cvh-kpi-value is-positive">
            <MoneyValue
              cents={view.hqMangaMonthlyActiveCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {t("expenses.kpiHqAvg", {
              avg: privacyMode
                ? t("common.privacyHidden")
                : formatCurrency(
                    view.hqMangaMonthlyAverageCents,
                    resolvedCurrency,
                    resolvedLang
                  ),
              pct: view.hqMangaSalaryPct.toFixed(1),
            })}
          </span>
        </article>
      </section>

      {/* 2-Level Filter Dock (Blueprint pattern) */}
      <section className="cvh-filter-dock">
        <div className="cvh-filter-row">
          <div className="cvh-pill-strip" role="tablist">
            {subtypePills.map((pill) => (
              <button
                key={pill.id}
                type="button"
                role="tab"
                aria-selected={subtype === pill.id}
                className={`cvh-filter-pill ${subtype === pill.id ? "is-active" : ""}`}
                onClick={() => setSubtype(pill.id)}
              >
                <span>{pill.label}</span>
                <span className="cvh-filter-count">
                  {view.subtypeCounts[pill.id] ?? 0}
                </span>
              </button>
            ))}
          </div>

          <div className="cvh-filter-controls">
            <div className="cvh-search-wrap">
              <IconSearch size={14} />
              <input
                type="text"
                className="cvh-search-input"
                placeholder={t("expenses.searchPlaceholder")}
                value={search}
                onChange={(e) => onChangeSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className="cvh-icon-btn-flat"
                  aria-label={t("nav.clearFilters")}
                  onClick={() => onChangeSearch("")}
                >
                  <IconX size={13} />
                </button>
              )}
            </div>

            <label className="cvh-toggle-inline">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
              />
              <span>{t("expenses.showInactive")}</span>
            </label>

            {hasAnyFilter && (
              <button
                type="button"
                className="cvh-link-btn"
                onClick={handleClearFilters}
              >
                {t("nav.clearFilters")}
              </button>
            )}
          </div>
        </div>

        {(view.cardCounts.length > 0 || view.ownerCounts.length > 1) && (
          <div className="cvh-filter-row cvh-filter-row-sub">
            {view.cardCounts.length > 0 && (
              <div className="cvh-pill-strip">
                <button
                  type="button"
                  className={`cvh-sub-pill ${cardFilter === null ? "is-active" : ""}`}
                  onClick={() => onChangeCardFilter(null)}
                >
                  {t("expenses.allCards")}
                </button>
                {view.cardCounts.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    className={`cvh-sub-pill ${cardFilter === c.name ? "is-active" : ""}`}
                    onClick={() =>
                      onChangeCardFilter(cardFilter === c.name ? null : c.name)
                    }
                  >
                    {c.color && (
                      <span
                        className="cvh-dot"
                        style={{ background: c.color }}
                      />
                    )}
                    <span>{c.name}</span>
                    <span className="cvh-filter-count">{c.count}</span>
                  </button>
                ))}
              </div>
            )}

            {view.ownerCounts.length > 1 && (
              <div className="cvh-pill-strip">
                <button
                  type="button"
                  className={`cvh-sub-pill ${ownerFilter === null ? "is-active" : ""}`}
                  onClick={() => onChangeOwnerFilter(null)}
                >
                  {t("expenses.allOwners")}
                </button>
                {view.ownerCounts.map((o) => (
                  <button
                    key={o.name}
                    type="button"
                    className={`cvh-sub-pill ${ownerFilter === o.name ? "is-active" : ""}`}
                    onClick={() =>
                      onChangeOwnerFilter(ownerFilter === o.name ? null : o.name)
                    }
                  >
                    <span>{o.name}</span>
                    <span className="cvh-filter-count">{o.count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {view.totalMatchedCount === 0 ? (
        <section className="cvh-panel">
          <div className="cvh-empty-inline">{t("expenses.emptyFiltered")}</div>
        </section>
      ) : (
        <>
          {/* Section 1: Parcelamentos por Cartão */}
          {view.installmentsByCard.length > 0 && (
            <section className="cvh-section-block">
              <div className="cvh-section-head">
                <h2>{t("expenses.sectionInstallments")}</h2>
              </div>
              <div className="cvh-card-groups-grid">
                {view.installmentsByCard.map((group) => (
                  <article
                    key={group.cardName}
                    className="cvh-panel cvh-card-group-panel"
                    style={
                      settings.enableDynamicBankTheme && group.color
                        ? ({
                            "--cvh-group-accent": group.color,
                          } as React.CSSProperties)
                        : undefined
                    }
                  >
                    <div className="cvh-card-group-head">
                      <div className="cvh-card-group-title">
                        <span
                          className="cvh-dot"
                          style={{
                            background:
                              group.color ?? "var(--interactive-accent)",
                          }}
                        />
                        <h3>{group.cardName}</h3>
                      </div>
                      <div className="cvh-card-group-totals">
                        <span>
                          {t("expenses.monthlySubtotal", {
                            value: privacyMode
                              ? t("common.privacyHidden")
                              : formatCurrency(
                                  group.monthlySubtotalCents,
                                  resolvedCurrency,
                                  resolvedLang
                                ),
                          })}
                        </span>
                        <strong>
                          {t("expenses.remainingSubtotal", {
                            value: privacyMode
                              ? t("common.privacyHidden")
                              : formatCurrency(
                                  group.remainingSubtotalCents,
                                  resolvedCurrency,
                                  resolvedLang
                                ),
                          })}
                        </strong>
                      </div>
                    </div>

                    <div className="cvh-inst-list">
                      {group.items.map(renderInstallmentRow)}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Section 2: Assinaturas & Coleções de HQs/Mangás (2-column split) */}
          {(view.subscriptions.length > 0 || view.hqMangas.length > 0) && (
            <div
              className={`cvh-expenses-split ${
                view.subscriptions.length === 0 || view.hqMangas.length === 0
                  ? "is-single"
                  : ""
              }`}
            >
              {view.subscriptions.length > 0 && (
                <section className="cvh-panel">
                  <div className="cvh-panel-head">
                    <h2>{t("expenses.sectionSubs")}</h2>
                    <span className="cvh-pill-muted">
                      <MoneyValue
                        cents={view.subscriptionsMonthlyCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel={t("common.privacyHidden")}
                      />
                      /mês
                    </span>
                  </div>
                  <div className="cvh-rec-list">
                    {view.subscriptions.map((r) => renderRecurringCard(r, false))}
                  </div>
                </section>
              )}

              {view.hqMangas.length > 0 && (
                <section className="cvh-panel cvh-hq-panel">
                  <div className="cvh-panel-head">
                    <div className="cvh-panel-title-wrap">
                      <IconBookOpen size={16} className="cvh-text-positive" />
                      <h2>{t("expenses.sectionHq")}</h2>
                    </div>
                    <span className="cvh-badge is-positive">
                      <MoneyValue
                        cents={view.hqMangaMonthlyActiveCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel={t("common.privacyHidden")}
                      />
                    </span>
                  </div>
                  <div className="cvh-rec-list">
                    {view.hqMangas.map((r) => renderRecurringCard(r, true))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* Section 3: Contas Fixas & Empréstimos */}
          {(view.fixedBills.length > 0 || view.loans.length > 0) && (
            <section className="cvh-panel">
              <div className="cvh-panel-head">
                <h2>{t("expenses.sectionFixedLoans")}</h2>
              </div>
              <div className="cvh-fixed-grid">
                {view.loans.map(renderInstallmentRow)}
                {view.fixedBills.map((r) => renderRecurringCard(r, false))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Footer Status Strip (Excel Tab 2 indicator: Last Review + Updated Surplus) */}
      <footer className="cvh-expenses-footer">
        <span className="cvh-meta-chip">
          <IconClock size={13} />
          {view.lastReviewDate
            ? t("overview.reviewedOn", { date: view.lastReviewDate })
            : t("overview.notReviewed")}
        </span>
        <span>
          {t("expenses.footerSurplus")}{" "}
          <strong
            className={
              view.updatedSurplusCents >= 0
                ? "cvh-text-positive"
                : "cvh-text-danger"
            }
          >
            <MoneyValue
              cents={view.updatedSurplusCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
              showSign
            />
          </strong>
        </span>
      </footer>
    </div>
  );
};

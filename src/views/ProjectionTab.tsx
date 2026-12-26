import React, { useCallback, useMemo, useState } from "react";
import { CashflowChart12m } from "../components/charts/CashflowChart12m";
import {
  IconCalculator,
  IconChevronDown,
  IconChevronRight,
  IconSparkles,
  IconTrendingUp,
  IconUsers,
} from "../components/Icons";
import { MoneyValue } from "../components/MoneyValue";
import { diffMonths } from "../data/dates";
import { formatCurrency } from "../data/money";
import {
  computeProjectionMatrix,
  type ProjectionLens,
  type ProjectionRowGroup,
  type ProjectionWindowMode,
} from "../data/projection";
import type { ActiveSimulationOverlay } from "../data/simulator";
import {
  createTranslator,
  formatMonthLabel,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../i18n";
import type {
  CoinVaultSettings,
  EntryNote,
  MonthKey,
  VaultFinanceSnapshot,
} from "../types";

export interface ProjectionTabProps {
  snapshot: VaultFinanceSnapshot;
  settings: CoinVaultSettings;
  anchorMonth: MonthKey;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  privacyMode: boolean;
  activeSimulation: ActiveSimulationOverlay | null;
  onSelectEntry: (entry: EntryNote) => void;
  onJumpToMonthOverview: (month: MonthKey) => void;
  onOpenSimulator: () => void;
  onCommitSimulation: () => Promise<void>;
  onClearSimulation: () => void;
}

export const ProjectionTab: React.FC<ProjectionTabProps> = ({
  snapshot,
  settings,
  anchorMonth,
  resolvedLang,
  resolvedCurrency,
  privacyMode,
  activeSimulation,
  onSelectEntry,
  onJumpToMonthOverview,
  onOpenSimulator,
  onCommitSimulation,
  onClearSimulation,
}) => {
  const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);

  const [windowMode, setWindowMode] = useState<ProjectionWindowMode>("rolling");
  const [lens, setLens] = useState<ProjectionLens>("consolidated");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {}
  );

  const matrix = useMemo(
    () =>
      computeProjectionMatrix(
        snapshot,
        anchorMonth,
        settings,
        windowMode,
        lens,
        activeSimulation
      ),
    [snapshot, anchorMonth, settings, windowMode, lens, activeSimulation]
  );

  const yearNumber = anchorMonth.slice(0, 4);
  const hasSim = activeSimulation !== null && matrix.annualSimulatedDeltaCents > 0;

  const toggleGroup = useCallback((id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const allExpandableIds = useMemo(
    () => [
      ...matrix.groups.map((g) => g.id),
      ...matrix.peopleRows.map((p) => p.id),
    ],
    [matrix.groups, matrix.peopleRows]
  );

  const anyExpanded = allExpandableIds.some((id) => expandedGroups[id]);

  const toggleAllGroups = () => {
    if (anyExpanded) {
      setExpandedGroups({});
    } else {
      const next: Record<string, boolean> = {};
      for (const id of allExpandableIds) next[id] = true;
      setExpandedGroups(next);
    }
  };

  const formatShortMonth = (m: MonthKey) =>
    formatMonthLabel(m, resolvedLang).replace(/\s+de\s+/i, "/");

  const renderGroupRows = (group: ProjectionRowGroup, isThirdParty = false) => {
    const isExpanded = Boolean(expandedGroups[group.id]);
    return (
      <React.Fragment key={group.id}>
        <tr
          className={`cvh-mx-group-row ${isThirdParty ? "is-third" : ""}`}
          onClick={() => toggleGroup(group.id)}
        >
          <td className="cvh-mx-sticky-col">
            <div className="cvh-mx-group-label">
              <span className="cvh-mx-chevron">
                {isExpanded ? (
                  <IconChevronDown size={13} />
                ) : (
                  <IconChevronRight size={13} />
                )}
              </span>
              {group.color && (
                <span
                  className="cvh-dot"
                  style={{ background: group.color }}
                />
              )}
              <span className="cvh-mx-group-name">{group.label}</span>
              <span className="cvh-mx-count">{group.items.length}</span>
            </div>
          </td>
          {group.monthlyCents.map((cents, idx) => {
            const m = matrix.months[idx] ?? anchorMonth;
            const isPast = diffMonths(m, matrix.currentMonth) < 0;
            const isCurr = m === matrix.currentMonth;
            const prevVal = idx > 0 ? (group.monthlyCents[idx - 1] ?? 0) : cents;
            const dropped = idx > 0 && cents < prevVal;
            return (
              <td
                key={m}
                className={`cvh-mx-cell ${isPast ? "is-past" : ""} ${
                  isCurr ? "is-current" : ""
                } ${cents === 0 ? "is-zero" : ""} ${dropped ? "is-dropped" : ""}`}
              >
                {cents === 0 ? (
                  "—"
                ) : (
                  <MoneyValue
                    cents={cents}
                    currency={resolvedCurrency}
                    lang={resolvedLang}
                    privacyMode={privacyMode}
                    hiddenLabel="•••"
                  />
                )}
              </td>
            );
          })}
          <td className="cvh-mx-cell cvh-mx-total-col">
            <MoneyValue
              cents={group.annualTotalCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel="•••"
            />
          </td>
        </tr>

        {isExpanded &&
          group.items.map((item) => (
            <tr
              key={`${group.id}-${item.entry.path}`}
              className="cvh-mx-child-row"
              onClick={() => onSelectEntry(item.entry)}
            >
              <td className="cvh-mx-sticky-col">
                <div className="cvh-mx-child-label">
                  <span>{item.entry.nome}</span>
                </div>
              </td>
              {item.monthlyCents.map((cents, idx) => {
                const m = matrix.months[idx] ?? anchorMonth;
                const isPast = diffMonths(m, matrix.currentMonth) < 0;
                const isCurr = m === matrix.currentMonth;
                const instLabel = item.installmentLabels[idx];
                return (
                  <td
                    key={m}
                    className={`cvh-mx-cell cvh-mx-child-cell ${
                      isPast ? "is-past" : ""
                    } ${isCurr ? "is-current" : ""} ${cents === 0 ? "is-zero" : ""}`}
                  >
                    {cents === 0 ? (
                      "·"
                    ) : (
                      <div className="cvh-mx-cell-stack">
                        <MoneyValue
                          cents={cents}
                          currency={resolvedCurrency}
                          lang={resolvedLang}
                          privacyMode={privacyMode}
                          hiddenLabel="•••"
                        />
                        {instLabel && (
                          <span className="cvh-mx-inst-tag">{instLabel}</span>
                        )}
                      </div>
                    )}
                  </td>
                );
              })}
              <td className="cvh-mx-cell cvh-mx-total-col">
                <MoneyValue
                  cents={item.annualTotalCents}
                  currency={resolvedCurrency}
                  lang={resolvedLang}
                  privacyMode={privacyMode}
                  hiddenLabel="•••"
                />
              </td>
            </tr>
          ))}
      </React.Fragment>
    );
  };

  return (
    <div className="cvh-projection">
      {/* Header Controls */}
      <div className="cvh-overview-header-bar">
        <div className="cvh-overview-title-group">
          <h1 className="cvh-page-title">{t("projection.title")}</h1>
        </div>

        <div className="cvh-proj-controls">
          <div className="cvh-segmented" role="tablist">
            <button
              type="button"
              className={`cvh-seg-btn ${windowMode === "rolling" ? "is-active" : ""}`}
              onClick={() => setWindowMode("rolling")}
            >
              {t("projection.windowRolling")}
            </button>
            <button
              type="button"
              className={`cvh-seg-btn ${windowMode === "calendar" ? "is-active" : ""}`}
              onClick={() => setWindowMode("calendar")}
            >
              {t("projection.windowCalendar", { year: yearNumber })}
            </button>
          </div>

          <div className="cvh-segmented" role="tablist">
            {(
              [
                ["consolidated", t("projection.lensConsolidated")],
                ["personal", t("projection.lensPersonal")],
                ["third_party", t("projection.lensThirdParty")],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`cvh-seg-btn ${lens === id ? "is-active" : ""}`}
                onClick={() => setLens(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="cvh-btn-sm cvh-btn-with-icon"
            onClick={onOpenSimulator}
          >
            <IconCalculator size={14} />
            <span>{t("nav.simulate")}</span>
          </button>
        </div>
      </div>

      {/* Active Simulation Overlay Banner */}
      {activeSimulation && (
        <div className="cvh-sim-banner">
          <div className="cvh-sim-banner-text">
            <IconCalculator size={15} />
            <span>
              {t("projection.simActiveBanner", {
                name: activeSimulation.nome,
                count: activeSimulation.result.installments,
                value: privacyMode
                  ? t("common.privacyHidden")
                  : formatCurrency(
                      activeSimulation.result.installmentCents,
                      resolvedCurrency,
                      resolvedLang
                    ),
              })}
            </span>
          </div>
          <div className="cvh-btn-group">
            <button
              type="button"
              className="cvh-btn-xs"
              onClick={onOpenSimulator}
            >
              {t("projection.simEdit")}
            </button>
            <button
              type="button"
              className="cvh-btn-xs mod-cta"
              onClick={() => void onCommitSimulation()}
            >
              {t("projection.simCommit")}
            </button>
            <button
              type="button"
              className="cvh-btn-xs"
              onClick={onClearSimulation}
            >
              {t("projection.simClear")}
            </button>
          </div>
        </div>
      )}

      {/* 4 Compact 12m KPI Cards */}
      <section className="cvh-kpi-grid">
        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">
              {t("projection.kpiSurplus12m")}
            </span>
            <IconSparkles size={15} className="cvh-kpi-icon is-positive" />
          </div>
          <div
            className={`cvh-kpi-value ${
              matrix.annualSurplusCents - matrix.annualSimulatedDeltaCents >= 0
                ? "is-positive"
                : "is-danger"
            }`}
          >
            <MoneyValue
              cents={
                hasSim
                  ? matrix.annualSurplusCents - matrix.annualSimulatedDeltaCents
                  : matrix.annualSurplusCents
              }
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
              showSign
            />
          </div>
          <span className="cvh-kpi-sub">
            {t("projection.kpiAvgSurplus")}:{" "}
            <MoneyValue
              cents={Math.round(
                (hasSim
                  ? matrix.annualSurplusCents - matrix.annualSimulatedDeltaCents
                  : matrix.annualSurplusCents) / 12
              )}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </span>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">
              {t("projection.kpiPersonal12m")}
            </span>
            <IconTrendingUp size={15} className="cvh-kpi-icon" />
          </div>
          <div className="cvh-kpi-value">
            <MoneyValue
              cents={matrix.annualPersonalCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {t("projection.rowGross")}:{" "}
            <MoneyValue
              cents={matrix.annualGrossCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </span>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("projection.kpiThird12m")}</span>
            <IconUsers size={15} className="cvh-kpi-icon is-shared" />
          </div>
          <div className="cvh-kpi-value is-shared">
            <MoneyValue
              cents={matrix.annualThirdPartyCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {matrix.peopleRows.length}{" "}
            {matrix.peopleRows.length === 1 ? "pessoa" : "pessoas"}
          </span>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">
              {t("projection.kpiBestTightest")}
            </span>
          </div>
          <div className="cvh-proj-extremes">
            {matrix.bestSurplusMonth && (
              <div className="cvh-extreme-row">
                <span className="cvh-muted">
                  ▲ {formatShortMonth(matrix.bestSurplusMonth.month)}
                </span>
                <strong className="cvh-text-positive">
                  <MoneyValue
                    cents={matrix.bestSurplusMonth.surplusCents}
                    currency={resolvedCurrency}
                    lang={resolvedLang}
                    privacyMode={privacyMode}
                    hiddenLabel="•••"
                  />
                </strong>
              </div>
            )}
            {matrix.tightestSurplusMonth && (
              <div className="cvh-extreme-row">
                <span className="cvh-muted">
                  ▼ {formatShortMonth(matrix.tightestSurplusMonth.month)}
                </span>
                <strong
                  className={
                    matrix.tightestSurplusMonth.surplusCents >= 0
                      ? ""
                      : "cvh-text-danger"
                  }
                >
                  <MoneyValue
                    cents={matrix.tightestSurplusMonth.surplusCents}
                    currency={resolvedCurrency}
                    lang={resolvedLang}
                    privacyMode={privacyMode}
                    hiddenLabel="•••"
                  />
                </strong>
              </div>
            )}
          </div>
        </article>
      </section>

      {/* Full-Width 12-Month Interactive SVG Chart */}
      <CashflowChart12m
        matrix={matrix}
        resolvedLang={resolvedLang}
        resolvedCurrency={resolvedCurrency}
        privacyMode={privacyMode}
        onSelectMonth={onJumpToMonthOverview}
      />

      {/* Interactive 12-Month Matrix Table */}
      <section className="cvh-panel cvh-mx-panel">
        <div className="cvh-panel-head">
          <h2>{t("projection.sectionBills")}</h2>
          {allExpandableIds.length > 0 && (
            <button
              type="button"
              className="cvh-link-btn"
              onClick={toggleAllGroups}
            >
              {anyExpanded
                ? t("projection.collapseAll")
                : t("projection.expandAll")}
            </button>
          )}
        </div>

        <div className="cvh-mx-scroll">
          <table className="cvh-mx-table">
            <thead>
              <tr>
                <th className="cvh-mx-sticky-col cvh-mx-th-left">
                  {t("projection.colAccount")}
                </th>
                {matrix.months.map((m) => {
                  const isCurr = m === matrix.currentMonth;
                  const relief = matrix.reliefByMonth[m];
                  return (
                    <th
                      key={m}
                      className={`cvh-mx-th ${isCurr ? "is-current" : ""}`}
                    >
                      <button
                        type="button"
                        className="cvh-mx-month-btn"
                        onClick={() => onJumpToMonthOverview(m)}
                        aria-label={
                          relief
                            ? t("projection.reliefTooltip", {
                                value: formatCurrency(
                                  relief.freedCents,
                                  resolvedCurrency,
                                  resolvedLang
                                ),
                                names: relief.names.join(", "),
                              })
                            : formatMonthLabel(m, resolvedLang)
                        }
                      >
                        <span>{formatShortMonth(m)}</span>
                        {relief && (
                          <span className="cvh-mx-relief-dot" aria-hidden="true">
                            ↓
                          </span>
                        )}
                      </button>
                    </th>
                  );
                })}
                <th className="cvh-mx-th cvh-mx-total-col">
                  {t("projection.colTotal")}
                </th>
              </tr>
            </thead>

            <tbody>
              {matrix.groups.length === 0 ? (
                <tr>
                  <td colSpan={14} className="cvh-empty-inline">
                    {t("projection.noRows")}
                  </td>
                </tr>
              ) : (
                matrix.groups.map((g) => renderGroupRows(g, false))
              )}

              {lens !== "personal" && matrix.peopleRows.length > 0 && (
                <>
                  <tr className="cvh-mx-section-divider">
                    <td colSpan={14}>{t("projection.sectionThird")}</td>
                  </tr>
                  {matrix.peopleRows.map((p) => renderGroupRows(p, true))}
                </>
              )}
            </tbody>

            <tfoot>
              {lens === "consolidated" && (
                <>
                  <tr className="cvh-mx-foot-row">
                    <td className="cvh-mx-sticky-col">{t("projection.rowGross")}</td>
                    {matrix.grossByMonthCents.map((c, idx) => (
                      <td key={`gross-${matrix.months[idx]}`} className="cvh-mx-cell">
                        <MoneyValue
                          cents={c}
                          currency={resolvedCurrency}
                          lang={resolvedLang}
                          privacyMode={privacyMode}
                          hiddenLabel="•••"
                        />
                      </td>
                    ))}
                    <td className="cvh-mx-cell cvh-mx-total-col">
                      <MoneyValue
                        cents={matrix.annualGrossCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel="•••"
                      />
                    </td>
                  </tr>

                  {matrix.annualThirdPartyCents > 0 && (
                    <tr className="cvh-mx-foot-row is-shared">
                      <td className="cvh-mx-sticky-col">{t("projection.rowThird")}</td>
                      {matrix.thirdPartyByMonthCents.map((c, idx) => (
                        <td key={`third-${matrix.months[idx]}`} className="cvh-mx-cell">
                          {c === 0 ? (
                            "—"
                          ) : (
                            <MoneyValue
                              cents={c}
                              currency={resolvedCurrency}
                              lang={resolvedLang}
                              privacyMode={privacyMode}
                              hiddenLabel="•••"
                            />
                          )}
                        </td>
                      ))}
                      <td className="cvh-mx-cell cvh-mx-total-col">
                        <MoneyValue
                          cents={matrix.annualThirdPartyCents}
                          currency={resolvedCurrency}
                          lang={resolvedLang}
                          privacyMode={privacyMode}
                          hiddenLabel="•••"
                        />
                      </td>
                    </tr>
                  )}
                </>
              )}

              {lens !== "third_party" && (
                <>
                  <tr className="cvh-mx-foot-row is-strong">
                    <td className="cvh-mx-sticky-col">
                      {t("projection.rowPersonal")}
                    </td>
                    {matrix.personalByMonthCents.map((c, idx) => (
                      <td key={`pers-${matrix.months[idx]}`} className="cvh-mx-cell">
                        <MoneyValue
                          cents={c}
                          currency={resolvedCurrency}
                          lang={resolvedLang}
                          privacyMode={privacyMode}
                          hiddenLabel="•••"
                        />
                      </td>
                    ))}
                    <td className="cvh-mx-cell cvh-mx-total-col">
                      <MoneyValue
                        cents={matrix.annualPersonalCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel="•••"
                      />
                    </td>
                  </tr>

                  <tr className="cvh-mx-foot-row">
                    <td className="cvh-mx-sticky-col">{t("projection.rowIncome")}</td>
                    {matrix.incomeByMonthCents.map((c, idx) => (
                      <td key={`inc-${matrix.months[idx]}`} className="cvh-mx-cell">
                        <MoneyValue
                          cents={c}
                          currency={resolvedCurrency}
                          lang={resolvedLang}
                          privacyMode={privacyMode}
                          hiddenLabel="•••"
                        />
                      </td>
                    ))}
                    <td className="cvh-mx-cell cvh-mx-total-col">
                      <MoneyValue
                        cents={matrix.annualIncomeCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel="•••"
                      />
                    </td>
                  </tr>

                  <tr className="cvh-mx-foot-row is-surplus">
                    <td className="cvh-mx-sticky-col">
                      {t("projection.rowSurplus")}
                    </td>
                    {matrix.surplusByMonthCents.map((c, idx) => (
                      <td
                        key={`surp-${matrix.months[idx]}`}
                        className={`cvh-mx-cell ${
                          c >= 0 ? "cvh-text-positive" : "cvh-text-danger"
                        }`}
                      >
                        <MoneyValue
                          cents={c}
                          currency={resolvedCurrency}
                          lang={resolvedLang}
                          privacyMode={privacyMode}
                          hiddenLabel="•••"
                          showSign
                        />
                      </td>
                    ))}
                    <td
                      className={`cvh-mx-cell cvh-mx-total-col ${
                        matrix.annualSurplusCents >= 0
                          ? "cvh-text-positive"
                          : "cvh-text-danger"
                      }`}
                    >
                      <MoneyValue
                        cents={matrix.annualSurplusCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel="•••"
                        showSign
                      />
                    </td>
                  </tr>

                  {hasSim && (
                    <>
                      <tr className="cvh-mx-foot-row is-sim">
                        <td className="cvh-mx-sticky-col">
                          {t("projection.rowSimDelta")}
                        </td>
                        {matrix.simulatedDeltaByMonthCents.map((c, idx) => (
                          <td
                            key={`sim-${matrix.months[idx]}`}
                            className="cvh-mx-cell"
                          >
                            {c === 0 ? (
                              "—"
                            ) : (
                              <MoneyValue
                                cents={-c}
                                currency={resolvedCurrency}
                                lang={resolvedLang}
                                privacyMode={privacyMode}
                                hiddenLabel="•••"
                              />
                            )}
                          </td>
                        ))}
                        <td className="cvh-mx-cell cvh-mx-total-col">
                          <MoneyValue
                            cents={-matrix.annualSimulatedDeltaCents}
                            currency={resolvedCurrency}
                            lang={resolvedLang}
                            privacyMode={privacyMode}
                            hiddenLabel="•••"
                          />
                        </td>
                      </tr>

                      <tr className="cvh-mx-foot-row is-surplus">
                        <td className="cvh-mx-sticky-col">
                          {t("projection.rowSimSurplus")}
                        </td>
                        {matrix.simulatedSurplusByMonthCents.map((c, idx) => (
                          <td
                            key={`simsurp-${matrix.months[idx]}`}
                            className={`cvh-mx-cell ${
                              c >= 0 ? "cvh-text-positive" : "cvh-text-danger"
                            }`}
                          >
                            <MoneyValue
                              cents={c}
                              currency={resolvedCurrency}
                              lang={resolvedLang}
                              privacyMode={privacyMode}
                              hiddenLabel="•••"
                              showSign
                            />
                          </td>
                        ))}
                        <td
                          className={`cvh-mx-cell cvh-mx-total-col ${
                            matrix.annualSurplusCents -
                              matrix.annualSimulatedDeltaCents >=
                            0
                              ? "cvh-text-positive"
                              : "cvh-text-danger"
                          }`}
                        >
                          <MoneyValue
                            cents={
                              matrix.annualSurplusCents -
                              matrix.annualSimulatedDeltaCents
                            }
                            currency={resolvedCurrency}
                            lang={resolvedLang}
                            privacyMode={privacyMode}
                            hiddenLabel="•••"
                            showSign
                          />
                        </td>
                      </tr>
                    </>
                  )}
                </>
              )}
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from "react";
import {
  IconAward,
  IconBarChart,
  IconChevronLeft,
  IconChevronRight,
  IconFileText,
  IconX,
} from "../components/Icons";
import { MoneyValue } from "../components/MoneyValue";
import {
  computeAnnualAnalytics,
  formatAnalyticsMarkdown,
  getAvailableAnalyticsYears,
} from "../data/analytics";
import { parseMonthKey } from "../data/dates";
import { formatCurrency } from "../data/money";
import {
  createTranslator,
  formatMonthLabel,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../i18n";
import type {
  CoinVaultSettings,
  MonthKey,
  VaultFinanceSnapshot,
} from "../types";

export interface AnalyticsModalProps {
  activeMonth: MonthKey;
  snapshot: VaultFinanceSnapshot;
  settings: CoinVaultSettings;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  privacyMode: boolean;
  onExportMarkdown: (year: number, content: string) => Promise<void>;
  onClose: () => void;
}

export const AnalyticsModal: React.FC<AnalyticsModalProps> = ({
  activeMonth,
  snapshot,
  settings,
  resolvedLang,
  resolvedCurrency,
  privacyMode,
  onExportMarkdown,
  onClose,
}) => {
  const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);
  const initialYear =
    parseMonthKey(activeMonth)?.year ?? new Date().getFullYear();

  const availableYears = useMemo(
    () => getAvailableAnalyticsYears(snapshot, initialYear),
    [snapshot, initialYear]
  );

  const [selectedYear, setSelectedYear] = useState<number>(initialYear);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const report = useMemo(
    () => computeAnnualAnalytics(snapshot, selectedYear, settings),
    [snapshot, selectedYear, settings]
  );

  const maxBarCents = useMemo(() => {
    let max = 1;
    for (const m of report.months) {
      const total = m.personalCents + m.thirdPartyCents;
      if (total > max) max = total;
      if (m.incomeCents > max) max = m.incomeCents;
    }
    return max;
  }, [report.months]);

  const handleExportMd = async () => {
    setBusy(true);
    try {
      const md = formatAnalyticsMarkdown(
        report,
        resolvedCurrency,
        resolvedLang
      );
      await onExportMarkdown(selectedYear, md);
    } finally {
      setBusy(false);
    }
  };

  const fmt = (cents: number) =>
    privacyMode
      ? t("common.privacyHidden")
      : formatCurrency(cents, resolvedCurrency, resolvedLang);

  return (
    <div
      className="cvh-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="cvh-modal cvh-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cvh-analytics-modal-title"
      >
        <div className="cvh-modal-head">
          <div className="cvh-panel-title-wrap">
            <IconBarChart size={18} />
            <h2 id="cvh-analytics-modal-title">
              {t("analytics.title")} — {selectedYear}
            </h2>
          </div>

          <div className="cvh-btn-group">
            <div className="cvh-month-switcher">
              <button
                type="button"
                className="cvh-month-nav-btn"
                aria-label={t("nav.prevMonth")}
                onClick={() => setSelectedYear((y) => y - 1)}
              >
                <IconChevronLeft size={14} />
              </button>
              <select
                className="cvh-year-select"
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
              >
                {Array.from(new Set([...availableYears, selectedYear]))
                  .sort((a, b) => b - a)
                  .map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                className="cvh-month-nav-btn"
                aria-label={t("nav.nextMonth")}
                onClick={() => setSelectedYear((y) => y + 1)}
              >
                <IconChevronRight size={14} />
              </button>
            </div>

            <button
              type="button"
              className="cvh-icon-btn"
              aria-label={t("common.close")}
              onClick={onClose}
            >
              <IconX size={16} />
            </button>
          </div>
        </div>

        <div className="cvh-modal-body">
          {/* 4 Annual KPIs */}
          <div className="cvh-studio-kpis">
            <div className="cvh-studio-kpi">
              <span className="cvh-kpi-label">{t("analytics.kpiSurplus")}</span>
              <strong
                className={`cvh-studio-kpi-val ${
                  report.totalSurplusCents >= 0
                    ? "cvh-text-positive"
                    : "cvh-text-danger"
                }`}
              >
                <MoneyValue
                  cents={report.totalSurplusCents}
                  currency={resolvedCurrency}
                  lang={resolvedLang}
                  privacyMode={privacyMode}
                  hiddenLabel={t("common.privacyHidden")}
                  showSign
                />
              </strong>
              <span className="cvh-kpi-sub">
                {t("analytics.kpiSavingsRate", {
                  pct: report.savingsRatePct.toFixed(1),
                })}
              </span>
            </div>

            <div className="cvh-studio-kpi">
              <span className="cvh-kpi-label">{t("analytics.kpiPersonal")}</span>
              <strong className="cvh-studio-kpi-val">
                <MoneyValue
                  cents={report.totalPersonalExpensesCents}
                  currency={resolvedCurrency}
                  lang={resolvedLang}
                  privacyMode={privacyMode}
                  hiddenLabel={t("common.privacyHidden")}
                />
              </strong>
              <span className="cvh-kpi-sub">
                {t("analytics.kpiIncome")}: {fmt(report.totalIncomeCents)}
              </span>
            </div>

            <div className="cvh-studio-kpi">
              <span className="cvh-kpi-label">
                {t("analytics.kpiThirdParty")}
              </span>
              <strong className="cvh-studio-kpi-val cvh-text-shared">
                <MoneyValue
                  cents={report.totalThirdPartyCents}
                  currency={resolvedCurrency}
                  lang={resolvedLang}
                  privacyMode={privacyMode}
                  hiddenLabel={t("common.privacyHidden")}
                />
              </strong>
              <span className="cvh-kpi-sub">
                {report.topThirdParties.length}{" "}
                {resolvedLang === "pt-BR" ? "pessoas" : "people"}
              </span>
            </div>

            <div className="cvh-studio-kpi">
              <span className="cvh-kpi-label">{t("analytics.kpiSubsHq")}</span>
              <strong className="cvh-studio-kpi-val">
                <MoneyValue
                  cents={
                    report.subscriptionsAnnualCents + report.hqMangaAnnualCents
                  }
                  currency={resolvedCurrency}
                  lang={resolvedLang}
                  privacyMode={privacyMode}
                  hiddenLabel={t("common.privacyHidden")}
                />
              </strong>
              <span className="cvh-kpi-sub">
                {t("analytics.kpiSubsDetail", {
                  subs: fmt(report.subscriptionsAnnualCents),
                  hqs: fmt(report.hqMangaAnnualCents),
                })}
              </span>
            </div>
          </div>

          {/* 12-Month Mini Bar Chart */}
          <div className="cvh-analytics-chart-box">
            <div className="cvh-panel-head">
              <h3>{t("analytics.monthlyChart", { year: selectedYear })}</h3>
              <div className="cvh-analytics-extremes">
                {report.bestMonth && (
                  <span className="cvh-badge is-positive">
                    {t("analytics.bestMonth")}:{" "}
                    {formatMonthLabel(report.bestMonth.month, resolvedLang)}
                  </span>
                )}
                {report.heaviestMonth && (
                  <span className="cvh-badge">
                    {t("analytics.heaviestMonth")}:{" "}
                    {formatMonthLabel(report.heaviestMonth.month, resolvedLang)}
                  </span>
                )}
              </div>
            </div>

            <div className="cvh-analytics-bars">
              {report.months.map((pt) => {
                const personalH = Math.round(
                  (pt.personalCents / maxBarCents) * 100
                );
                const thirdH = Math.round(
                  (pt.thirdPartyCents / maxBarCents) * 100
                );
                const shortLabel = formatMonthLabel(pt.month, resolvedLang).slice(
                  0,
                  3
                );
                return (
                  <div key={pt.month} className="cvh-analytics-bar-col">
                    <div className="cvh-analytics-bar-track">
                      <div
                        className="cvh-analytics-bar-third"
                        style={{ height: `${thirdH}%` }}
                      />
                      <div
                        className="cvh-analytics-bar-personal"
                        style={{ height: `${personalH}%` }}
                      />
                    </div>
                    <span className="cvh-analytics-bar-lbl">{shortLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Breakdown 2-Column Grid */}
          <div className="cvh-analytics-grid">
            <div className="cvh-analytics-card">
              <h3>{t("analytics.topCategories")}</h3>
              {report.topCategories.length === 0 ? (
                <p className="cvh-muted">—</p>
              ) : (
                <div className="cvh-analytics-list">
                  {report.topCategories.map((row) => (
                    <div key={row.label} className="cvh-analytics-row">
                      <div className="cvh-analytics-row-head">
                        <span>{row.label}</span>
                        <span className="cvh-money">
                          {fmt(row.amountCents)} ({row.pct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="cvh-mini-track">
                        <div
                          className="cvh-mini-fill is-accent"
                          style={{ width: `${Math.min(100, row.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="cvh-analytics-card">
              <h3>{t("analytics.topCards")}</h3>
              {report.topPaymentMethods.length === 0 ? (
                <p className="cvh-muted">—</p>
              ) : (
                <div className="cvh-analytics-list">
                  {report.topPaymentMethods.map((row) => (
                    <div key={row.label} className="cvh-analytics-row">
                      <div className="cvh-analytics-row-head">
                        <span>{row.label}</span>
                        <span className="cvh-money">
                          {fmt(row.amountCents)} ({row.pct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="cvh-mini-track">
                        <div
                          className="cvh-mini-fill is-positive"
                          style={{ width: `${Math.min(100, row.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Achievements of the year */}
          <div className="cvh-analytics-card">
            <div className="cvh-panel-head">
              <div className="cvh-panel-title-wrap">
                <IconAward size={15} className="cvh-text-positive" />
                <h3>{t("analytics.achievements", { year: selectedYear })}</h3>
              </div>
              {report.achievementsInYear.length > 0 && (
                <span className="cvh-badge is-positive">
                  {report.achievementsInYear.length} ·{" "}
                  {fmt(report.achievementsSpentCents)}
                </span>
              )}
            </div>
            {report.achievementsInYear.length === 0 ? (
              <p className="cvh-muted">
                {t("analytics.noAchievements", { year: selectedYear })}
              </p>
            ) : (
              <div className="cvh-achievements-chips">
                {report.achievementsInYear.map((w) => (
                  <span key={w.path} className="cvh-chip-subtle">
                    <strong>{w.nome}</strong>{" "}
                    {fmt(
                      w.precoPagoCents > 0
                        ? w.precoPagoCents
                        : w.precoEstimadoCents
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="cvh-modal-footer">
            <button
              type="button"
              className="cvh-btn-ghost"
              disabled={busy}
              onClick={onClose}
            >
              {t("common.close")}
            </button>
            <button
              type="button"
              className="cvh-btn mod-cta cvh-btn-with-icon"
              disabled={busy}
              onClick={() => void handleExportMd()}
            >
              <IconFileText size={14} />
              <span>{t("analytics.exportMdBtn")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

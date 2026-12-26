import React, { useMemo, useState } from "react";
import {
  IconEdit,
  IconFileText,
  IconLink,
  IconMinus,
  IconPiggyBank,
  IconPlus,
  IconSparkles,
  IconTrendingUp,
} from "../components/Icons";
import { MoneyValue } from "../components/MoneyValue";
import { computeGoalsView } from "../data/goals";
import { formatCurrency } from "../data/money";
import {
  createTranslator,
  formatMonthLabel,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../i18n";
import type { GoalModalMode } from "../modals/GoalActionModal";
import type {
  GoalStatus,
  MonthKey,
  VaultFinanceSnapshot,
} from "../types";

export interface GoalsTabProps {
  snapshot: VaultFinanceSnapshot;
  month: MonthKey;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  privacyMode: boolean;
  onOpenGoalModal: (mode: GoalModalMode) => void;
  onOpenNote: (path: string) => void;
  onJumpToWishProject: (projectName: string) => void;
}

export const GoalsTab: React.FC<GoalsTabProps> = ({
  snapshot,
  month,
  resolvedLang,
  resolvedCurrency,
  privacyMode,
  onOpenGoalModal,
  onOpenNote,
  onJumpToWishProject,
}) => {
  const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);
  const summary = useMemo(
    () => computeGoalsView(snapshot, month),
    [snapshot, month]
  );

  const [statusFilter, setStatusFilter] = useState<GoalStatus | "all">("all");
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");

  const filtered = useMemo(() => {
    if (statusFilter === "all") return summary.goals;
    return summary.goals.filter((g) => g.goal.status === statusFilter);
  }, [summary.goals, statusFilter]);

  const statusLabel = (s: GoalStatus) =>
    s === "concluida"
      ? t("goals.statusCompleted")
      : s === "pausada"
        ? t("goals.statusPaused")
        : t("goals.statusActive");

  return (
    <div className="cvh-goals">
      {/* Header */}
      <div className="cvh-overview-header-bar">
        <div className="cvh-overview-title-group">
          <h1 className="cvh-page-title">{t("goals.title")}</h1>
        </div>

        <div className="cvh-proj-controls">
          <div className="cvh-segmented" role="tablist">
            {(
              [
                ["all", t("goals.filterAll"), summary.goals.length],
                ["ativa", t("goals.filterActive"), summary.activeCount],
                ["pausada", t("goals.filterPaused"), summary.pausedCount],
                ["concluida", t("goals.filterCompleted"), summary.completedCount],
              ] as const
            )
              .filter(([id, , count]) => id === "all" || id === statusFilter || count > 0)
              .map(([id, label, count]) => (
                <button
                  key={id}
                  type="button"
                  className={`cvh-seg-btn ${statusFilter === id ? "is-active" : ""}`}
                  onClick={() => setStatusFilter(id)}
                >
                  {label} ({count})
                </button>
              ))}
          </div>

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
            className="cvh-btn-sm cvh-btn-with-icon mod-cta"
            onClick={() => onOpenGoalModal({ kind: "create" })}
          >
            <IconPlus size={14} />
            <span>{t("goals.addGoal").replace(/^\+\s*/, "")}</span>
          </button>
        </div>
      </div>

      {/* 4 Full-Width KPIs */}
      <section className="cvh-kpi-grid">
        <article className="cvh-kpi-card cvh-kpi-featured is-positive-accent">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("goals.kpiSaved")}</span>
            <IconPiggyBank size={15} className="cvh-kpi-icon is-positive" />
          </div>
          <div className="cvh-kpi-value is-positive">
            <MoneyValue
              cents={summary.totalSavedCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <div className="cvh-kpi-meter">
            <div className="cvh-mini-track">
              <div
                className="cvh-mini-fill is-positive"
                style={{ width: `${summary.overallProgressPct}%` }}
              />
            </div>
            <span className="cvh-kpi-sub">
              {t("goals.ofTarget", { pct: summary.overallProgressPct.toFixed(1) })}
            </span>
          </div>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("goals.kpiTarget")}</span>
            <IconSparkles size={15} className="cvh-kpi-icon" />
          </div>
          <div className="cvh-kpi-value">
            <MoneyValue
              cents={summary.totalTargetCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {summary.goals.length} {t("shell.goals").toLowerCase()}
          </span>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("goals.kpiMonthly")}</span>
            <IconTrendingUp size={15} className="cvh-kpi-icon is-shared" />
          </div>
          <div className="cvh-kpi-value is-shared">
            <MoneyValue
              cents={summary.totalMonthlyContributionCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">/mês</span>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("goals.kpiActive")}</span>
          </div>
          <div className="cvh-kpi-value">{summary.activeCount}</div>
          <span className="cvh-kpi-sub">
            {summary.completedCount} {t("goals.filterCompleted").toLowerCase()}
          </span>
        </article>
      </section>

      {filtered.length === 0 ? (
        <section className="cvh-panel">
          <div className="cvh-empty-inline">{t("goals.empty")}</div>
        </section>
      ) : viewMode === "cards" ? (
        <div className="cvh-goals-grid">
          {filtered.map((item) => {
            const accent = item.goal.cor || "var(--cvh-positive)";
            return (
              <article
                key={item.goal.path}
                className="cvh-panel cvh-goal-card"
                style={{ "--cvh-group-accent": accent } as React.CSSProperties}
              >
                <div className="cvh-goal-card-head">
                  <div>
                    <div className="cvh-limit-title-row">
                      <span className="cvh-dot" style={{ background: accent }} />
                      <h3>{item.goal.nome}</h3>
                      <span
                        className={`cvh-badge ${
                          item.goal.status === "concluida"
                            ? "is-positive"
                            : item.goal.status === "pausada"
                              ? "is-warning"
                              : ""
                        }`}
                      >
                        {statusLabel(item.goal.status)}
                      </span>
                    </div>
                    {item.goal.instituicao && (
                      <div className="cvh-goal-inst">
                        {item.goal.instituicao}
                        {item.goal.rendimentoAnualPct !== null &&
                          ` · ${item.goal.rendimentoAnualPct}% a.a.`}
                      </div>
                    )}
                  </div>
                  <strong className="cvh-goal-pct" style={{ color: accent }}>
                    {item.progressPct.toFixed(0)}%
                  </strong>
                </div>

                {/* Progress Bar */}
                <div className="cvh-mini-track cvh-limit-track">
                  <div
                    className="cvh-mini-fill"
                    style={{
                      width: `${item.progressPct}%`,
                      background: accent,
                    }}
                  />
                </div>

                <div className="cvh-goal-amounts">
                  <strong className="cvh-goal-current">
                    <MoneyValue
                      cents={item.goal.saldoAtualCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel={t("common.privacyHidden")}
                    />
                  </strong>
                  <span className="cvh-muted">
                    /{" "}
                    <MoneyValue
                      cents={item.goal.metaCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel={t("common.privacyHidden")}
                    />
                  </span>
                </div>

                <div className="cvh-goal-meta-row">
                  <span>
                    {t("goals.monthlyPlan", {
                      value: privacyMode
                        ? t("common.privacyHidden")
                        : formatCurrency(
                            item.goal.aporteMensalCents,
                            resolvedCurrency,
                            resolvedLang
                          ),
                    })}
                  </span>
                  <span className="cvh-muted">
                    {item.monthsToGoal === 0
                      ? t("goals.etaReached")
                      : item.monthsToGoal !== null &&
                          item.estimatedCompletionMonth
                        ? t("goals.etaMonths", {
                            months: item.monthsToGoal,
                            month: formatMonthLabel(
                              item.estimatedCompletionMonth,
                              resolvedLang
                            ),
                          })
                        : t("goals.etaNoPlan")}
                  </span>
                </div>

                {item.goal.projetoVinculado &&
                  item.linkedProjectTotalCents !== null && (
                    <button
                      type="button"
                      className="cvh-goal-project-link"
                      onClick={() =>
                        onJumpToWishProject(item.goal.projetoVinculado ?? "")
                      }
                    >
                      <IconLink size={13} />
                      <span>
                        {t("goals.linkedProject", {
                          name: item.goal.projetoVinculado,
                          count: item.linkedProjectItemsCount,
                          total: privacyMode
                            ? "•••"
                            : formatCurrency(
                                item.linkedProjectTotalCents,
                                resolvedCurrency,
                                resolvedLang
                              ),
                          pct: (item.linkedProjectCoveragePct ?? 0).toFixed(0),
                        })}
                      </span>
                    </button>
                  )}

                <div className="cvh-limit-actions">
                  <button
                    type="button"
                    className="cvh-btn-xs mod-cta cvh-btn-with-icon"
                    onClick={() =>
                      onOpenGoalModal({
                        kind: "contribute",
                        goal: item.goal,
                        initialDirection: "add",
                      })
                    }
                  >
                    <IconPlus size={12} />
                    <span>{t("goals.btnContribute").replace(/^\+\s*/, "")}</span>
                  </button>
                  <button
                    type="button"
                    className="cvh-btn-xs cvh-btn-with-icon"
                    onClick={() =>
                      onOpenGoalModal({
                        kind: "contribute",
                        goal: item.goal,
                        initialDirection: "sub",
                      })
                    }
                  >
                    <IconMinus size={12} />
                    <span>{t("goals.btnWithdraw").replace(/^-\s*/, "")}</span>
                  </button>
                  <button
                    type="button"
                    className="cvh-btn-xs cvh-btn-with-icon"
                    onClick={() =>
                      onOpenGoalModal({ kind: "edit", goal: item.goal })
                    }
                  >
                    <IconEdit size={12} />
                    <span>{t("common.edit")}</span>
                  </button>
                  <button
                    type="button"
                    className="cvh-icon-btn-flat"
                    aria-label={t("overview.openNote")}
                    onClick={() => onOpenNote(item.goal.path)}
                  >
                    <IconFileText size={13} />
                  </button>
                </div>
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
                  <th>{t("quickAdd.name")}</th>
                  <th>{t("goals.statusField")}</th>
                  <th className="cvh-mx-th">{t("goals.currentField")}</th>
                  <th className="cvh-mx-th">{t("goals.metaField")}</th>
                  <th className="cvh-mx-th">{t("goals.monthlyField")}</th>
                  <th className="cvh-mx-th">%</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr
                    key={item.goal.path}
                    className="cvh-mx-group-row"
                    onClick={() =>
                      onOpenGoalModal({
                        kind: "contribute",
                        goal: item.goal,
                        initialDirection: "add",
                      })
                    }
                  >
                    <td>
                      <div className="cvh-mx-group-label">
                        <span
                          className="cvh-dot"
                          style={{
                            background: item.goal.cor || "var(--cvh-positive)",
                          }}
                        />
                        <span>{item.goal.nome}</span>
                      </div>
                    </td>
                    <td>{statusLabel(item.goal.status)}</td>
                    <td className="cvh-mx-cell cvh-text-positive">
                      <MoneyValue
                        cents={item.goal.saldoAtualCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel="•••"
                      />
                    </td>
                    <td className="cvh-mx-cell">
                      <MoneyValue
                        cents={item.goal.metaCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel="•••"
                      />
                    </td>
                    <td className="cvh-mx-cell">
                      <MoneyValue
                        cents={item.goal.aporteMensalCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel="•••"
                      />
                    </td>
                    <td className="cvh-mx-cell">
                      <strong>{item.progressPct.toFixed(1)}%</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="cvh-mx-foot-row is-surplus">
                  <td colSpan={2}>{t("limits.totalRow")}</td>
                  <td className="cvh-mx-cell cvh-text-positive">
                    <MoneyValue
                      cents={summary.totalSavedCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel="•••"
                    />
                  </td>
                  <td className="cvh-mx-cell">
                    <MoneyValue
                      cents={summary.totalTargetCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel="•••"
                    />
                  </td>
                  <td className="cvh-mx-cell">
                    <MoneyValue
                      cents={summary.totalMonthlyContributionCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel="•••"
                    />
                  </td>
                  <td className="cvh-mx-cell">
                    {summary.overallProgressPct.toFixed(1)}%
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

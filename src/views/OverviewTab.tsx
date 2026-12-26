import React, { useCallback, useMemo, useState } from "react";
import { DonutChart } from "../components/charts/DonutChart";
import {
  IconCheck,
  IconChevronDown,
  IconChevronUp,
  IconClock,
  IconCopy,
  IconCreditCard,
  IconEdit,
  IconExternalLink,
  IconSparkles,
  IconUsers,
  IconWallet,
} from "../components/Icons";
import { MoneyValue } from "../components/MoneyValue";
import { fromCents, formatCurrency, toCents } from "../data/money";
import {
  computeMonthlyClose,
  formatThirdPartySummaryText,
  type MonthlyBillGroup,
  type PersonMonthlySummary,
} from "../data/monthlyClose";
import { resolveInstitutionColor } from "../data/themes";
import {
  createTranslator,
  formatMonthLabel,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../i18n";
import type {
  CoinVaultSettings,
  HubTab,
  MonthKey,
  VaultFinanceSnapshot,
} from "../types";

export interface OverviewTabProps {
  snapshot: VaultFinanceSnapshot;
  settings: CoinVaultSettings;
  month: MonthKey;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  privacyMode: boolean;
  resolveImageSrc: (rawPathOrUrl: string | null) => string | null;
  onToggleBillPaid: (billId: string) => Promise<void>;
  onSaveInvoiceAdjustment: (cardName: string, reais: number) => Promise<void>;
  onTogglePersonSettled: (personName: string) => Promise<void>;
  onUpdateSalary: (reais: number) => Promise<void>;
  onMarkReviewed: () => Promise<void>;
  onUpdateAccountBalance: (accountPath: string, reais: number) => Promise<void>;
  onOpenNote: (path: string) => void;
  onSelectEntry: (entry: VaultFinanceSnapshot["entries"][number]) => void;
  onCopyNotice: (message: string) => void;
  onJumpToMonth: (month: MonthKey) => void;
  onNavigateTab: (tab: HubTab) => void;
  onOpenQuickAdd: () => void;
}

type BillFilter = "all" | "pending" | "paid";

const CATEGORY_COLORS = [
  "var(--interactive-accent)",
  "#38bdf8",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
];

export const OverviewTab: React.FC<OverviewTabProps> = ({
  snapshot,
  settings,
  month,
  resolvedLang,
  resolvedCurrency,
  privacyMode,
  resolveImageSrc,
  onToggleBillPaid,
  onSaveInvoiceAdjustment,
  onTogglePersonSettled,
  onUpdateSalary,
  onMarkReviewed,
  onUpdateAccountBalance,
  onOpenNote,
  onSelectEntry,
  onCopyNotice,
  onJumpToMonth,
  onNavigateTab,
}) => {
  const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);
  const monthLabel = useMemo(
    () => formatMonthLabel(month, resolvedLang),
    [month, resolvedLang]
  );

  const summary = useMemo(
    () => computeMonthlyClose(snapshot, month, settings),
    [snapshot, month, settings]
  );

  const [billFilter, setBillFilter] = useState<BillFilter>("all");
  const [expandedBills, setExpandedBills] = useState<Record<string, boolean>>({});
  const [expandedPeople, setExpandedPeople] = useState<Record<string, boolean>>({});
  const [adjDrafts, setAdjDrafts] = useState<Record<string, string>>({});
  const [editingSalary, setEditingSalary] = useState(false);
  const [salaryDraft, setSalaryDraft] = useState("");
  const [editingAccountPath, setEditingAccountPath] = useState<string | null>(
    null
  );
  const [accountDraft, setAccountDraft] = useState("");
  const [copiedPerson, setCopiedPerson] = useState<string | null>(null);

  const filteredBills = useMemo(() => {
    if (billFilter === "pending") return summary.bills.filter((b) => !b.isPaid);
    if (billFilter === "paid") return summary.bills.filter((b) => b.isPaid);
    return summary.bills;
  }, [summary.bills, billFilter]);

  const activeGoals = useMemo(
    () => snapshot.goals.filter((g) => g.status === "ativa"),
    [snapshot.goals]
  );

  const formatItemsCount = useCallback(
    (count: number) =>
      count === 1 ? t("common.itemSingle") : t("common.itemsCount", { count }),
    [t]
  );

  const toggleExpand = useCallback((id: string, currentAdjCents: number) => {
    setExpandedBills((prev) => {
      const nextOpen = !prev[id];
      if (nextOpen) {
        setAdjDrafts((drafts) => ({
          ...drafts,
          [id]:
            currentAdjCents !== 0
              ? String(fromCents(currentAdjCents)).replace(".", ",")
              : "",
        }));
      }
      return { ...prev, [id]: nextOpen };
    });
  }, []);

  const toggleExpandPerson = useCallback((name: string) => {
    setExpandedPeople((prev) => ({ ...prev, [name]: !prev[name] }));
  }, []);

  const handleCopyPerson = useCallback(
    async (person: PersonMonthlySummary) => {
      const text = formatThirdPartySummaryText(
        person,
        monthLabel,
        resolvedCurrency,
        resolvedLang
      );
      try {
        await navigator.clipboard.writeText(text);
        setCopiedPerson(person.name);
        onCopyNotice(t("overview.copiedSummary"));
        window.setTimeout(() => setCopiedPerson(null), 1800);
      } catch {
        onCopyNotice(text);
      }
    },
    [monthLabel, resolvedCurrency, resolvedLang, onCopyNotice, t]
  );

  const startSalaryEdit = useCallback(() => {
    setSalaryDraft(String(fromCents(summary.salaryCents)).replace(".", ","));
    setEditingSalary(true);
  }, [summary.salaryCents]);

  const commitSalary = useCallback(async () => {
    const cents = toCents(salaryDraft);
    await onUpdateSalary(fromCents(cents));
    setEditingSalary(false);
  }, [salaryDraft, onUpdateSalary]);

  const startAccountEdit = useCallback((path: string, cents: number) => {
    setEditingAccountPath(path);
    setAccountDraft(String(fromCents(cents)).replace(".", ","));
  }, []);

  const commitAccountBalance = useCallback(async () => {
    if (!editingAccountPath) return;
    const cents = toCents(accountDraft);
    await onUpdateAccountBalance(editingAccountPath, fromCents(cents));
    setEditingAccountPath(null);
  }, [editingAccountPath, accountDraft, onUpdateAccountBalance]);

  const commitmentBarPct = Math.min(100, Math.max(0, summary.incomeCommitmentPct));
  const paidBillsPct =
    summary.totalBillsCount > 0
      ? Math.round((summary.paidBillsCount / summary.totalBillsCount) * 100)
      : 0;
  const personalSharePct =
    summary.grossExpensesCents > 0
      ? Math.round(
          (summary.personalExpensesCents / summary.grossExpensesCents) * 100
        )
      : 100;

  const renderDueBadge = (bill: MonthlyBillGroup) => {
    if (bill.isPaid) {
      return (
        <span className="cvh-badge is-positive">{t("overview.paidBadge")}</span>
      );
    }
    if (bill.dueDay === null) return null;
    if (bill.dueStatus === "overdue" && bill.daysUntilDue !== null) {
      return (
        <span className="cvh-badge is-danger">
          {t("overview.dueDay", { day: bill.dueDay })} ·{" "}
          {t("overview.overdueDays", { days: Math.abs(bill.daysUntilDue) })}
        </span>
      );
    }
    if (bill.dueStatus === "due_soon" && bill.daysUntilDue !== null) {
      const suffix =
        bill.daysUntilDue === 0
          ? t("overview.dueToday")
          : t("overview.dueInDays", { days: bill.daysUntilDue });
      return (
        <span className="cvh-badge is-warning">
          {t("overview.dueDay", { day: bill.dueDay })} · {suffix}
        </span>
      );
    }
    return (
      <span className="cvh-badge">
        {t("overview.dueDay", { day: bill.dueDay })}
      </span>
    );
  };

  return (
    <div className="cvh-overview">
      {/* Compact Header Strip */}
      <div className="cvh-overview-header-bar">
        <div className="cvh-overview-title-group">
          <h1 className="cvh-page-title">
            {t("overview.title", { month: monthLabel })}
          </h1>
          <span className="cvh-meta-chip">
            <IconClock size={13} />
            {summary.lastReviewDate
              ? t("overview.reviewedOn", { date: summary.lastReviewDate })
              : t("overview.notReviewed")}
          </span>
          <button
            type="button"
            className="cvh-link-btn"
            onClick={() => void onMarkReviewed()}
          >
            {t("overview.markReviewed")}
          </button>
        </div>

        <div className="cvh-hero-actions">
          {editingSalary ? (
            <div className="cvh-inline-editor">
              <span className="cvh-inline-label">
                {t("overview.salaryLabel")}:
              </span>
              <input
                type="text"
                className="cvh-input-inline"
                value={salaryDraft}
                autoFocus
                onChange={(e) => setSalaryDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void commitSalary();
                  if (e.key === "Escape") setEditingSalary(false);
                }}
              />
              <button
                type="button"
                className="cvh-btn-sm mod-cta"
                onClick={() => void commitSalary()}
              >
                {t("common.save")}
              </button>
              <button
                type="button"
                className="cvh-btn-sm"
                onClick={() => setEditingSalary(false)}
              >
                {t("common.cancel")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="cvh-salary-pill"
              onClick={startSalaryEdit}
              aria-label={t("overview.editSalary")}
            >
              <span className="cvh-salary-pill-label">
                {t("overview.salaryLabel")}
              </span>
              <strong className="cvh-salary-pill-val">
                <MoneyValue
                  cents={summary.salaryCents}
                  currency={resolvedCurrency}
                  lang={resolvedLang}
                  privacyMode={privacyMode}
                  hiddenLabel={t("common.privacyHidden")}
                />
              </strong>
              {summary.extraIncomeCents > 0 && (
                <span className="cvh-salary-pill-extra">
                  {privacyMode
                    ? "+ •••"
                    : t("overview.extraIncome", {
                        value: formatCurrency(
                          summary.extraIncomeCents,
                          resolvedCurrency,
                          resolvedLang
                        ),
                      })}
                </span>
              )}
              <IconEdit size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Unified 4-Card Hero Strip (each card embeds its own live context bar) */}
      <section className="cvh-kpi-grid">
        <article
          className={`cvh-kpi-card cvh-kpi-featured ${
            summary.monthlySurplusCents >= 0 ? "is-positive-accent" : "is-danger-accent"
          }`}
        >
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("overview.kpiSurplus")}</span>
            <IconSparkles
              size={15}
              className={`cvh-kpi-icon ${
                summary.monthlySurplusCents >= 0 ? "is-positive" : "is-danger"
              }`}
            />
          </div>
          <div
            className={`cvh-kpi-value ${
              summary.monthlySurplusCents >= 0 ? "is-positive" : "is-danger"
            }`}
          >
            <MoneyValue
              cents={summary.monthlySurplusCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
              showSign
            />
          </div>
          <div className="cvh-kpi-meter">
            <div className="cvh-mini-track">
              <div
                className={`cvh-mini-fill ${
                  commitmentBarPct > 85
                    ? "is-danger"
                    : commitmentBarPct > 65
                      ? "is-warning"
                      : "is-positive"
                }`}
                style={{ width: `${commitmentBarPct}%` }}
              />
            </div>
            <span className="cvh-kpi-sub">
              {t("overview.commitmentPct", {
                pct: summary.incomeCommitmentPct.toFixed(1),
              })}{" "}
              ·{" "}
              {summary.monthlySurplusCents >= 0
                ? t("overview.surplusPositive")
                : t("overview.surplusNegative")}
            </span>
          </div>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("overview.kpiBalance")}</span>
            <IconWallet size={15} className="cvh-kpi-icon is-positive" />
          </div>
          <div className="cvh-kpi-value is-positive">
            <MoneyValue
              cents={summary.totalAccountBalanceCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {t("overview.afterPending", {
              pending: privacyMode
                ? t("common.privacyHidden")
                : formatCurrency(
                    summary.pendingGrossCents,
                    resolvedCurrency,
                    resolvedLang
                  ),
            })}{" "}
            <strong
              className={
                summary.projectedBalanceAfterPendingCents >= 0
                  ? "cvh-text-positive"
                  : "cvh-text-danger"
              }
            >
              <MoneyValue
                cents={summary.projectedBalanceAfterPendingCents}
                currency={resolvedCurrency}
                lang={resolvedLang}
                privacyMode={privacyMode}
                hiddenLabel={t("common.privacyHidden")}
              />
            </strong>
          </span>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("overview.kpiMySpend")}</span>
            <IconCreditCard size={15} className="cvh-kpi-icon" />
          </div>
          <div className="cvh-kpi-value">
            <MoneyValue
              cents={summary.personalExpensesCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <div className="cvh-kpi-meter">
            <div className="cvh-mini-track">
              <div
                className="cvh-mini-fill is-accent"
                style={{ width: `${paidBillsPct}%` }}
              />
            </div>
            <span className="cvh-kpi-sub">
              {t("overview.paidProgress", {
                paid: summary.paidBillsCount,
                total: summary.totalBillsCount,
              })}{" "}
              ·{" "}
              {privacyMode
                ? t("overview.grossTotal", { value: t("common.privacyHidden") })
                : t("overview.grossTotal", {
                    value: formatCurrency(
                      summary.grossExpensesCents,
                      resolvedCurrency,
                      resolvedLang
                    ),
                  })}
            </span>
          </div>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("overview.kpiThirdParty")}</span>
            <IconUsers size={15} className="cvh-kpi-icon is-shared" />
          </div>
          <div className="cvh-kpi-value is-shared">
            <MoneyValue
              cents={summary.thirdPartyTotalCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {summary.peopleBreakdown.length === 0
              ? t("overview.sharedEmpty")
              : `${summary.peopleBreakdown.filter((p) => p.isSettled).length}/${summary.peopleBreakdown.length} ${t("overview.settled").toLowerCase()}`}
            {summary.thirdPartyPendingCents > 0 && (
              <>
                {" · "}
                {t("overview.withReimbursements", {
                  value: privacyMode
                    ? t("common.privacyHidden")
                    : formatCurrency(
                        summary.projectedBalanceWithReimbursementsCents,
                        resolvedCurrency,
                        resolvedLang
                      ),
                })}
              </>
            )}
          </span>
        </article>
      </section>

      {/* Adaptive 3-Column Bento Command Center (3 cols >= 1440px, 2 cols laptop, 1 col mobile) */}
      <div className="cvh-bento-3col">
        {/* Column 1 (Primary): Bills & Categories */}
        <div className="cvh-bento-col">
          <section className="cvh-panel cvh-bills-panel">
            <div className="cvh-panel-head">
              <div className="cvh-panel-title-wrap">
                <h2>{t("overview.billsTitle")}</h2>
                <span className="cvh-pill-muted">
                  {t("overview.paidProgress", {
                    paid: summary.paidBillsCount,
                    total: summary.totalBillsCount,
                  })}
                </span>
              </div>

              <div className="cvh-segmented" role="tablist">
                {(
                  [
                    ["all", t("overview.filterAll"), summary.totalBillsCount],
                    [
                      "pending",
                      t("overview.filterPending"),
                      summary.totalBillsCount - summary.paidBillsCount,
                    ],
                    ["paid", t("overview.filterPaid"), summary.paidBillsCount],
                  ] as const
                ).map(([id, label, count]) => (
                  <button
                    key={id}
                    type="button"
                    className={`cvh-seg-btn ${billFilter === id ? "is-active" : ""}`}
                    onClick={() => setBillFilter(id)}
                  >
                    {label} ({count})
                  </button>
                ))}
              </div>
            </div>

            {filteredBills.length === 0 ? (
              <div className="cvh-empty-inline">{t("overview.noBills")}</div>
            ) : (
              <div className="cvh-bill-list">
                {filteredBills.map((bill) => {
                  const isExpanded = Boolean(expandedBills[bill.id]);
                  const accentStyle =
                    settings.enableDynamicBankTheme && bill.color
                      ? ({ "--cvh-row-accent": bill.color } as React.CSSProperties)
                      : undefined;

                  return (
                    <div
                      key={bill.id}
                      className={`cvh-bill-card ${bill.isPaid ? "is-paid" : ""} ${
                        bill.dueStatus === "overdue" ? "is-overdue" : ""
                      }`}
                      style={accentStyle}
                    >
                      <div className="cvh-bill-row">
                        <button
                          type="button"
                          className={`cvh-check-circle ${bill.isPaid ? "is-checked" : ""}`}
                          onClick={() => void onToggleBillPaid(bill.id)}
                          aria-label={
                            bill.isPaid
                              ? t("overview.markAsPending")
                              : t("overview.markAsPaid")
                          }
                        >
                          {bill.isPaid ? <IconCheck size={14} /> : null}
                        </button>

                        <div
                          className="cvh-bill-info"
                          onClick={() =>
                            toggleExpand(bill.id, bill.adjustmentCents)
                          }
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              toggleExpand(bill.id, bill.adjustmentCents);
                            }
                          }}
                        >
                          <div className="cvh-bill-title-line">
                            <span className="cvh-bill-title">{bill.title}</span>
                            {bill.kind === "card" && (
                              <span className="cvh-chip-subtle">
                                {formatItemsCount(bill.items.length)}
                              </span>
                            )}
                          </div>

                          {bill.thirdPartyCents > 0 && (
                            <div className="cvh-bill-split-line">
                              <span>
                                {t("overview.myShare")}:{" "}
                                <MoneyValue
                                  cents={bill.personalCents}
                                  currency={resolvedCurrency}
                                  lang={resolvedLang}
                                  privacyMode={privacyMode}
                                  hiddenLabel={t("common.privacyHidden")}
                                />
                              </span>
                              <span className="cvh-text-shared">
                                {t("overview.thirdPartyShare")}:{" "}
                                <MoneyValue
                                  cents={bill.thirdPartyCents}
                                  currency={resolvedCurrency}
                                  lang={resolvedLang}
                                  privacyMode={privacyMode}
                                  hiddenLabel={t("common.privacyHidden")}
                                />
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="cvh-bill-due-col">
                          {renderDueBadge(bill)}
                        </div>

                        <div className="cvh-bill-right">
                          <div className="cvh-bill-amount">
                            <MoneyValue
                              cents={bill.grossCents}
                              currency={resolvedCurrency}
                              lang={resolvedLang}
                              privacyMode={privacyMode}
                              hiddenLabel={t("common.privacyHidden")}
                            />
                          </div>
                          <button
                            type="button"
                            className="cvh-icon-btn-flat"
                            onClick={() =>
                              toggleExpand(bill.id, bill.adjustmentCents)
                            }
                            aria-expanded={isExpanded}
                            aria-label={
                              isExpanded
                                ? t("overview.collapseItems")
                                : t("overview.expandItems")
                            }
                          >
                            {isExpanded ? (
                              <IconChevronUp size={15} />
                            ) : (
                              <IconChevronDown size={15} />
                            )}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="cvh-bill-drawer">
                          <div className="cvh-drawer-items">
                            {bill.items.map((item) => {
                              const thumbSrc = resolveImageSrc(item.entry.imagem);
                              const instBadge =
                                item.state.currentInstallment &&
                                item.state.effectiveTotalInstallments
                                  ? `${item.state.currentInstallment}/${item.state.effectiveTotalInstallments}`
                                  : item.entry.subtipo === "hq_manga"
                                    ? "HQ/Mangá"
                                    : item.entry.subtipo === "assinatura"
                                      ? "Assinatura"
                                      : null;

                              return (
                                <div
                                  key={item.entry.path}
                                  className="cvh-drawer-item"
                                >
                                  <div className="cvh-drawer-item-left">
                                    {thumbSrc && (
                                      <img
                                        src={thumbSrc}
                                        alt={item.entry.nome}
                                        className="cvh-mini-thumb"
                                        loading="lazy"
                                      />
                                    )}
                                    <button
                                      type="button"
                                      className="cvh-item-link"
                                      onClick={() => onSelectEntry(item.entry)}
                                    >
                                      {item.entry.nome}
                                    </button>
                                    {instBadge && (
                                      <span className="cvh-chip-subtle">
                                        {instBadge}
                                      </span>
                                    )}
                                    {item.thirdPartyCents > 0 && (
                                      <span className="cvh-chip-shared">
                                        {item.entry.responsavel}
                                      </span>
                                    )}
                                    {item.entry.url && (
                                      <a
                                        href={item.entry.url}
                                        className="cvh-ext-icon"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label={item.entry.loja || item.entry.url}
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <IconExternalLink size={12} />
                                      </a>
                                    )}
                                  </div>
                                  <div className="cvh-drawer-item-val">
                                    <MoneyValue
                                      cents={item.amountCents}
                                      currency={resolvedCurrency}
                                      lang={resolvedLang}
                                      privacyMode={privacyMode}
                                      hiddenLabel={t("common.privacyHidden")}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {bill.kind === "card" && (
                            <div className="cvh-adj-row">
                              <label className="cvh-adj-label">
                                {t("overview.invoiceAdj")}:
                              </label>
                              <div className="cvh-adj-controls">
                                <input
                                  type="text"
                                  className="cvh-input-inline"
                                  placeholder="0,00"
                                  value={adjDrafts[bill.id] ?? ""}
                                  onChange={(e) =>
                                    setAdjDrafts((prev) => ({
                                      ...prev,
                                      [bill.id]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      void onSaveInvoiceAdjustment(
                                        bill.id,
                                        fromCents(toCents(adjDrafts[bill.id] ?? ""))
                                      );
                                    }
                                  }}
                                />
                                <button
                                  type="button"
                                  className="cvh-btn-sm"
                                  onClick={() =>
                                    void onSaveInvoiceAdjustment(
                                      bill.id,
                                      fromCents(toCents(adjDrafts[bill.id] ?? ""))
                                    )
                                  }
                                >
                                  {t("overview.saveAdj")}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {summary.bills.length > 0 && (
              <div className="cvh-bills-footer">
                <span>
                  {t("overview.billsPaidSum")}:{" "}
                  <strong className="cvh-text-positive">
                    <MoneyValue
                      cents={summary.paidGrossCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel={t("common.privacyHidden")}
                    />
                  </strong>
                </span>
                <span>
                  {t("overview.billsPendingSum")}:{" "}
                  <strong>
                    <MoneyValue
                      cents={summary.pendingGrossCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel={t("common.privacyHidden")}
                    />
                  </strong>
                </span>
                <span>
                  {t("overview.billsTotalSum")}:{" "}
                  <strong>
                    <MoneyValue
                      cents={summary.grossExpensesCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel={t("common.privacyHidden")}
                    />
                  </strong>
                </span>
              </div>
            )}
          </section>

          {/* Gastos por Categoria */}
          <section className="cvh-panel">
            <div className="cvh-panel-head">
              <h2>{t("overview.categoriesTitle")}</h2>
            </div>

            {summary.categoryBreakdown.length === 0 ? (
              <div className="cvh-empty-inline">
                {t("overview.categoriesEmpty")}
              </div>
            ) : (
              <div className="cvh-cat-grid">
                {summary.categoryBreakdown.map((cat, idx) => {
                  const color =
                    CATEGORY_COLORS[idx % CATEGORY_COLORS.length] ??
                    "var(--interactive-accent)";
                  return (
                    <div key={cat.category} className="cvh-cat-row">
                      <div className="cvh-cat-top">
                        <span className="cvh-cat-name">
                          <span
                            className="cvh-dot"
                            style={{ background: color }}
                          />
                          {cat.category}
                          <span className="cvh-muted">
                            ({formatItemsCount(cat.count)})
                          </span>
                        </span>
                        <span className="cvh-cat-vals">
                          <strong>
                            <MoneyValue
                              cents={cat.totalCents}
                              currency={resolvedCurrency}
                              lang={resolvedLang}
                              privacyMode={privacyMode}
                              hiddenLabel={t("common.privacyHidden")}
                            />
                          </strong>
                          <span className="cvh-muted">{cat.pct.toFixed(0)}%</span>
                        </span>
                      </div>
                      <div className="cvh-mini-track">
                        <div
                          className="cvh-mini-fill"
                          style={{
                            width: `${Math.min(100, cat.pct)}%`,
                            background: color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Column 2: Meu vs. Terceiros + Próximos Alívios */}
        <div className="cvh-bento-col">
          <section className="cvh-panel">
            <div className="cvh-panel-head">
              <h2>{t("overview.sharedTitle")}</h2>
            </div>

            {summary.grossExpensesCents > 0 && (
              <div className="cvh-shared-chart-row">
                <DonutChart
                  segments={[
                    {
                      label: t("overview.myShare"),
                      value: summary.personalExpensesCents,
                      color: "var(--interactive-accent)",
                    },
                    {
                      label: t("overview.thirdPartyShare"),
                      value: summary.thirdPartyTotalCents,
                      color: "var(--cvh-shared)",
                    },
                  ]}
                  centerLabel={`${personalSharePct}%`}
                  centerSublabel={t("overview.myShare")}
                  size={100}
                  strokeWidth={12}
                />
                <div className="cvh-shared-legend">
                  <div className="cvh-legend-item">
                    <span
                      className="cvh-dot"
                      style={{ background: "var(--interactive-accent)" }}
                    />
                    <span className="cvh-legend-name">
                      {settings.primaryOwner} ({t("overview.myShare")})
                    </span>
                    <strong>
                      <MoneyValue
                        cents={summary.personalExpensesCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel={t("common.privacyHidden")}
                      />
                    </strong>
                  </div>
                  <div className="cvh-legend-item">
                    <span
                      className="cvh-dot"
                      style={{ background: "var(--cvh-shared)" }}
                    />
                    <span className="cvh-legend-name">
                      {t("overview.thirdPartyShare")}
                    </span>
                    <strong className="cvh-text-shared">
                      <MoneyValue
                        cents={summary.thirdPartyTotalCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel={t("common.privacyHidden")}
                      />
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {summary.peopleBreakdown.length === 0 ? (
              <div className="cvh-empty-inline">{t("overview.sharedEmpty")}</div>
            ) : (
              <div className="cvh-people-list">
                {summary.peopleBreakdown.map((person) => {
                  const isOpen = Boolean(expandedPeople[person.name]);
                  return (
                    <div
                      key={person.name}
                      className={`cvh-person-row ${person.isSettled ? "is-settled" : ""}`}
                    >
                      <div
                        className="cvh-person-main cvh-clickable"
                        onClick={() => toggleExpandPerson(person.name)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            toggleExpandPerson(person.name);
                          }
                        }}
                      >
                        <div>
                          <div className="cvh-person-name">{person.name}</div>
                          <div className="cvh-person-sub">
                            {formatItemsCount(person.items.length)}
                          </div>
                        </div>
                        <div className="cvh-person-amount">
                          <MoneyValue
                            cents={person.totalCents}
                            currency={resolvedCurrency}
                            lang={resolvedLang}
                            privacyMode={privacyMode}
                            hiddenLabel={t("common.privacyHidden")}
                          />
                        </div>
                      </div>

                      {isOpen && (
                        <div className="cvh-person-items">
                          {person.items.map((it) => (
                            <div
                              key={`${it.entryPath}-${it.shareCents}`}
                              className="cvh-person-item-line"
                            >
                              <span>
                                {it.entryName}
                                {it.installmentLabel
                                  ? ` (${it.installmentLabel})`
                                  : ""}
                              </span>
                              <MoneyValue
                                cents={it.shareCents}
                                currency={resolvedCurrency}
                                lang={resolvedLang}
                                privacyMode={privacyMode}
                                hiddenLabel={t("common.privacyHidden")}
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="cvh-person-actions">
                        <button
                          type="button"
                          className="cvh-btn-xs cvh-btn-with-icon"
                          onClick={() => void handleCopyPerson(person)}
                        >
                          {copiedPerson === person.name ? (
                            <IconCheck size={12} />
                          ) : (
                            <IconCopy size={12} />
                          )}
                          <span>{t("overview.copySummary")}</span>
                        </button>

                        <button
                          type="button"
                          className={`cvh-btn-xs ${
                            person.isSettled ? "is-positive" : ""
                          }`}
                          onClick={() => void onTogglePersonSettled(person.name)}
                        >
                          {person.isSettled
                            ? `✓ ${t("overview.settled")}`
                            : t("overview.awaiting")}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="cvh-panel">
            <div className="cvh-panel-head">
              <div>
                <h2>{t("overview.reliefsTitle")}</h2>
                <p className="cvh-panel-sub">{t("overview.reliefsSub")}</p>
              </div>
            </div>

            {summary.upcomingReliefs.length === 0 ? (
              <div className="cvh-empty-inline">
                {t("overview.reliefsEmpty")}
              </div>
            ) : (
              <div className="cvh-relief-list">
                {summary.upcomingReliefs.slice(0, 4).map((relief) => (
                  <button
                    key={relief.month}
                    type="button"
                    className="cvh-relief-row"
                    onClick={() => onJumpToMonth(relief.month)}
                  >
                    <div className="cvh-relief-left">
                      <span className="cvh-relief-month">
                        {formatMonthLabel(relief.month, resolvedLang)}
                      </span>
                      <span className="cvh-relief-items">
                        {relief.items.map((i) => i.entryName).join(", ")}
                      </span>
                    </div>
                    <span className="cvh-badge is-positive">
                      {privacyMode
                        ? "- •••"
                        : t("overview.freedPerMonth", {
                            value: formatCurrency(
                              relief.totalFreedCents,
                              resolvedCurrency,
                              resolvedLang
                            ),
                          })}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Column 3 (Ultrawide right rail): Saldos em Conta + Caixinhas Snapshot */}
        <div className="cvh-bento-col cvh-bento-col-rail">
          <section className="cvh-panel">
            <div className="cvh-panel-head">
              <h2>{t("overview.accountsTitle")}</h2>
            </div>

            {snapshot.accounts.filter((a) => a.ativo).length === 0 ? (
              <div className="cvh-empty-inline">
                {t("overview.accountsEmpty")}
              </div>
            ) : (
              <div className="cvh-accounts-list">
                {snapshot.accounts
                  .filter((a) => a.ativo)
                  .map((account) => {
                    const color =
                      resolveInstitutionColor(
                        `${account.nome} ${account.instituicao}`,
                        account.cor
                      ) ?? "var(--interactive-accent)";
                    const isEditing = editingAccountPath === account.path;

                    return (
                      <div key={account.path} className="cvh-account-row">
                        <div className="cvh-account-left">
                          <span
                            className="cvh-dot"
                            style={{ background: color }}
                          />
                          <button
                            type="button"
                            className="cvh-item-link"
                            onClick={() => onOpenNote(account.path)}
                          >
                            {account.nome}
                          </button>
                        </div>

                        {isEditing ? (
                          <div className="cvh-inline-editor">
                            <input
                              type="text"
                              className="cvh-input-inline"
                              value={accountDraft}
                              autoFocus
                              onChange={(e) => setAccountDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  void commitAccountBalance();
                                }
                                if (e.key === "Escape") {
                                  setEditingAccountPath(null);
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="cvh-btn-xs mod-cta"
                              onClick={() => void commitAccountBalance()}
                            >
                              {t("common.save")}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="cvh-account-val-btn"
                            onClick={() =>
                              startAccountEdit(
                                account.path,
                                account.saldoAtualCents
                              )
                            }
                            aria-label={t("overview.editBalance")}
                          >
                            <MoneyValue
                              cents={account.saldoAtualCents}
                              currency={resolvedCurrency}
                              lang={resolvedLang}
                              privacyMode={privacyMode}
                              hiddenLabel={t("common.privacyHidden")}
                            />
                            <IconEdit size={12} />
                          </button>
                        )}
                      </div>
                    );
                  })}

                <div className="cvh-account-total-row">
                  <span>{t("overview.accountsTotal")}</span>
                  <strong className="cvh-text-positive">
                    <MoneyValue
                      cents={summary.totalAccountBalanceCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel={t("common.privacyHidden")}
                    />
                  </strong>
                </div>
              </div>
            )}
          </section>

          <section className="cvh-panel">
            <div className="cvh-panel-head">
              <h2>{t("overview.goalsSnapshotTitle")}</h2>
              <button
                type="button"
                className="cvh-link-btn"
                onClick={() => onNavigateTab("goals")}
              >
                {t("overview.viewAll")}
              </button>
            </div>

            {activeGoals.length === 0 ? (
              <div className="cvh-empty-inline">
                {t("overview.goalsSnapshotEmpty")}
              </div>
            ) : (
              <div className="cvh-goals-mini-list">
                {activeGoals.map((goal) => {
                  const pct =
                    goal.metaCents > 0
                      ? Math.min(
                          100,
                          Math.round((goal.saldoAtualCents / goal.metaCents) * 100)
                        )
                      : 0;
                  const accent = goal.cor || "var(--cvh-positive)";
                  return (
                    <div key={goal.path} className="cvh-goal-mini-card">
                      <div className="cvh-goal-mini-top">
                        <button
                          type="button"
                          className="cvh-item-link"
                          onClick={() => onOpenNote(goal.path)}
                        >
                          {goal.nome}
                        </button>
                        <span className="cvh-goal-mini-pct">{pct}%</span>
                      </div>
                      <div className="cvh-mini-track">
                        <div
                          className="cvh-mini-fill"
                          style={{ width: `${pct}%`, background: accent }}
                        />
                      </div>
                      <div className="cvh-goal-mini-meta">
                        <MoneyValue
                          cents={goal.saldoAtualCents}
                          currency={resolvedCurrency}
                          lang={resolvedLang}
                          privacyMode={privacyMode}
                          hiddenLabel={t("common.privacyHidden")}
                        />
                        <span className="cvh-muted">
                          /{" "}
                          <MoneyValue
                            cents={goal.metaCents}
                            currency={resolvedCurrency}
                            lang={resolvedLang}
                            privacyMode={privacyMode}
                            hiddenLabel={t("common.privacyHidden")}
                          />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from "react";
import { IconCheck, IconCopy, IconTrash, IconX } from "../components/Icons";
import { MoneyValue } from "../components/MoneyValue";
import { isValidMonthKey, suggestInitialBillingMonth } from "../data/dates";
import { formatCurrency, fromCents, toCents } from "../data/money";
import { computeProjectionMatrix } from "../data/projection";
import {
  buildSimulationOverlay,
  formatBillSplitSummaryText,
  simulateBillSplit,
  simulateInstallmentPlan,
  type ActiveSimulationOverlay,
  type SplitParticipantInput,
} from "../data/simulator";
import {
  createTranslator,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../i18n";
import type {
  CoinVaultSettings,
  MonthKey,
  VaultFinanceSnapshot,
} from "../types";
import type { CreateEntryInput } from "../vault/writer";

export interface SimulatorModalProps {
  activeMonth: MonthKey;
  snapshot: VaultFinanceSnapshot;
  settings: CoinVaultSettings;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  privacyMode: boolean;
  existingOverlay: ActiveSimulationOverlay | null;
  onApplyOverlay: (overlay: ActiveSimulationOverlay) => void;
  onCommitEntry: (input: CreateEntryInput) => Promise<void>;
  onSaveDraft: (title: string, markdownBody: string) => Promise<void>;
  onCopyNotice: (message: string) => void;
  onClose: () => void;
}

type SimTab = "installment" | "split";

export const SimulatorModal: React.FC<SimulatorModalProps> = ({
  activeMonth,
  snapshot,
  settings,
  resolvedLang,
  resolvedCurrency,
  privacyMode,
  existingOverlay,
  onApplyOverlay,
  onCommitEntry,
  onSaveDraft,
  onCopyNotice,
  onClose,
}) => {
  const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);
  const [tab, setTab] = useState<SimTab>("installment");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  // Mode 1: Installment & Interest
  const [planName, setPlanName] = useState(existingOverlay?.nome ?? "");
  const [principalStr, setPrincipalStr] = useState(
    existingOverlay
      ? String(fromCents(existingOverlay.result.principalCents)).replace(".", ",")
      : "1200"
  );
  const [installments, setInstallments] = useState(
    existingOverlay ? String(existingOverlay.result.installments) : "6"
  );
  const [interestStr, setInterestStr] = useState(
    existingOverlay
      ? String(existingOverlay.result.monthlyInterestRatePct).replace(".", ",")
      : "0"
  );
  const [cardName, setCardName] = useState(
    existingOverlay?.cardName ?? snapshot.cards[0]?.nome ?? ""
  );
  const [startMonth, setStartMonth] = useState<MonthKey>(() => {
    if (existingOverlay) return existingOverlay.result.startMonth;
    const firstCard = snapshot.cards[0];
    if (firstCard?.diaFechamento) {
      return suggestInitialBillingMonth(new Date(), firstCard.diaFechamento);
    }
    return activeMonth;
  });

  // Mode 2: Bill Splitter (generic default groups)
  const [splitTitle, setSplitTitle] = useState("");
  const [splitPoolStr, setSplitPoolStr] = useState("600");
  const [participants, setParticipants] = useState<
    Array<{ id: string; label: string; weight: string; extraStr: string }>
  >([
    { id: "g1", label: `${settings.primaryOwner} + Grupo A`, weight: "2", extraStr: "0" },
    { id: "g2", label: "Grupo B", weight: "1", extraStr: "0" },
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const planResult = useMemo(() => {
    const rate = Number(interestStr.replace(",", ".")) || 0;
    const validMonth = isValidMonthKey(startMonth) ? startMonth : activeMonth;
    return simulateInstallmentPlan({
      nome: planName || t("sim.tabInstallment"),
      totalPrincipalCents: toCents(principalStr),
      installments: Math.max(1, parseInt(installments, 10) || 1),
      monthlyInterestRatePct: rate,
      startMonth: validMonth,
      cardName,
      owner: settings.primaryOwner,
    });
  }, [
    planName,
    principalStr,
    installments,
    interestStr,
    startMonth,
    activeMonth,
    cardName,
    settings.primaryOwner,
    t,
  ]);

  const previewOverlay = useMemo(
    () => buildSimulationOverlay(planResult),
    [planResult]
  );

  const previewTightestSurplus = useMemo(() => {
    const mx = computeProjectionMatrix(
      snapshot,
      activeMonth,
      settings,
      "rolling",
      "consolidated",
      previewOverlay
    );
    return mx.tightestSurplusMonth?.surplusCents ?? 0;
  }, [snapshot, activeMonth, settings, previewOverlay]);

  const splitResult = useMemo(() => {
    const inputs: SplitParticipantInput[] = participants.map((p) => ({
      id: p.id,
      label: p.label,
      weight: Number(p.weight.replace(",", ".")) || 0,
      fixedExtraCents: toCents(p.extraStr),
    }));
    return simulateBillSplit(toCents(splitPoolStr), inputs);
  }, [splitPoolStr, participants]);

  const handleApplyOverlay = () => {
    onApplyOverlay(previewOverlay);
    onClose();
  };

  const handleCommitPlan = async () => {
    setBusy(true);
    try {
      await onCommitEntry({
        nome: planName.trim() || "Compra Simulada",
        subtipo: "parcelado",
        valorParcelaReais: fromCents(planResult.installmentCents),
        totalParcelas: planResult.installments,
        inicioCobranca: planResult.startMonth,
        periodicidade: "mensal",
        meioPagamento: cardName.trim(),
        diaVencimento: null,
        categoria: "Geral",
        responsavel: settings.primaryOwner,
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlanDraft = async () => {
    setBusy(true);
    try {
      const title = planName.trim() || `Simulação ${planResult.startMonth}`;
      const body = [
        `- **Valor à vista:** ${formatCurrency(planResult.principalCents, resolvedCurrency, resolvedLang)}`,
        `- **Parcelamento:** ${planResult.installments}x de ${formatCurrency(planResult.installmentCents, resolvedCurrency, resolvedLang)}`,
        `- **Juros mensal:** ${planResult.monthlyInterestRatePct}%`,
        `- **Total pago:** ${formatCurrency(planResult.totalPaidCents, resolvedCurrency, resolvedLang)} (Juros: ${formatCurrency(planResult.totalInterestCents, resolvedCurrency, resolvedLang)})`,
        `- **Cartão:** ${planResult.cardName || "-"} · **1ª parcela:** ${planResult.startMonth}`,
      ].join("\n");
      await onSaveDraft(title, body);
    } finally {
      setBusy(false);
    }
  };

  const handleCopySplit = async () => {
    const text = formatBillSplitSummaryText(
      splitTitle,
      splitResult,
      resolvedCurrency,
      resolvedLang
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onCopyNotice(t("sim.splitCopied"));
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      onCopyNotice(text);
    }
  };

  const handleSaveSplitDraft = async () => {
    setBusy(true);
    try {
      const title = splitTitle.trim() || `Rateio ${activeMonth}`;
      const body = formatBillSplitSummaryText(
        title,
        splitResult,
        resolvedCurrency,
        resolvedLang
      );
      await onSaveDraft(title, body);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="cvh-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="cvh-modal cvh-modal-studio"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cvh-sim-modal-title"
      >
        <div className="cvh-modal-head">
          <h2 id="cvh-sim-modal-title">{t("sim.title")}</h2>
          <button
            type="button"
            className="cvh-icon-btn"
            aria-label={t("common.close")}
            onClick={onClose}
          >
            <IconX size={16} />
          </button>
        </div>

        <div className="cvh-modal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "installment"}
            className={`cvh-tab-btn ${tab === "installment" ? "is-active" : ""}`}
            onClick={() => setTab("installment")}
          >
            {t("sim.tabInstallment")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "split"}
            className={`cvh-tab-btn ${tab === "split" ? "is-active" : ""}`}
            onClick={() => setTab("split")}
          >
            {t("sim.tabSplit")}
          </button>
        </div>

        {tab === "installment" ? (
          <div className="cvh-modal-body">
            <div className="cvh-form-grid">
              <div className="cvh-field cvh-span-2">
                <label>{t("sim.planName")}</label>
                <input
                  type="text"
                  className="cvh-field-input"
                  placeholder={t("sim.planNamePlaceholder")}
                  value={planName}
                  autoFocus
                  onChange={(e) => setPlanName(e.target.value)}
                />
              </div>

              <div className="cvh-field">
                <label>{t("sim.principal")}</label>
                <input
                  type="text"
                  className="cvh-field-input cvh-money"
                  value={principalStr}
                  onChange={(e) => setPrincipalStr(e.target.value)}
                />
              </div>

              <div className="cvh-field">
                <label>{t("sim.installments")}</label>
                <input
                  type="number"
                  min={1}
                  max={48}
                  className="cvh-field-input"
                  value={installments}
                  onChange={(e) => setInstallments(e.target.value)}
                />
              </div>

              <div className="cvh-field">
                <label>{t("sim.interestPct")}</label>
                <input
                  type="text"
                  className="cvh-field-input cvh-money"
                  value={interestStr}
                  onChange={(e) => setInterestStr(e.target.value)}
                />
                <div className="cvh-rate-presets">
                  {["0", "1,99", "2,99", "4,99"].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      className="cvh-btn-xs"
                      onClick={() => setInterestStr(rate)}
                    >
                      {rate === "0" ? t("sim.interestZero") : `${rate}%`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cvh-field">
                <label>{t("quickAdd.paymentMethod")}</label>
                <input
                  type="text"
                  list="cvh-sim-cards"
                  className="cvh-field-input"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                />
                <datalist id="cvh-sim-cards">
                  {snapshot.cards.map((c) => (
                    <option key={c.path} value={c.nome} />
                  ))}
                </datalist>
              </div>

              <div className="cvh-field cvh-span-2">
                <label>{t("quickAdd.startMonth")}</label>
                <input
                  type="month"
                  className="cvh-field-input"
                  value={startMonth}
                  onChange={(e) => setStartMonth(e.target.value as MonthKey)}
                />
              </div>
            </div>

            {/* Live Result KPI Strip */}
            <div className="cvh-studio-kpis">
              <div className="cvh-studio-kpi">
                <span className="cvh-kpi-label">{t("sim.resultInstallment")}</span>
                <strong className="cvh-studio-kpi-val">
                  <MoneyValue
                    cents={planResult.installmentCents}
                    currency={resolvedCurrency}
                    lang={resolvedLang}
                    privacyMode={privacyMode}
                    hiddenLabel="•••"
                  />
                </strong>
              </div>
              <div className="cvh-studio-kpi">
                <span className="cvh-kpi-label">{t("sim.resultTotal")}</span>
                <strong className="cvh-studio-kpi-val">
                  <MoneyValue
                    cents={planResult.totalPaidCents}
                    currency={resolvedCurrency}
                    lang={resolvedLang}
                    privacyMode={privacyMode}
                    hiddenLabel="•••"
                  />
                </strong>
              </div>
              <div className="cvh-studio-kpi">
                <span className="cvh-kpi-label">{t("sim.resultInterest")}</span>
                <strong
                  className={`cvh-studio-kpi-val ${
                    planResult.totalInterestCents > 0 ? "cvh-text-danger" : "cvh-text-positive"
                  }`}
                >
                  <MoneyValue
                    cents={planResult.totalInterestCents}
                    currency={resolvedCurrency}
                    lang={resolvedLang}
                    privacyMode={privacyMode}
                    hiddenLabel="•••"
                  />
                </strong>
              </div>
              <div className="cvh-studio-kpi">
                <span className="cvh-kpi-label">{t("sim.resultTightest")}</span>
                <strong
                  className={`cvh-studio-kpi-val ${
                    previewTightestSurplus >= 0 ? "cvh-text-positive" : "cvh-text-danger"
                  }`}
                >
                  <MoneyValue
                    cents={previewTightestSurplus}
                    currency={resolvedCurrency}
                    lang={resolvedLang}
                    privacyMode={privacyMode}
                    hiddenLabel="•••"
                    showSign
                  />
                </strong>
              </div>
            </div>

            <div className="cvh-studio-actions">
              <button
                type="button"
                className="cvh-btn-ghost"
                disabled={busy}
                onClick={() => void handleSavePlanDraft()}
              >
                {t("sim.saveDraft")}
              </button>
              <div className="cvh-btn-group">
                <button
                  type="button"
                  className="cvh-btn"
                  disabled={busy}
                  onClick={() => void handleCommitPlan()}
                >
                  {t("sim.commitEntry")}
                </button>
                <button
                  type="button"
                  className="cvh-btn mod-cta"
                  disabled={busy}
                  onClick={handleApplyOverlay}
                >
                  {t("sim.applyOverlay")}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="cvh-modal-body">
            <div className="cvh-form-grid">
              <div className="cvh-field">
                <label>{t("sim.splitTitle")}</label>
                <input
                  type="text"
                  className="cvh-field-input"
                  placeholder={t("sim.splitTitlePlaceholder")}
                  value={splitTitle}
                  onChange={(e) => setSplitTitle(e.target.value)}
                />
              </div>
              <div className="cvh-field">
                <label>{t("sim.splitPool")}</label>
                <input
                  type="text"
                  className="cvh-field-input cvh-money"
                  value={splitPoolStr}
                  onChange={(e) => setSplitPoolStr(e.target.value)}
                />
              </div>
            </div>

            <div className="cvh-split-editor">
              <div className="cvh-split-head-row">
                <span>{t("sim.splitNameCol")}</span>
                <span>{t("sim.splitWeightCol")}</span>
                <span>{t("sim.splitExtraCol")}</span>
                <span />
              </div>
              {participants.map((p) => (
                <div key={p.id} className="cvh-split-input-row">
                  <input
                    type="text"
                    className="cvh-field-input"
                    value={p.label}
                    onChange={(e) =>
                      setParticipants((prev) =>
                        prev.map((x) =>
                          x.id === p.id ? { ...x, label: e.target.value } : x
                        )
                      )
                    }
                  />
                  <input
                    type="text"
                    className="cvh-field-input cvh-money"
                    value={p.weight}
                    onChange={(e) =>
                      setParticipants((prev) =>
                        prev.map((x) =>
                          x.id === p.id ? { ...x, weight: e.target.value } : x
                        )
                      )
                    }
                  />
                  <input
                    type="text"
                    className="cvh-field-input cvh-money"
                    value={p.extraStr}
                    onChange={(e) =>
                      setParticipants((prev) =>
                        prev.map((x) =>
                          x.id === p.id ? { ...x, extraStr: e.target.value } : x
                        )
                      )
                    }
                  />
                  <button
                    type="button"
                    className="cvh-icon-btn-flat"
                    disabled={participants.length <= 1}
                    aria-label={t("detail.delete")}
                    onClick={() =>
                      setParticipants((prev) => prev.filter((x) => x.id !== p.id))
                    }
                  >
                    <IconTrash size={14} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="cvh-link-btn"
                onClick={() =>
                  setParticipants((prev) => [
                    ...prev,
                    {
                      id: `g${Date.now()}`,
                      label: `Grupo ${prev.length + 1}`,
                      weight: "1",
                      extraStr: "0",
                    },
                  ])
                }
              >
                {t("sim.splitAddGroup")}
              </button>
            </div>

            <div className="cvh-split-results">
              {splitResult.participants.map((res) => (
                <div key={res.id} className="cvh-split-res-row">
                  <div>
                    <strong>{res.label}</strong>
                    <span className="cvh-muted">
                      {" "}
                      · {res.pctOfGrandTotal.toFixed(1)}%
                    </span>
                  </div>
                  <strong className="cvh-text-shared">
                    <MoneyValue
                      cents={res.totalCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel="•••"
                    />
                  </strong>
                </div>
              ))}
              <div className="cvh-split-res-total">
                <span>{t("sim.splitGrandTotal")}</span>
                <strong>
                  <MoneyValue
                    cents={splitResult.grandTotalCents}
                    currency={resolvedCurrency}
                    lang={resolvedLang}
                    privacyMode={privacyMode}
                    hiddenLabel="•••"
                  />
                </strong>
              </div>
            </div>

            <div className="cvh-studio-actions">
              <button
                type="button"
                className="cvh-btn-ghost"
                disabled={busy}
                onClick={() => void handleSaveSplitDraft()}
              >
                {t("sim.saveDraft")}
              </button>
              <button
                type="button"
                className="cvh-btn mod-cta cvh-btn-with-icon"
                onClick={() => void handleCopySplit()}
              >
                {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                <span>{t("overview.copySummary")}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

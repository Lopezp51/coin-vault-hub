import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  IconEdit,
  IconExternalLink,
  IconFastForward,
  IconFileText,
  IconPause,
  IconPlay,
  IconTrash,
  IconUpload,
  IconX,
} from "../components/Icons";
import { MoneyValue } from "../components/MoneyValue";
import { isValidMonthKey } from "../data/dates";
import { getEntryMonthState } from "../data/installments";
import {
  buildLoanPrepaymentSchedule,
  calibrateMonthlyRateFromQuotes,
  simulatePrepayBatch,
} from "../data/loans";
import { formatCurrency, fromCents, toCents } from "../data/money";
import { resolveInstitutionColor } from "../data/themes";
import {
  createTranslator,
  formatMonthLabel,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../i18n";
import type {
  CoinVaultSettings,
  EntryNote,
  LoanPrepaymentMode,
  MonthKey,
  RecurrenceFrequency,
  VaultFinanceSnapshot,
} from "../types";
import type { UpdateEntryPatch } from "../vault/writer";

export interface EntryDetailModalProps {
  entry: EntryNote;
  activeMonth: MonthKey;
  snapshot: VaultFinanceSnapshot;
  settings: CoinVaultSettings;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  privacyMode: boolean;
  resolveImageSrc: (rawPathOrUrl: string | null) => string | null;
  onSaveProductImage: (filename: string, data: ArrayBuffer) => Promise<string>;
  onUpdateEntry: (path: string, patch: UpdateEntryPatch) => Promise<void>;
  onPrepayEntry: (
    path: string,
    newTotalPrepaid: number,
    options?: { newPaidFront?: number; newMonthlyRatePct?: number | null }
  ) => Promise<void>;
  onToggleActive: (path: string, nextActive: boolean) => Promise<void>;
  onDeleteEntry: (path: string) => Promise<void>;
  onOpenNote: (path: string) => void;
  onClose: () => void;
}

export const EntryDetailModal: React.FC<EntryDetailModalProps> = ({
  entry,
  activeMonth,
  snapshot,
  settings,
  resolvedLang,
  resolvedCurrency,
  privacyMode,
  resolveImageSrc,
  onSaveProductImage,
  onUpdateEntry,
  onPrepayEntry,
  onToggleActive,
  onDeleteEntry,
  onOpenNote,
  onClose,
}) => {
  const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);
  const state = useMemo(
    () => getEntryMonthState(entry, activeMonth),
    [entry, activeMonth]
  );

  const [isEditing, setIsEditing] = useState(false);
  const [showPrepay, setShowPrepay] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Edit drafts
  const [nome, setNome] = useState(entry.nome);
  const [valorStr, setValorStr] = useState(
    String(fromCents(entry.valorParcelaCents)).replace(".", ",")
  );
  const [totalParcelas, setTotalParcelas] = useState(String(entry.totalParcelas));
  const [inicioCobranca, setInicioCobranca] = useState<MonthKey>(
    entry.inicioCobranca
  );
  const [parcelasAntecipadas, setParcelasAntecipadas] = useState(
    String(entry.parcelasAntecipadas)
  );
  const [parcelasPagas, setParcelasPagas] = useState(
    String(entry.parcelasPagas)
  );
  const [periodicidade, setPeriodicidade] = useState<RecurrenceFrequency>(
    entry.periodicidade
  );
  const [meioPagamento, setMeioPagamento] = useState(entry.meioPagamento);
  const [diaVencimento, setDiaVencimento] = useState(
    entry.diaVencimento !== null ? String(entry.diaVencimento) : ""
  );
  const [taxaJurosStr, setTaxaJurosStr] = useState(
    entry.taxaJurosMensal !== null ? String(entry.taxaJurosMensal).replace(".", ",") : ""
  );
  const [modoAntecipacao, setModoAntecipacao] = useState<LoanPrepaymentMode>(
    entry.modoAntecipacao
  );
  const [descontadoEmFolha, setDescontadoEmFolha] = useState(
    entry.descontadoEmFolha
  );
  const [diaUtilAnterior, setDiaUtilAnterior] = useState(
    entry.diaUtilAnterior
  );
  const [categoria, setCategoria] = useState(entry.categoria);
  const [editora, setEditora] = useState(entry.editora ?? "");
  const [responsavel, setResponsavel] = useState(entry.responsavel);
  const [loja, setLoja] = useState(entry.loja ?? "");
  const [url, setUrl] = useState(entry.url ?? "");
  const [imagem, setImagem] = useState(entry.imagem ?? "");
  const [ativo, setAtivo] = useState(entry.ativo);

  // Loan Prepayment Simulator state
  const [simRateStr, setSimRateStr] = useState(
    entry.taxaJurosMensal !== null ? String(entry.taxaJurosMensal).replace(".", ",") : ""
  );
  const [simDirection, setSimDirection] = useState<"front" | "back">(
    entry.modoAntecipacao === "ultimas" ? "back" : "back"
  );
  const [simQty, setSimQty] = useState("1");
  const [showCalibrator, setShowCalibrator] = useState(false);
  const [calEarlier, setCalEarlier] = useState("");
  const [calLater, setCalLater] = useState("");
  const [calGap, setCalGap] = useState("1");
  const [calMessage, setCalMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (lightboxOpen) setLightboxOpen(false);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen, onClose]);

  const cardAccent = useMemo(() => {
    if (!settings.enableDynamicBankTheme) return null;
    const matched = snapshot.cards.find(
      (c) => c.nome.toLowerCase() === entry.meioPagamento.toLowerCase()
    );
    return resolveInstitutionColor(
      matched ? `${matched.nome} ${matched.instituicao}` : entry.meioPagamento,
      matched?.cor ?? null
    );
  }, [settings.enableDynamicBankTheme, snapshot.cards, entry.meioPagamento]);

  const imageSrc = useMemo(
    () => resolveImageSrc(isEditing ? imagem.trim() || null : entry.imagem),
    [isEditing, imagem, entry.imagem, resolveImageSrc]
  );

  const knownPeople = useMemo(() => {
    const set = new Set<string>([
      settings.primaryOwner,
      ...settings.knownPeople,
      ...snapshot.entries.map((e) => e.responsavel).filter(Boolean),
    ]);
    return [...set].filter(Boolean);
  }, [settings.primaryOwner, settings.knownPeople, snapshot.entries]);

  const handleImageFile = useCallback(
    async (file: File) => {
      const buffer = await file.arrayBuffer();
      const ext = file.name.includes(".")
        ? file.name.slice(file.name.lastIndexOf("."))
        : ".png";
      const base = nome.trim() || entry.nome || "produto";
      const savedPath = await onSaveProductImage(`${base}${ext}`, buffer);
      setImagem(savedPath);
    },
    [nome, entry.nome, onSaveProductImage]
  );

  const handlePaste = useCallback(
    async (e: React.ClipboardEvent) => {
      if (!isEditing) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          e.preventDefault();
          const file = item.getAsFile();
          if (file) await handleImageFile(file);
          return;
        }
      }
    },
    [isEditing, handleImageFile]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;
    setBusy(true);
    try {
      const parsedRate = taxaJurosStr.trim()
        ? Number(taxaJurosStr.trim().replace(",", "."))
        : null;
      await onUpdateEntry(entry.path, {
        nome: nome.trim(),
        valorParcelaReais: fromCents(toCents(valorStr)),
        totalParcelas: Math.max(0, parseInt(totalParcelas, 10) || 0),
        inicioCobranca: isValidMonthKey(inicioCobranca)
          ? inicioCobranca
          : entry.inicioCobranca,
        parcelasAntecipadas: Math.max(0, parseInt(parcelasAntecipadas, 10) || 0),
        parcelasPagas: Math.max(0, parseInt(parcelasPagas, 10) || 0),
        periodicidade,
        meioPagamento: meioPagamento.trim(),
        diaVencimento: diaVencimento ? parseInt(diaVencimento, 10) || null : null,
        taxaJurosMensal:
          parsedRate !== null && Number.isFinite(parsedRate) && parsedRate > 0
            ? parsedRate
            : null,
        modoAntecipacao,
        descontadoEmFolha,
        diaUtilAnterior,
        categoria: categoria.trim() || "Geral",
        editora: editora.trim() || null,
        responsavel: responsavel.trim() || settings.primaryOwner,
        loja: loja.trim() || null,
        url: url.trim() || null,
        imagem: imagem.trim() || null,
        ativo,
      });
      setIsEditing(false);
    } finally {
      setBusy(false);
    }
  };

  const applyPrepay = async (newTotalPrepaid: number) => {
    setBusy(true);
    try {
      await onPrepayEntry(entry.path, newTotalPrepaid);
      setParcelasAntecipadas(String(newTotalPrepaid));
      setShowPrepay(false);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async () => {
    setBusy(true);
    try {
      await onToggleActive(entry.path, !entry.ativo);
      setAtivo(!entry.ativo);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await onDeleteEntry(entry.path);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const hasInstallments = entry.totalParcelas > 0;
  const isLoan = entry.subtipo === "emprestimo";
  const maxPrepayToPayOff =
    hasInstallments && state.currentInstallment
      ? Math.max(
          entry.parcelasAntecipadas,
          entry.totalParcelas - state.currentInstallment + 1
        )
      : entry.totalParcelas;

  const simRateNum = useMemo(() => {
    const n = Number(simRateStr.trim().replace(",", "."));
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }, [simRateStr]);

  const loanSchedule = useMemo(() => {
    if (!isLoan || !hasInstallments) return null;
    return buildLoanPrepaymentSchedule(entry, new Date(), simRateNum);
  }, [isLoan, hasInstallments, entry, simRateNum]);

  const effectiveSimDirection: "front" | "back" =
    entry.modoAntecipacao === "ultimas" ? "back" : simDirection;

  const loanBatch = useMemo(() => {
    if (!loanSchedule) return null;
    const qty = Math.max(1, parseInt(simQty, 10) || 1);
    return simulatePrepayBatch(loanSchedule, effectiveSimDirection, qty);
  }, [loanSchedule, effectiveSimDirection, simQty]);

  const handleCalibrateRate = () => {
    const earlierCents = toCents(calEarlier);
    const laterCents = toCents(calLater);
    const gap = parseInt(calGap, 10) || 0;
    const rate = calibrateMonthlyRateFromQuotes(earlierCents, laterCents, gap);
    if (rate === null) {
      setCalMessage(t("loan.calibrateInvalid"));
      return;
    }
    const formatted = String(rate).replace(".", ",");
    setSimRateStr(formatted);
    setTaxaJurosStr(formatted);
    setCalMessage(t("loan.calibrateSuccess", { rate: rate.toFixed(2) }));
  };

  const applyLoanPrepay = async () => {
    if (!loanBatch || loanBatch.count === 0) return;
    setBusy(true);
    try {
      const nextBack =
        loanBatch.direction === "back"
          ? Math.min(entry.totalParcelas, entry.parcelasAntecipadas + loanBatch.count)
          : entry.parcelasAntecipadas;
      const nextFront =
        loanBatch.direction === "front"
          ? entry.parcelasPagas + loanBatch.count
          : entry.parcelasPagas;
      await onPrepayEntry(entry.path, nextBack, {
        newPaidFront: nextFront,
        newMonthlyRatePct: simRateNum > 0 ? simRateNum : entry.taxaJurosMensal,
      });
      setParcelasAntecipadas(String(nextBack));
      setParcelasPagas(String(nextFront));
      setShowPrepay(false);
    } finally {
      setBusy(false);
    }
  };

  const previewQuotes = useMemo(() => {
    if (!loanSchedule) return [];
    const open = loanSchedule.openInstallments;
    if (open.length <= 6) return open;
    return [...open.slice(0, 3), ...open.slice(-3)];
  }, [loanSchedule]);

  return (
    <>
      <div
        className="cvh-modal-backdrop"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        onPaste={(e) => void handlePaste(e)}
      >
        <div
          className="cvh-modal cvh-modal-studio"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cvh-entry-modal-title"
          style={
            cardAccent
              ? ({ "--cvh-modal-accent": cardAccent } as React.CSSProperties)
              : undefined
          }
        >
          <div className="cvh-modal-head cvh-studio-head">
            <div className="cvh-studio-title-wrap">
              {imageSrc && !isEditing && (
                <button
                  type="button"
                  className="cvh-studio-thumb-btn"
                  aria-label={t("detail.clickZoom")}
                  onClick={() => setLightboxOpen(true)}
                >
                  <img src={imageSrc} alt={entry.nome} />
                </button>
              )}
              <div>
                <h2 id="cvh-entry-modal-title">{entry.nome}</h2>
                <div className="cvh-studio-badges">
                  <span className="cvh-chip-subtle">{entry.categoria}</span>
                  {entry.meioPagamento && (
                    <span className="cvh-chip-subtle">{entry.meioPagamento}</span>
                  )}
                  <span
                    className={
                      entry.responsavel.toLowerCase() !==
                      settings.primaryOwner.toLowerCase()
                        ? "cvh-chip-shared"
                        : "cvh-chip-subtle"
                    }
                  >
                    {entry.responsavel}
                  </span>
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
                  {!entry.ativo && (
                    <span className="cvh-badge is-warning">
                      {t("expenses.pausedBadge")}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="cvh-icon-btn"
              onClick={onClose}
              aria-label={t("common.close")}
            >
              <IconX size={16} />
            </button>
          </div>

          {!isEditing ? (
            <div className="cvh-modal-body">
              {/* Studio Read-Only KPI Strip */}
              <div className="cvh-studio-kpis">
                <div className="cvh-studio-kpi">
                  <span className="cvh-kpi-label">{t("detail.installment")}</span>
                  <strong className="cvh-studio-kpi-val">
                    <MoneyValue
                      cents={entry.valorParcelaCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel={t("common.privacyHidden")}
                    />
                  </strong>
                </div>

                <div className="cvh-studio-kpi">
                  <span className="cvh-kpi-label">{t("detail.progress")}</span>
                  <strong className="cvh-studio-kpi-val">
                    {hasInstallments
                      ? state.currentInstallment && state.effectiveTotalInstallments
                        ? `${state.currentInstallment}/${state.effectiveTotalInstallments}`
                        : `${entry.totalParcelas - entry.parcelasAntecipadas}/${entry.totalParcelas}`
                      : entry.periodicidade}
                  </strong>
                </div>

                <div className="cvh-studio-kpi">
                  <span className="cvh-kpi-label">{t("detail.remaining")}</span>
                  <strong className="cvh-studio-kpi-val">
                    {hasInstallments ? (
                      <MoneyValue
                        cents={state.remainingTotalCentsFromMonth}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel={t("common.privacyHidden")}
                      />
                    ) : (
                      t("detail.continuous")
                    )}
                  </strong>
                </div>

                <div className="cvh-studio-kpi">
                  <span className="cvh-kpi-label">{t("detail.endMonth")}</span>
                  <strong className="cvh-studio-kpi-val">
                    {state.endMonth
                      ? formatMonthLabel(state.endMonth, resolvedLang)
                      : t("detail.continuous")}
                  </strong>
                </div>
              </div>

              {/* Extra Metadata (only show filled fields — clean studio style) */}
              {(entry.loja || entry.url || entry.editora || entry.parcelasAntecipadas > 0) && (
                <div className="cvh-studio-meta-box">
                  {entry.editora && (
                    <div className="cvh-studio-meta-item">
                      <span className="cvh-muted">{t("quickAdd.publisher")}:</span>
                      <strong>{entry.editora}</strong>
                    </div>
                  )}
                  {entry.loja && (
                    <div className="cvh-studio-meta-item">
                      <span className="cvh-muted">{t("quickAdd.store")}:</span>
                      <strong>{entry.loja}</strong>
                    </div>
                  )}
                  {entry.parcelasAntecipadas > 0 && (
                    <div className="cvh-studio-meta-item">
                      <span className="cvh-muted">{t("detail.prepayTitle")}:</span>
                      <strong className="cvh-text-positive">
                        {entry.parcelasAntecipadas}
                      </strong>
                    </div>
                  )}
                  {entry.url && (
                    <div className="cvh-studio-meta-item">
                      <a
                        href={entry.url}
                        className="cvh-studio-ext-link"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <IconExternalLink size={13} />
                        <span>{t("detail.openLink")}</span>
                      </a>
                    </div>
                  )}
                </div>
              )}

              {/* Prepay Installments / Loan Discount Simulator Box */}
              {showPrepay && hasInstallments && (
                isLoan && loanSchedule && entry.modoAntecipacao !== "nenhum" ? (
                  <div className="cvh-confirm-card cvh-loan-sim-box">
                    <div className="cvh-panel-head">
                      <strong>{t("loan.simTitle")}</strong>
                      <button
                        type="button"
                        className="cvh-link-btn"
                        onClick={() => setShowCalibrator((v) => !v)}
                      >
                        {t("loan.calibrateBtn")}
                      </button>
                    </div>

                    <div className="cvh-form-grid">
                      <div className="cvh-field">
                        <label>{t("loan.interestRateLabel")}</label>
                        <input
                          type="text"
                          className="cvh-field-input cvh-money"
                          value={simRateStr}
                          placeholder="0,00"
                          onChange={(e) => setSimRateStr(e.target.value)}
                        />
                      </div>

                      <div className="cvh-field">
                        <label>{t("loan.qtyLabel")}</label>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, loanSchedule.openInstallments.length)}
                          className="cvh-field-input"
                          value={simQty}
                          onChange={(e) => setSimQty(e.target.value)}
                        />
                      </div>

                      {entry.modoAntecipacao === "qualquer" && (
                        <div className="cvh-field cvh-span-2">
                          <div className="cvh-segmented">
                            <button
                              type="button"
                              className={`cvh-seg-btn ${
                                effectiveSimDirection === "front" ? "is-active" : ""
                              }`}
                              onClick={() => setSimDirection("front")}
                            >
                              {t("loan.directionFront")}
                            </button>
                            <button
                              type="button"
                              className={`cvh-seg-btn ${
                                effectiveSimDirection === "back" ? "is-active" : ""
                              }`}
                              onClick={() => setSimDirection("back")}
                            >
                              {t("loan.directionBack")}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {showCalibrator && (
                      <div className="cvh-loan-calibrator">
                        <div className="cvh-form-grid">
                          <div className="cvh-field">
                            <label>{t("loan.calibrateEarlier")}</label>
                            <input
                              type="text"
                              className="cvh-field-input cvh-money"
                              placeholder="249,21"
                              value={calEarlier}
                              onChange={(e) => setCalEarlier(e.target.value)}
                            />
                          </div>
                          <div className="cvh-field">
                            <label>{t("loan.calibrateLater")}</label>
                            <input
                              type="text"
                              className="cvh-field-input cvh-money"
                              placeholder="37,48"
                              value={calLater}
                              onChange={(e) => setCalLater(e.target.value)}
                            />
                          </div>
                          <div className="cvh-field">
                            <label>{t("loan.calibrateGap")}</label>
                            <input
                              type="number"
                              min={1}
                              max={120}
                              className="cvh-field-input"
                              value={calGap}
                              onChange={(e) => setCalGap(e.target.value)}
                            />
                          </div>
                          <div className="cvh-field cvh-checkbox-field">
                            <button
                              type="button"
                              className="cvh-btn-sm mod-cta"
                              onClick={handleCalibrateRate}
                            >
                              {t("loan.calibrateApply")}
                            </button>
                          </div>
                        </div>
                        {calMessage && (
                          <div className="cvh-field-hint">{calMessage}</div>
                        )}
                      </div>
                    )}

                    {loanBatch && loanBatch.count > 0 && (
                      <div className="cvh-loan-sim-result">
                        <div>
                          <span className="cvh-muted">{t("loan.payToday")}</span>
                          <strong className="cvh-text-positive cvh-money">
                            {privacyMode
                              ? t("common.privacyHidden")
                              : formatCurrency(
                                  loanBatch.discountedTotalCents,
                                  resolvedCurrency,
                                  resolvedLang
                                )}
                          </strong>
                        </div>
                        <div>
                          <span className="cvh-muted">{t("loan.nominalTotal")}</span>
                          <strong className="cvh-money">
                            {privacyMode
                              ? t("common.privacyHidden")
                              : formatCurrency(
                                  loanBatch.nominalTotalCents,
                                  resolvedCurrency,
                                  resolvedLang
                                )}
                          </strong>
                        </div>
                        <div>
                          <span className="cvh-muted">{t("loan.savingsTotal")}</span>
                          <strong className="cvh-text-positive cvh-money">
                            {privacyMode
                              ? t("common.privacyHidden")
                              : `${formatCurrency(
                                  loanBatch.savingsCents,
                                  resolvedCurrency,
                                  resolvedLang
                                )} (${loanBatch.savingsPct.toFixed(1)}%)`}
                          </strong>
                        </div>
                      </div>
                    )}

                    {previewQuotes.length > 0 && (
                      <div className="cvh-loan-schedule-wrap">
                        <div className="cvh-muted cvh-loan-schedule-title">
                          {t("loan.schedulePreview")}
                        </div>
                        <table className="cvh-compact-table">
                          <thead>
                            <tr>
                              <th>{t("loan.colInst")}</th>
                              <th>{t("loan.colDue")}</th>
                              <th>{t("loan.colFull")}</th>
                              <th>{t("loan.colToday")}</th>
                              <th>{t("loan.colDiscount")}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {previewQuotes.map((q) => (
                              <tr key={q.installmentNumber}>
                                <td>#{q.installmentNumber}</td>
                                <td>{q.dueDateIso}</td>
                                <td className="cvh-money">
                                  {privacyMode
                                    ? t("common.privacyHidden")
                                    : formatCurrency(
                                        q.nominalCents,
                                        resolvedCurrency,
                                        resolvedLang
                                      )}
                                </td>
                                <td className="cvh-money cvh-text-positive">
                                  {privacyMode
                                    ? t("common.privacyHidden")
                                    : formatCurrency(
                                        q.discountedCents,
                                        resolvedCurrency,
                                        resolvedLang
                                      )}
                                </td>
                                <td className="cvh-money">
                                  {privacyMode
                                    ? "•••"
                                    : `${formatCurrency(
                                        q.savingsCents,
                                        resolvedCurrency,
                                        resolvedLang
                                      )} (${q.savingsPct.toFixed(0)}%)`}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    <div className="cvh-btn-group">
                      <button
                        type="button"
                        className="cvh-btn-sm mod-cta"
                        disabled={busy || !loanBatch || loanBatch.count === 0}
                        onClick={() => void applyLoanPrepay()}
                      >
                        {t("loan.applyPrepayBtn")}
                      </button>
                      {(entry.parcelasAntecipadas > 0 || entry.parcelasPagas > 0) && (
                        <button
                          type="button"
                          className="cvh-btn-sm"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await onPrepayEntry(entry.path, 0, { newPaidFront: 0 });
                              setParcelasAntecipadas("0");
                              setParcelasPagas("0");
                              setShowPrepay(false);
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          {t("detail.prepayReset")}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="cvh-confirm-card">
                    <strong>{t("detail.prepayTitle")}</strong>
                    <p>
                      {t("detail.prepayDesc", {
                        current: entry.parcelasAntecipadas,
                        total: entry.totalParcelas,
                      })}
                    </p>
                    <div className="cvh-btn-group">
                      <button
                        type="button"
                        className="cvh-btn-sm mod-cta"
                        disabled={busy || entry.parcelasAntecipadas >= entry.totalParcelas}
                        onClick={() =>
                          void applyPrepay(
                            Math.min(entry.totalParcelas, entry.parcelasAntecipadas + 1)
                          )
                        }
                      >
                        {t("detail.prepayPlus1")}
                      </button>
                      <button
                        type="button"
                        className="cvh-btn-sm"
                        disabled={busy || entry.parcelasAntecipadas >= entry.totalParcelas}
                        onClick={() =>
                          void applyPrepay(
                            Math.min(entry.totalParcelas, entry.parcelasAntecipadas + 2)
                          )
                        }
                      >
                        {t("detail.prepayPlus2")}
                      </button>
                      <button
                        type="button"
                        className="cvh-btn-sm"
                        disabled={busy}
                        onClick={() => void applyPrepay(maxPrepayToPayOff)}
                      >
                        {t("detail.prepayAll")}
                      </button>
                      {entry.parcelasAntecipadas > 0 && (
                        <button
                          type="button"
                          className="cvh-btn-sm"
                          disabled={busy}
                          onClick={() => void applyPrepay(0)}
                        >
                          {t("detail.prepayReset")}
                        </button>
                      )}
                    </div>
                  </div>
                )
              )}

              {confirmDelete && (
                <div className="cvh-confirm-card">
                  <strong>{t("detail.delete")}</strong>
                  <p>{t("detail.confirmDelete")}</p>
                  <div className="cvh-btn-group">
                    <button
                      type="button"
                      className="cvh-btn cvh-btn-danger"
                      disabled={busy}
                      onClick={() => void handleDelete()}
                    >
                      {t("common.confirm")}
                    </button>
                    <button
                      type="button"
                      className="cvh-btn-ghost"
                      disabled={busy}
                      onClick={() => setConfirmDelete(false)}
                    >
                      {t("common.cancel")}
                    </button>
                  </div>
                </div>
              )}

              {/* Studio Action Footer */}
              <div className="cvh-studio-actions">
                <div className="cvh-btn-group">
                  <button
                    type="button"
                    className="cvh-btn mod-cta cvh-btn-with-icon"
                    onClick={() => setIsEditing(true)}
                  >
                    <IconEdit size={14} />
                    <span>{t("common.edit")}</span>
                  </button>

                  {hasInstallments && (
                    <button
                      type="button"
                      className="cvh-btn cvh-btn-with-icon"
                      onClick={() => setShowPrepay((v) => !v)}
                    >
                      <IconFastForward size={14} />
                      <span>{t("detail.prepayTitle")}</span>
                    </button>
                  )}

                  {!hasInstallments && (
                    <button
                      type="button"
                      className="cvh-btn cvh-btn-with-icon"
                      disabled={busy}
                      onClick={() => void handleToggleActive()}
                    >
                      {entry.ativo ? <IconPause size={14} /> : <IconPlay size={14} />}
                      <span>
                        {entry.ativo ? t("detail.pause") : t("detail.resume")}
                      </span>
                    </button>
                  )}
                </div>

                <div className="cvh-btn-group">
                  <button
                    type="button"
                    className="cvh-btn-ghost cvh-btn-with-icon"
                    onClick={() => {
                      onOpenNote(entry.path);
                      onClose();
                    }}
                  >
                    <IconFileText size={14} />
                    <span>{t("overview.openNote")}</span>
                  </button>

                  <button
                    type="button"
                    className="cvh-icon-btn cvh-icon-danger"
                    aria-label={t("detail.delete")}
                    onClick={() => setConfirmDelete((v) => !v)}
                  >
                    <IconTrash size={14} />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form className="cvh-modal-body" onSubmit={(e) => void handleSave(e)}>
              <div className="cvh-form-grid">
                <div className="cvh-field cvh-span-2">
                  <label>{t("quickAdd.name")}</label>
                  <input
                    type="text"
                    className="cvh-field-input"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                  />
                </div>

                <div className="cvh-field">
                  <label>{t("detail.installment")}</label>
                  <input
                    type="text"
                    className="cvh-field-input cvh-money"
                    value={valorStr}
                    onChange={(e) => setValorStr(e.target.value)}
                  />
                </div>

                <div className="cvh-field">
                  <label>{t("quickAdd.totalInstallments")}</label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    className="cvh-field-input"
                    value={totalParcelas}
                    onChange={(e) => setTotalParcelas(e.target.value)}
                  />
                </div>

                <div className="cvh-field">
                  <label>{t("quickAdd.startMonth")}</label>
                  <input
                    type="month"
                    className="cvh-field-input"
                    value={inicioCobranca}
                    onChange={(e) =>
                      setInicioCobranca(e.target.value as MonthKey)
                    }
                  />
                </div>

                <div className="cvh-field">
                  <label>{t("quickAdd.frequency")}</label>
                  <select
                    className="cvh-field-input"
                    value={periodicidade}
                    onChange={(e) =>
                      setPeriodicidade(e.target.value as RecurrenceFrequency)
                    }
                  >
                    <option value="mensal">{t("quickAdd.freqMonthly")}</option>
                    <option value="bimestral">{t("quickAdd.freqBimonthly")}</option>
                    <option value="trimestral">{t("quickAdd.freqTrimonthly")}</option>
                    <option value="anual">{t("quickAdd.freqAnnual")}</option>
                  </select>
                </div>

                <div className="cvh-field">
                  <label>{t("quickAdd.paymentMethod")}</label>
                  <input
                    type="text"
                    list="cvh-detail-payments"
                    className="cvh-field-input"
                    value={meioPagamento}
                    onChange={(e) => setMeioPagamento(e.target.value)}
                  />
                  <datalist id="cvh-detail-payments">
                    {snapshot.cards.map((c) => (
                      <option key={c.path} value={c.nome} />
                    ))}
                    {snapshot.accounts.map((a) => (
                      <option key={a.path} value={a.nome} />
                    ))}
                  </datalist>
                </div>

                <div className="cvh-field">
                  <label>{t("quickAdd.owner")}</label>
                  <input
                    type="text"
                    list="cvh-detail-owners"
                    className="cvh-field-input"
                    value={responsavel}
                    onChange={(e) => setResponsavel(e.target.value)}
                  />
                  <datalist id="cvh-detail-owners">
                    {knownPeople.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>

                <div className="cvh-field">
                  <label>{t("quickAdd.category")}</label>
                  <input
                    type="text"
                    className="cvh-field-input"
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value)}
                  />
                </div>

                <div className="cvh-field">
                  <label>{t("quickAdd.dueDay")}</label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    className="cvh-field-input"
                    value={diaVencimento}
                    onChange={(e) => setDiaVencimento(e.target.value)}
                  />
                </div>

                {entry.subtipo === "hq_manga" && (
                  <div className="cvh-field cvh-span-2">
                    <label>{t("quickAdd.publisher")}</label>
                    <input
                      type="text"
                      className="cvh-field-input"
                      value={editora}
                      onChange={(e) => setEditora(e.target.value)}
                    />
                  </div>
                )}

                {entry.subtipo === "emprestimo" && (
                  <>
                    <div className="cvh-field">
                      <label>{t("loan.interestRateLabel")}</label>
                      <input
                        type="text"
                        className="cvh-field-input cvh-money"
                        placeholder="9,94"
                        value={taxaJurosStr}
                        onChange={(e) => setTaxaJurosStr(e.target.value)}
                      />
                    </div>
                    <div className="cvh-field">
                      <label>{t("loan.prepayModeLabel")}</label>
                      <select
                        className="cvh-field-input"
                        value={modoAntecipacao}
                        onChange={(e) =>
                          setModoAntecipacao(e.target.value as LoanPrepaymentMode)
                        }
                      >
                        <option value="qualquer">{t("loan.modeAny")}</option>
                        <option value="ultimas">{t("loan.modeLast")}</option>
                        <option value="nenhum">{t("loan.modeNone")}</option>
                      </select>
                    </div>
                    <div className="cvh-field">
                      <label>{t("loan.paidFrontLabel")}</label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        className="cvh-field-input"
                        value={parcelasPagas}
                        onChange={(e) => setParcelasPagas(e.target.value)}
                      />
                    </div>
                    <div className="cvh-field cvh-checkbox-field">
                      <label className="cvh-checkbox-label">
                        <input
                          type="checkbox"
                          checked={descontadoEmFolha}
                          onChange={(e) =>
                            setDescontadoEmFolha(e.target.checked)
                          }
                        />
                        <span>{t("loan.payrollDeducted")}</span>
                      </label>
                    </div>
                    <div className="cvh-field cvh-span-2 cvh-checkbox-field">
                      <label className="cvh-checkbox-label">
                        <input
                          type="checkbox"
                          checked={diaUtilAnterior}
                          onChange={(e) => setDiaUtilAnterior(e.target.checked)}
                        />
                        <span>{t("loan.prevBusinessDay")}</span>
                      </label>
                    </div>
                  </>
                )}
              </div>

              <div className="cvh-product-box">
                <div className="cvh-product-box-title">
                  {t("quickAdd.productDetails")}
                </div>
                <div className="cvh-form-grid">
                  <div className="cvh-field">
                    <label>{t("quickAdd.store")}</label>
                    <input
                      type="text"
                      className="cvh-field-input"
                      value={loja}
                      onChange={(e) => setLoja(e.target.value)}
                    />
                  </div>
                  <div className="cvh-field">
                    <label>{t("quickAdd.url")}</label>
                    <input
                      type="url"
                      className="cvh-field-input"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                    />
                  </div>
                  <div className="cvh-field cvh-span-2">
                    <label>{t("quickAdd.imageLabel")}</label>
                    <div className="cvh-image-input-row">
                      <input
                        type="text"
                        className="cvh-field-input"
                        placeholder={t("quickAdd.imagePlaceholder")}
                        value={imagem}
                        onChange={(e) => setImagem(e.target.value)}
                      />
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="cvh-hidden-file"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleImageFile(file);
                        }}
                      />
                      <button
                        type="button"
                        className="cvh-btn cvh-btn-with-icon"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <IconUpload size={14} />
                        <span>{t("quickAdd.uploadImage")}</span>
                      </button>
                    </div>
                    {imageSrc && (
                      <div className="cvh-image-preview">
                        <img src={imageSrc} alt={nome} />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="cvh-modal-footer">
                <button
                  type="button"
                  className="cvh-btn-ghost"
                  disabled={busy}
                  onClick={() => setIsEditing(false)}
                >
                  {t("common.cancel")}
                </button>
                <button type="submit" className="cvh-btn mod-cta" disabled={busy}>
                  {t("common.save")}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {lightboxOpen && imageSrc && (
        <div
          className="cvh-lightbox-backdrop"
          onClick={() => setLightboxOpen(false)}
        >
          <img
            src={imageSrc}
            alt={entry.nome}
            className="cvh-lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
};

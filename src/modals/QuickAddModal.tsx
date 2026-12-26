import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IconUpload, IconX } from "../components/Icons";
import {
  getCurrentMonthKey,
  isValidMonthKey,
  suggestInitialBillingMonth,
} from "../data/dates";
import { formatCurrency, fromCents, toCents } from "../data/money";
import {
  createTranslator,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../i18n";
import type {
  AccountType,
  CardCategory,
  CoinVaultSettings,
  LoanPrepaymentMode,
  MonthKey,
  RecurrenceFrequency,
  VaultFinanceSnapshot,
  WishPriority,
} from "../types";
import type {
  CreateAccountInput,
  CreateCardInput,
  CreateEntryInput,
  CreateWishInput,
} from "../vault/writer";

export type QuickAddTabId =
  | "installment"
  | "subscription"
  | "fixed"
  | "product"
  | "accountCard";

export interface QuickAddModalProps {
  initialTab?: QuickAddTabId;
  initialProject?: string;
  activeMonth: MonthKey;
  snapshot: VaultFinanceSnapshot;
  settings: CoinVaultSettings;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  resolveImageSrc: (rawPathOrUrl: string | null) => string | null;
  onSaveProductImage: (filename: string, data: ArrayBuffer) => Promise<string>;
  onCreateEntry: (input: CreateEntryInput) => Promise<void>;
  onCreateWish: (input: CreateWishInput) => Promise<void>;
  onCreateAccount: (input: CreateAccountInput) => Promise<void>;
  onCreateCard: (input: CreateCardInput) => Promise<void>;
  onClose: () => void;
}

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  initialTab = "installment",
  initialProject = "",
  activeMonth,
  snapshot,
  settings,
  resolvedLang,
  resolvedCurrency,
  resolveImageSrc,
  onSaveProductImage,
  onCreateEntry,
  onCreateWish,
  onCreateAccount,
  onCreateCard,
  onClose,
}) => {
  const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);
  const [tab, setTab] = useState<QuickAddTabId>(initialTab);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Common fields
  const [nome, setNome] = useState("");
  const [valorStr, setValorStr] = useState("");
  const [totalParcelas, setTotalParcelas] = useState("6");
  const [startMonth, setStartMonth] = useState<MonthKey>(activeMonth);
  const [meioPagamento, setMeioPagamento] = useState<string>(
    () => snapshot.cards[0]?.nome ?? snapshot.accounts[0]?.nome ?? ""
  );
  const [dueDay, setDueDay] = useState("");
  const [closingDay, setClosingDay] = useState("");
  const [categoria, setCategoria] = useState("Geral");
  const [responsavel, setResponsavel] = useState(settings.primaryOwner);
  const [frequency, setFrequency] = useState<RecurrenceFrequency>("mensal");
  const [isHqManga, setIsHqManga] = useState(false);
  const [hqTotalParcelas, setHqTotalParcelas] = useState("0");
  const [editora, setEditora] = useState("");
  const [isLoan, setIsLoan] = useState(false);
  const [loanRateStr, setLoanRateStr] = useState("");
  const [loanPrepayMode, setLoanPrepayMode] =
    useState<LoanPrepaymentMode>("qualquer");
  const [loanPayroll, setLoanPayroll] = useState(false);
  const [loanPrevBizDay, setLoanPrevBizDay] = useState(false);

  // Product / Wish fields
  const [loja, setLoja] = useState("");
  const [url, setUrl] = useState("");
  const [imagem, setImagem] = useState("");
  const [projeto, setProjeto] = useState(initialProject);
  const [prioridade, setPrioridade] = useState<WishPriority>("media");
  const [epocaIdeal, setEpocaIdeal] = useState("");

  // Account / Card creation fields
  const [accountOrCard, setAccountOrCard] = useState<"account" | "card">("card");
  const [instituicao, setInstituicao] = useState("");
  const [tipoConta, setTipoConta] = useState<AccountType>("corrente");
  const [categoriaCartao, setCategoriaCartao] = useState<CardCategory>("credito");
  const [corHex, setCorHex] = useState("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Selected card closing day hint for installments
  const selectedCard = useMemo(
    () => snapshot.cards.find((c) => c.nome === meioPagamento) ?? null,
    [snapshot.cards, meioPagamento]
  );

  useEffect(() => {
    if (tab === "installment" && selectedCard?.diaFechamento) {
      setStartMonth(
        suggestInitialBillingMonth(new Date(), selectedCard.diaFechamento)
      );
    }
  }, [tab, selectedCard]);

  // Escape to close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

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
      const base = nome.trim() || file.name.replace(/\.[^.]+$/, "") || "produto";
      const savedPath = await onSaveProductImage(`${base}${ext}`, buffer);
      setImagem(savedPath);
    },
    [nome, onSaveProductImage]
  );

  const handlePasteImage = useCallback(
    async (e: React.ClipboardEvent) => {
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
    [handleImageFile]
  );

  const imagePreviewSrc = useMemo(
    () => resolveImageSrc(imagem.trim() || null),
    [imagem, resolveImageSrc]
  );

  const installmentTotalPreview = useMemo(() => {
    const unitCents = toCents(valorStr);
    const count = Math.max(1, parseInt(totalParcelas, 10) || 1);
    return formatCurrency(unitCents * count, resolvedCurrency, resolvedLang);
  }, [valorStr, totalParcelas, resolvedCurrency, resolvedLang]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!nome.trim()) {
      setError(t("quickAdd.nameRequired"));
      return;
    }

    setSaving(true);
    try {
      const amountReais = fromCents(toCents(valorStr));
      const validMonth: MonthKey = isValidMonthKey(startMonth)
        ? startMonth
        : getCurrentMonthKey();

      if (tab === "installment") {
        await onCreateEntry({
          nome: nome.trim(),
          subtipo: "parcelado",
          valorParcelaReais: amountReais,
          totalParcelas: Math.max(1, parseInt(totalParcelas, 10) || 1),
          inicioCobranca: validMonth,
          periodicidade: "mensal",
          meioPagamento: meioPagamento.trim(),
          diaVencimento: dueDay ? parseInt(dueDay, 10) || null : null,
          categoria: categoria.trim() || "Geral",
          responsavel: responsavel.trim() || settings.primaryOwner,
          loja: loja.trim() || undefined,
          url: url.trim() || undefined,
          imagem: imagem.trim() || undefined,
        });
      } else if (tab === "subscription") {
        await onCreateEntry({
          nome: nome.trim(),
          subtipo: isHqManga ? "hq_manga" : "assinatura",
          valorParcelaReais: amountReais,
          totalParcelas: isHqManga
            ? Math.max(0, parseInt(hqTotalParcelas, 10) || 0)
            : 0,
          inicioCobranca: validMonth,
          periodicidade: frequency,
          meioPagamento: meioPagamento.trim(),
          diaVencimento: dueDay ? parseInt(dueDay, 10) || null : null,
          categoria: isHqManga ? "HQs & Mangás" : categoria.trim() || "Assinaturas",
          editora: isHqManga ? editora.trim() || undefined : undefined,
          responsavel: responsavel.trim() || settings.primaryOwner,
          loja: loja.trim() || undefined,
          url: url.trim() || undefined,
          imagem: imagem.trim() || undefined,
        });
      } else if (tab === "fixed") {
        const parsedRate = loanRateStr.trim()
          ? Number(loanRateStr.trim().replace(",", "."))
          : null;
        await onCreateEntry({
          nome: nome.trim(),
          subtipo: isLoan ? "emprestimo" : "fixa",
          valorParcelaReais: amountReais,
          totalParcelas: isLoan ? Math.max(1, parseInt(totalParcelas, 10) || 1) : 0,
          inicioCobranca: validMonth,
          periodicidade: "mensal",
          meioPagamento: meioPagamento.trim(),
          diaVencimento: dueDay ? parseInt(dueDay, 10) || null : null,
          taxaJurosMensal:
            isLoan && parsedRate !== null && Number.isFinite(parsedRate) && parsedRate > 0
              ? parsedRate
              : null,
          modoAntecipacao: isLoan ? loanPrepayMode : undefined,
          descontadoEmFolha: isLoan ? loanPayroll : undefined,
          diaUtilAnterior: isLoan ? loanPrevBizDay : undefined,
          categoria: isLoan ? "Empréstimo" : categoria.trim() || "Fixas",
          responsavel: responsavel.trim() || settings.primaryOwner,
        });
      } else if (tab === "product") {
        await onCreateWish({
          nome: nome.trim(),
          projeto: projeto.trim() || undefined,
          categoria: categoria.trim() || "Geral",
          prioridade,
          precoEstimadoReais: amountReais,
          epocaIdeal: epocaIdeal.trim() || undefined,
          loja: loja.trim() || undefined,
          url: url.trim() || undefined,
          imagem: imagem.trim() || undefined,
        });
      } else if (tab === "accountCard") {
        if (accountOrCard === "account") {
          await onCreateAccount({
            nome: nome.trim(),
            instituicao: instituicao.trim() || nome.trim(),
            tipoConta,
            saldoAtualReais: amountReais,
            cor: corHex.trim() || undefined,
          });
        } else {
          await onCreateCard({
            nome: nome.trim(),
            instituicao: instituicao.trim() || nome.trim(),
            categoriaCartao,
            limiteTotalReais: amountReais,
            modoLimite: "auto",
            diaFechamento: closingDay ? parseInt(closingDay, 10) || null : null,
            diaVencimento: dueDay ? parseInt(dueDay, 10) || null : null,
            cor: corHex.trim() || undefined,
          });
        }
      }

      onClose();
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ id: QuickAddTabId; label: string }> = [
    { id: "installment", label: t("quickAdd.tabInstallment") },
    { id: "subscription", label: t("quickAdd.tabSubscription") },
    { id: "fixed", label: t("quickAdd.tabFixed") },
    { id: "product", label: t("quickAdd.tabProduct") },
    { id: "accountCard", label: t("quickAdd.tabAccountCard") },
  ];

  const showProductFields =
    tab === "product" || tab === "installment" || tab === "subscription";

  return (
    <div
      className="cvh-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onPaste={(e) => void handlePasteImage(e)}
    >
      <div
        className="cvh-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cvh-quickadd-modal-title"
      >
        <div className="cvh-modal-head">
          <h2 id="cvh-quickadd-modal-title">{t("quickAdd.title")}</h2>
          <button
            type="button"
            className="cvh-icon-btn"
            onClick={onClose}
            aria-label={t("common.close")}
          >
            <IconX size={16} />
          </button>
        </div>

        <div className="cvh-modal-tabs" role="tablist">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`cvh-tab-btn ${tab === item.id ? "is-active" : ""}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form className="cvh-modal-body" onSubmit={(e) => void handleSubmit(e)}>
          {error && <div className="cvh-form-error">{error}</div>}

          {tab === "accountCard" && (
            <div className="cvh-form-row">
              <label>{t("quickAdd.createType")}</label>
              <div className="cvh-segmented">
                <button
                  type="button"
                  className={`cvh-seg-btn ${accountOrCard === "card" ? "is-active" : ""}`}
                  onClick={() => setAccountOrCard("card")}
                >
                  {t("quickAdd.typeCard")}
                </button>
                <button
                  type="button"
                  className={`cvh-seg-btn ${accountOrCard === "account" ? "is-active" : ""}`}
                  onClick={() => setAccountOrCard("account")}
                >
                  {t("quickAdd.typeAccount")}
                </button>
              </div>
            </div>
          )}

          <div className="cvh-form-grid">
            <div className="cvh-field cvh-span-2">
              <label>{t("quickAdd.name")}</label>
              <input
                type="text"
                className="cvh-field-input"
                placeholder={t("quickAdd.namePlaceholder")}
                value={nome}
                autoFocus
                onChange={(e) => setNome(e.target.value)}
              />
            </div>

            <div className="cvh-field">
              <label>
                {tab === "installment"
                  ? t("quickAdd.installmentValue")
                  : tab === "product"
                    ? t("quickAdd.estimatedPrice")
                    : tab === "accountCard"
                      ? accountOrCard === "account"
                        ? t("quickAdd.currentBalance")
                        : t("quickAdd.creditLimit")
                      : t("quickAdd.monthlyValue")}
              </label>
              <input
                type="text"
                className="cvh-field-input cvh-money"
                placeholder="0,00"
                value={valorStr}
                onChange={(e) => setValorStr(e.target.value)}
              />
              {tab === "installment" && valorStr && (
                <span className="cvh-field-hint">
                  {t("quickAdd.totalComputed", { total: installmentTotalPreview })}
                </span>
              )}
            </div>

            {(tab === "installment" || (tab === "fixed" && isLoan)) && (
              <div className="cvh-field">
                <label>{t("quickAdd.totalInstallments")}</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  className="cvh-field-input"
                  value={totalParcelas}
                  onChange={(e) => setTotalParcelas(e.target.value)}
                />
              </div>
            )}

            {(tab === "installment" || tab === "subscription" || tab === "fixed") && (
              <>
                <div className="cvh-field">
                  <label>{t("quickAdd.paymentMethod")}</label>
                  <input
                    type="text"
                    list="cvh-payment-options"
                    className="cvh-field-input"
                    value={meioPagamento}
                    onChange={(e) => setMeioPagamento(e.target.value)}
                  />
                  <datalist id="cvh-payment-options">
                    {snapshot.cards.map((c) => (
                      <option key={c.path} value={c.nome} />
                    ))}
                    {snapshot.accounts.map((a) => (
                      <option key={a.path} value={a.nome} />
                    ))}
                  </datalist>
                </div>

                <div className="cvh-field">
                  <label>{t("quickAdd.startMonth")}</label>
                  <input
                    type="month"
                    className="cvh-field-input"
                    value={startMonth}
                    onChange={(e) => setStartMonth(e.target.value as MonthKey)}
                  />
                  {tab === "installment" && selectedCard?.diaFechamento && (
                    <span className="cvh-field-hint">
                      {t("quickAdd.startSuggested", {
                        day: selectedCard.diaFechamento,
                      })}
                    </span>
                  )}
                </div>

                <div className="cvh-field">
                  <label>{t("quickAdd.owner")}</label>
                  <input
                    type="text"
                    list="cvh-owner-options"
                    className="cvh-field-input"
                    value={responsavel}
                    onChange={(e) => setResponsavel(e.target.value)}
                  />
                  <datalist id="cvh-owner-options">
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
              </>
            )}

            {tab === "subscription" && (
              <>
                <div className="cvh-field">
                  <label>{t("quickAdd.frequency")}</label>
                  <select
                    className="cvh-field-input"
                    value={frequency}
                    onChange={(e) =>
                      setFrequency(e.target.value as RecurrenceFrequency)
                    }
                  >
                    <option value="mensal">{t("quickAdd.freqMonthly")}</option>
                    <option value="bimestral">{t("quickAdd.freqBimonthly")}</option>
                    <option value="trimestral">{t("quickAdd.freqTrimonthly")}</option>
                    <option value="anual">{t("quickAdd.freqAnnual")}</option>
                  </select>
                </div>

                <div className="cvh-field cvh-checkbox-field">
                  <label className="cvh-checkbox-label">
                    <input
                      type="checkbox"
                      checked={isHqManga}
                      onChange={(e) => setIsHqManga(e.target.checked)}
                    />
                    <span>{t("quickAdd.isHqManga")}</span>
                  </label>
                </div>

                {isHqManga && (
                  <>
                    <div className="cvh-field">
                      <label>{t("quickAdd.publisher")}</label>
                      <input
                        type="text"
                        className="cvh-field-input"
                        value={editora}
                        onChange={(e) => setEditora(e.target.value)}
                      />
                    </div>
                    <div className="cvh-field">
                      <label>{t("quickAdd.hqTotalInstallments")}</label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        className="cvh-field-input"
                        value={hqTotalParcelas}
                        onChange={(e) => setHqTotalParcelas(e.target.value)}
                      />
                    </div>
                  </>
                )}
              </>
            )}

            {tab === "fixed" && (
              <>
                <div className="cvh-field">
                  <label>{t("quickAdd.dueDay")}</label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    className="cvh-field-input"
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                  />
                </div>

                <div className="cvh-field cvh-checkbox-field">
                  <label className="cvh-checkbox-label">
                    <input
                      type="checkbox"
                      checked={isLoan}
                      onChange={(e) => setIsLoan(e.target.checked)}
                    />
                    <span>{t("quickAdd.isLoan")}</span>
                  </label>
                </div>

                {isLoan && (
                  <>
                    <div className="cvh-field">
                      <label>{t("loan.interestRateLabel")}</label>
                      <input
                        type="text"
                        className="cvh-field-input cvh-money"
                        placeholder="9,94"
                        value={loanRateStr}
                        onChange={(e) => setLoanRateStr(e.target.value)}
                      />
                    </div>
                    <div className="cvh-field">
                      <label>{t("loan.prepayModeLabel")}</label>
                      <select
                        className="cvh-field-input"
                        value={loanPrepayMode}
                        onChange={(e) =>
                          setLoanPrepayMode(e.target.value as LoanPrepaymentMode)
                        }
                      >
                        <option value="qualquer">{t("loan.modeAny")}</option>
                        <option value="ultimas">{t("loan.modeLast")}</option>
                        <option value="nenhum">{t("loan.modeNone")}</option>
                      </select>
                    </div>
                    <div className="cvh-field cvh-checkbox-field">
                      <label className="cvh-checkbox-label">
                        <input
                          type="checkbox"
                          checked={loanPayroll}
                          onChange={(e) => setLoanPayroll(e.target.checked)}
                        />
                        <span>{t("loan.payrollDeducted")}</span>
                      </label>
                    </div>
                    <div className="cvh-field cvh-checkbox-field">
                      <label className="cvh-checkbox-label">
                        <input
                          type="checkbox"
                          checked={loanPrevBizDay}
                          onChange={(e) => setLoanPrevBizDay(e.target.checked)}
                        />
                        <span>{t("loan.prevBusinessDay")}</span>
                      </label>
                    </div>
                  </>
                )}
              </>
            )}

            {tab === "product" && (
              <>
                <div className="cvh-field">
                  <label>{t("quickAdd.priority")}</label>
                  <select
                    className="cvh-field-input"
                    value={prioridade}
                    onChange={(e) =>
                      setPrioridade(e.target.value as WishPriority)
                    }
                  >
                    <option value="alta">{t("quickAdd.priorityHigh")}</option>
                    <option value="media">{t("quickAdd.priorityMedium")}</option>
                    <option value="baixa">{t("quickAdd.priorityLow")}</option>
                  </select>
                </div>

                <div className="cvh-field">
                  <label>{t("quickAdd.project")}</label>
                  <input
                    type="text"
                    className="cvh-field-input"
                    placeholder={t("quickAdd.projectPlaceholder")}
                    value={projeto}
                    onChange={(e) => setProjeto(e.target.value)}
                  />
                </div>

                <div className="cvh-field">
                  <label>{t("quickAdd.idealTiming")}</label>
                  <input
                    type="text"
                    className="cvh-field-input"
                    placeholder={t("quickAdd.idealTimingPlaceholder")}
                    value={epocaIdeal}
                    onChange={(e) => setEpocaIdeal(e.target.value)}
                  />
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
              </>
            )}

            {tab === "accountCard" && (
              <>
                <div className="cvh-field">
                  <label>{t("quickAdd.institution")}</label>
                  <input
                    type="text"
                    className="cvh-field-input"
                    placeholder="Nubank, Sicredi, Mercado Pago..."
                    value={instituicao}
                    onChange={(e) => setInstituicao(e.target.value)}
                  />
                </div>

                {accountOrCard === "card" ? (
                  <>
                    <div className="cvh-field">
                      <label>{t("quickAdd.closingDay")}</label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        className="cvh-field-input"
                        value={closingDay}
                        onChange={(e) => setClosingDay(e.target.value)}
                      />
                    </div>
                    <div className="cvh-field">
                      <label>{t("quickAdd.dueDay")}</label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        className="cvh-field-input"
                        value={dueDay}
                        onChange={(e) => setDueDay(e.target.value)}
                      />
                    </div>
                    <div className="cvh-field">
                      <label>{t("quickAdd.category")}</label>
                      <select
                        className="cvh-field-input"
                        value={categoriaCartao}
                        onChange={(e) =>
                          setCategoriaCartao(e.target.value as CardCategory)
                        }
                      >
                        <option value="credito">Crédito</option>
                        <option value="loja_crediario">Loja / Crediário</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <div className="cvh-field">
                    <label>{t("quickAdd.category")}</label>
                    <select
                      className="cvh-field-input"
                      value={tipoConta}
                      onChange={(e) =>
                        setTipoConta(e.target.value as AccountType)
                      }
                    >
                      <option value="corrente">Corrente</option>
                      <option value="poupanca">Poupança</option>
                      <option value="carteira">Carteira</option>
                      <option value="vr_va">VR / VA</option>
                    </select>
                  </div>
                )}

                <div className="cvh-field">
                  <label>{t("quickAdd.colorHex")}</label>
                  <input
                    type="text"
                    className="cvh-field-input"
                    placeholder="#8A05BE"
                    value={corHex}
                    onChange={(e) => setCorHex(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>

          {showProductFields && (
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
                    placeholder={t("quickAdd.storePlaceholder")}
                    value={loja}
                    onChange={(e) => setLoja(e.target.value)}
                  />
                </div>

                <div className="cvh-field">
                  <label>{t("quickAdd.url")}</label>
                  <input
                    type="url"
                    className="cvh-field-input"
                    placeholder="https://..."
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

                  {imagePreviewSrc && (
                    <div className="cvh-image-preview">
                      <img src={imagePreviewSrc} alt={nome || "Preview"} />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="cvh-modal-footer">
            <button
              type="button"
              className="cvh-btn-ghost"
              disabled={saving}
              onClick={onClose}
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              className="cvh-btn mod-cta"
              disabled={saving}
            >
              {t("common.save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

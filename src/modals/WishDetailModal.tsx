import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  IconAward,
  IconEdit,
  IconExternalLink,
  IconFileText,
  IconShoppingBag,
  IconTrash,
  IconUpload,
  IconX,
} from "../components/Icons";
import { MoneyValue } from "../components/MoneyValue";
import {
  getCurrentMonthKey,
  getTodayIsoDate,
  isValidMonthKey,
  suggestInitialBillingMonth,
} from "../data/dates";
import { fromCents, toCents } from "../data/money";
import {
  createTranslator,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../i18n";
import type {
  CoinVaultSettings,
  MonthKey,
  VaultFinanceSnapshot,
  WishNote,
  WishPriority,
  WishStatus,
} from "../types";
import type { CreateEntryInput, UpdateWishPatch } from "../vault/writer";

export type WishModalInitialMode = "view" | "edit" | "achieve";

export interface WishDetailModalProps {
  wish: WishNote;
  initialMode?: WishModalInitialMode;
  activeMonth: MonthKey;
  snapshot: VaultFinanceSnapshot;
  settings: CoinVaultSettings;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  privacyMode: boolean;
  resolveImageSrc: (rawPathOrUrl: string | null) => string | null;
  onSaveProductImage: (filename: string, data: ArrayBuffer) => Promise<string>;
  onUpdateWish: (path: string, patch: UpdateWishPatch) => Promise<void>;
  onMarkAchieved: (
    path: string,
    paidPriceReais: number,
    purchaseDateIso: string,
    optionalEntry?: CreateEntryInput
  ) => Promise<void>;
  onDeleteWish: (path: string, name: string) => Promise<void>;
  onOpenNote: (path: string) => void;
  onClose: () => void;
}

export const WishDetailModal: React.FC<WishDetailModalProps> = ({
  wish,
  initialMode = "view",
  activeMonth,
  snapshot,
  settings,
  resolvedLang,
  resolvedCurrency,
  privacyMode,
  resolveImageSrc,
  onSaveProductImage,
  onUpdateWish,
  onMarkAchieved,
  onDeleteWish,
  onOpenNote,
  onClose,
}) => {
  const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);
  const [mode, setMode] = useState<WishModalInitialMode>(initialMode);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  // Edit drafts
  const [nome, setNome] = useState(wish.nome);
  const [projeto, setProjeto] = useState(wish.projeto ?? "");
  const [categoria, setCategoria] = useState(wish.categoria);
  const [prioridade, setPrioridade] = useState<WishPriority>(wish.prioridade);
  const [precoEstStr, setPrecoEstStr] = useState(
    String(fromCents(wish.precoEstimadoCents)).replace(".", ",")
  );
  const [precoPagoStr, setPrecoPagoStr] = useState(
    wish.precoPagoCents > 0
      ? String(fromCents(wish.precoPagoCents)).replace(".", ",")
      : ""
  );
  const [epocaIdeal, setEpocaIdeal] = useState(wish.epocaIdeal ?? "");
  const [loja, setLoja] = useState(wish.loja ?? "");
  const [url, setUrl] = useState(wish.url ?? "");
  const [imagem, setImagem] = useState(wish.imagem ?? "");
  const [status, setStatus] = useState<WishStatus>(wish.status);
  const [dataCompra, setDataCompra] = useState(
    wish.dataCompra ?? getTodayIsoDate()
  );

  // Achieve ("Comprei!") flow
  const [achievePriceStr, setAchievePriceStr] = useState(
    String(
      fromCents(
        wish.precoPagoCents > 0 ? wish.precoPagoCents : wish.precoEstimadoCents
      )
    ).replace(".", ",")
  );
  const [achieveDate, setAchieveDate] = useState(getTodayIsoDate());
  const [alsoLogEntry, setAlsoLogEntry] = useState(true);
  const [entryCard, setEntryCard] = useState(
    () => snapshot.cards[0]?.nome ?? snapshot.accounts[0]?.nome ?? ""
  );
  const [entryInstallments, setEntryInstallments] = useState("6");
  const [entryStartMonth, setEntryStartMonth] = useState<MonthKey>(() => {
    const first = snapshot.cards[0];
    if (first?.diaFechamento) {
      return suggestInitialBillingMonth(new Date(), first.diaFechamento);
    }
    return activeMonth;
  });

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

  const selectedCard = useMemo(
    () => snapshot.cards.find((c) => c.nome === entryCard) ?? null,
    [snapshot.cards, entryCard]
  );

  useEffect(() => {
    if (mode === "achieve" && selectedCard?.diaFechamento) {
      setEntryStartMonth(
        suggestInitialBillingMonth(new Date(), selectedCard.diaFechamento)
      );
    }
  }, [mode, selectedCard]);

  const imageSrc = useMemo(
    () => resolveImageSrc(mode === "edit" ? imagem.trim() || null : wish.imagem),
    [mode, imagem, wish.imagem, resolveImageSrc]
  );

  const handleImageFile = useCallback(
    async (file: File) => {
      const buffer = await file.arrayBuffer();
      const ext = file.name.includes(".")
        ? file.name.slice(file.name.lastIndexOf("."))
        : ".png";
      const base = nome.trim() || wish.nome || "produto";
      const savedPath = await onSaveProductImage(`${base}${ext}`, buffer);
      setImagem(savedPath);
    },
    [nome, wish.nome, onSaveProductImage]
  );

  const handlePaste = useCallback(
    async (e: React.ClipboardEvent) => {
      if (mode !== "edit") return;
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
    [mode, handleImageFile]
  );

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;
    setBusy(true);
    try {
      const yearNum =
        status === "conquistado"
          ? Number(dataCompra.slice(0, 4)) || new Date().getFullYear()
          : null;
      await onUpdateWish(wish.path, {
        nome: nome.trim(),
        projeto: projeto.trim() || null,
        categoria: categoria.trim() || "Geral",
        prioridade,
        precoEstimadoReais: fromCents(toCents(precoEstStr)),
        precoPagoReais: fromCents(toCents(precoPagoStr)),
        epocaIdeal: epocaIdeal.trim() || null,
        loja: loja.trim() || null,
        url: url.trim() || null,
        imagem: imagem.trim() || null,
        status,
        anoConquista: yearNum,
        dataCompra: status === "conquistado" ? dataCompra : null,
      });
      setMode("view");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmAchieve = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const paidCents = toCents(achievePriceStr);
      const paidReais = fromCents(paidCents);
      let optionalEntry: CreateEntryInput | undefined;

      if (alsoLogEntry && paidCents > 0) {
        const count = Math.max(1, parseInt(entryInstallments, 10) || 1);
        const perInstallment = fromCents(Math.round(paidCents / count));
        optionalEntry = {
          nome: wish.nome,
          subtipo: count > 1 ? "parcelado" : "avulso",
          valorParcelaReais: perInstallment,
          totalParcelas: count,
          inicioCobranca: isValidMonthKey(entryStartMonth)
            ? entryStartMonth
            : getCurrentMonthKey(),
          periodicidade: "mensal",
          meioPagamento: entryCard.trim(),
          diaVencimento: null,
          categoria: wish.categoria || "Geral",
          responsavel: settings.primaryOwner,
          loja: wish.loja ?? undefined,
          url: wish.url ?? undefined,
          imagem: wish.imagem ?? undefined,
        };
      }

      await onMarkAchieved(wish.path, paidReais, achieveDate, optionalEntry);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const priorityLabel = (p: WishPriority) =>
    p === "alta"
      ? t("quickAdd.priorityHigh")
      : p === "baixa"
        ? t("quickAdd.priorityLow")
        : t("quickAdd.priorityMedium");

  const statusLabel = (s: WishStatus) =>
    s === "conquistado"
      ? t("wish.statusConquistado")
      : s === "planejado"
        ? t("wish.statusPlanejado")
        : s === "pesquisando"
          ? t("wish.statusPesquisando")
          : t("wish.statusDesejo");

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
          aria-labelledby="cvh-wish-modal-title"
        >
          <div className="cvh-modal-head cvh-studio-head">
            <div className="cvh-studio-title-wrap">
              <div>
                <h2 id="cvh-wish-modal-title">
                  {mode === "achieve"
                    ? t("wish.convertTitle", { name: wish.nome })
                    : wish.nome}
                </h2>
                <div className="cvh-studio-badges">
                  <span
                    className={`cvh-badge ${
                      wish.prioridade === "alta"
                        ? "is-danger"
                        : wish.prioridade === "media"
                          ? "is-warning"
                          : "is-positive"
                    }`}
                  >
                    {priorityLabel(wish.prioridade)}
                  </span>
                  <span className="cvh-chip-subtle">{wish.categoria}</span>
                  {wish.projeto && (
                    <span className="cvh-chip-shared">{wish.projeto}</span>
                  )}
                  <span
                    className={`cvh-badge ${
                      wish.status === "conquistado" ? "is-positive" : ""
                    }`}
                  >
                    {statusLabel(wish.status)}
                  </span>
                </div>
              </div>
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

          {mode === "view" && (
            <div className="cvh-modal-body">
              {imageSrc ? (
                <button
                  type="button"
                  className="cvh-wish-modal-hero"
                  aria-label={t("detail.clickZoom")}
                  onClick={() => setLightboxOpen(true)}
                >
                  <img src={imageSrc} alt={wish.nome} />
                </button>
              ) : (
                <div className="cvh-wish-modal-placeholder">
                  <IconShoppingBag size={28} />
                </div>
              )}

              <div className="cvh-studio-kpis">
                <div className="cvh-studio-kpi">
                  <span className="cvh-kpi-label">
                    {t("quickAdd.estimatedPrice")}
                  </span>
                  <strong className="cvh-studio-kpi-val">
                    <MoneyValue
                      cents={wish.precoEstimadoCents}
                      currency={resolvedCurrency}
                      lang={resolvedLang}
                      privacyMode={privacyMode}
                      hiddenLabel="•••"
                    />
                  </strong>
                </div>

                <div className="cvh-studio-kpi">
                  <span className="cvh-kpi-label">{t("wish.paidPrice")}</span>
                  <strong className="cvh-studio-kpi-val cvh-text-positive">
                    {wish.precoPagoCents > 0 ? (
                      <MoneyValue
                        cents={wish.precoPagoCents}
                        currency={resolvedCurrency}
                        lang={resolvedLang}
                        privacyMode={privacyMode}
                        hiddenLabel="•••"
                      />
                    ) : (
                      "—"
                    )}
                  </strong>
                </div>

                <div className="cvh-studio-kpi">
                  <span className="cvh-kpi-label">{t("quickAdd.store")}</span>
                  <strong className="cvh-studio-kpi-val">
                    {wish.loja || "—"}
                  </strong>
                </div>

                <div className="cvh-studio-kpi">
                  <span className="cvh-kpi-label">
                    {wish.status === "conquistado"
                      ? t("wish.achievedYear")
                      : t("quickAdd.idealTiming").replace(/\s*\([^)]*\)/g, "")}
                  </span>
                  <strong className="cvh-studio-kpi-val">
                    {wish.status === "conquistado"
                      ? (wish.anoConquista ?? "—")
                      : (wish.epocaIdeal || "—")}
                  </strong>
                </div>
              </div>

              {wish.url && (
                <div className="cvh-studio-meta-box">
                  <a
                    href={wish.url}
                    className="cvh-studio-ext-link"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <IconExternalLink size={14} />
                    <span>{wish.url}</span>
                  </a>
                </div>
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
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onDeleteWish(wish.path, wish.nome);
                          onClose();
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {t("common.confirm")}
                    </button>
                    <button
                      type="button"
                      className="cvh-btn-ghost"
                      onClick={() => setConfirmDelete(false)}
                    >
                      {t("common.cancel")}
                    </button>
                  </div>
                </div>
              )}

              <div className="cvh-studio-actions">
                <div className="cvh-btn-group">
                  {wish.status !== "conquistado" && (
                    <button
                      type="button"
                      className="cvh-btn mod-cta cvh-btn-with-icon"
                      onClick={() => setMode("achieve")}
                    >
                      <IconAward size={14} />
                      <span>{t("wish.btnBought")}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="cvh-btn cvh-btn-with-icon"
                    onClick={() => setMode("edit")}
                  >
                    <IconEdit size={14} />
                    <span>{t("common.edit")}</span>
                  </button>
                </div>

                <div className="cvh-btn-group">
                  <button
                    type="button"
                    className="cvh-btn-ghost cvh-btn-with-icon"
                    onClick={() => {
                      onOpenNote(wish.path);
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
          )}

          {mode === "achieve" && (
            <form
              className="cvh-modal-body"
              onSubmit={(e) => void handleConfirmAchieve(e)}
            >
              <div className="cvh-form-grid">
                <div className="cvh-field">
                  <label>{t("wish.paidPrice")}</label>
                  <input
                    type="text"
                    className="cvh-field-input cvh-money"
                    value={achievePriceStr}
                    autoFocus
                    onChange={(e) => setAchievePriceStr(e.target.value)}
                  />
                </div>
                <div className="cvh-field">
                  <label>{t("wish.purchaseDate")}</label>
                  <input
                    type="date"
                    className="cvh-field-input"
                    value={achieveDate}
                    onChange={(e) => setAchieveDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="cvh-product-box">
                <label className="cvh-checkbox-label">
                  <input
                    type="checkbox"
                    checked={alsoLogEntry}
                    onChange={(e) => setAlsoLogEntry(e.target.checked)}
                  />
                  <span>{t("wish.alsoCreateEntry")}</span>
                </label>

                {alsoLogEntry && (
                  <div className="cvh-form-grid">
                    <div className="cvh-field">
                      <label>{t("quickAdd.paymentMethod")}</label>
                      <input
                        type="text"
                        list="cvh-achieve-cards"
                        className="cvh-field-input"
                        value={entryCard}
                        onChange={(e) => setEntryCard(e.target.value)}
                      />
                      <datalist id="cvh-achieve-cards">
                        {snapshot.cards.map((c) => (
                          <option key={c.path} value={c.nome} />
                        ))}
                        {snapshot.accounts.map((a) => (
                          <option key={a.path} value={a.nome} />
                        ))}
                      </datalist>
                    </div>
                    <div className="cvh-field">
                      <label>{t("quickAdd.totalInstallments")}</label>
                      <input
                        type="number"
                        min={1}
                        max={48}
                        className="cvh-field-input"
                        value={entryInstallments}
                        onChange={(e) => setEntryInstallments(e.target.value)}
                      />
                    </div>
                    <div className="cvh-field cvh-span-2">
                      <label>{t("quickAdd.startMonth")}</label>
                      <input
                        type="month"
                        className="cvh-field-input"
                        value={entryStartMonth}
                        onChange={(e) =>
                          setEntryStartMonth(e.target.value as MonthKey)
                        }
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="cvh-modal-footer">
                <button
                  type="button"
                  className="cvh-btn-ghost"
                  disabled={busy}
                  onClick={() => setMode("view")}
                >
                  {t("common.cancel")}
                </button>
                <button type="submit" className="cvh-btn mod-cta" disabled={busy}>
                  {t("common.confirm")}
                </button>
              </div>
            </form>
          )}

          {mode === "edit" && (
            <form
              className="cvh-modal-body"
              onSubmit={(e) => void handleSaveEdit(e)}
            >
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
                  <label>{t("quickAdd.estimatedPrice")}</label>
                  <input
                    type="text"
                    className="cvh-field-input cvh-money"
                    value={precoEstStr}
                    onChange={(e) => setPrecoEstStr(e.target.value)}
                  />
                </div>

                <div className="cvh-field">
                  <label>{t("wish.paidPrice")}</label>
                  <input
                    type="text"
                    className="cvh-field-input cvh-money"
                    value={precoPagoStr}
                    onChange={(e) => setPrecoPagoStr(e.target.value)}
                  />
                </div>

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
                  <label>{t("goals.statusField")}</label>
                  <select
                    className="cvh-field-input"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as WishStatus)}
                  >
                    <option value="desejo">{t("wish.statusDesejo")}</option>
                    <option value="pesquisando">
                      {t("wish.statusPesquisando")}
                    </option>
                    <option value="planejado">
                      {t("wish.statusPlanejado")}
                    </option>
                    <option value="conquistado">
                      {t("wish.statusConquistado")}
                    </option>
                  </select>
                </div>

                <div className="cvh-field">
                  <label>{t("quickAdd.project")}</label>
                  <input
                    type="text"
                    className="cvh-field-input"
                    value={projeto}
                    onChange={(e) => setProjeto(e.target.value)}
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

                <div className="cvh-field">
                  <label>{t("quickAdd.idealTiming")}</label>
                  <input
                    type="text"
                    className="cvh-field-input"
                    value={epocaIdeal}
                    onChange={(e) => setEpocaIdeal(e.target.value)}
                  />
                </div>

                {status === "conquistado" && (
                  <div className="cvh-field">
                    <label>{t("wish.purchaseDate")}</label>
                    <input
                      type="date"
                      className="cvh-field-input"
                      value={dataCompra}
                      onChange={(e) => setDataCompra(e.target.value)}
                    />
                  </div>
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
                          const f = e.target.files?.[0];
                          if (f) void handleImageFile(f);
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
                  onClick={() => setMode("view")}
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
            alt={wish.nome}
            className="cvh-lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
};

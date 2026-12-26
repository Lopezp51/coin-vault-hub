import React, { useEffect, useMemo, useState } from "react";
import { IconTable, IconX } from "../components/Icons";
import {
  mapTableToImportItems,
  parseTabularText,
  type ImportTargetKind,
  type NormalizedImportItem,
} from "../data/importer";
import { formatCurrency, toCents } from "../data/money";
import {
  createTranslator,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../i18n";
import type {
  CoinVaultSettings,
  EntrySubtype,
  MonthKey,
  VaultFinanceSnapshot,
} from "../types";

export interface ImportModalProps {
  activeMonth: MonthKey;
  snapshot: VaultFinanceSnapshot;
  settings: CoinVaultSettings;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  onImportItems: (items: NormalizedImportItem[]) => Promise<void>;
  onClose: () => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  activeMonth,
  snapshot,
  settings,
  resolvedLang,
  resolvedCurrency,
  onImportItems,
  onClose,
}) => {
  const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);

  const [targetKind, setTargetKind] = useState<ImportTargetKind>("entry");
  const [defaultSubtype, setDefaultSubtype] =
    useState<EntrySubtype>("parcelado");
  const [defaultCard, setDefaultCard] = useState<string>(
    () => snapshot.cards[0]?.nome ?? ""
  );
  const [hasHeader, setHasHeader] = useState(true);
  const [rawText, setRawText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const items = useMemo(() => {
    if (!rawText.trim()) return [];
    const table = parseTabularText(rawText, hasHeader);
    return mapTableToImportItems(table, targetKind, {
      anchorMonth: activeMonth,
      primaryOwner: settings.primaryOwner,
      defaultSubtype,
      defaultCard,
      defaultCategory: "Geral",
    });
  }, [
    rawText,
    hasHeader,
    targetKind,
    activeMonth,
    settings.primaryOwner,
    defaultSubtype,
    defaultCard,
  ]);

  const handleImport = async () => {
    if (items.length === 0) return;
    setBusy(true);
    try {
      await onImportItems(items);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const fmt = (reais: number) =>
    formatCurrency(toCents(reais), resolvedCurrency, resolvedLang);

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
        aria-labelledby="cvh-import-modal-title"
      >
        <div className="cvh-modal-head">
          <div className="cvh-panel-title-wrap">
            <IconTable size={18} />
            <h2 id="cvh-import-modal-title">{t("import.title")}</h2>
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

        <div className="cvh-modal-body">
          <div className="cvh-form-grid">
            <div className="cvh-field">
              <label>{t("import.targetLabel")}</label>
              <select
                className="cvh-field-input"
                value={targetKind}
                onChange={(e) =>
                  setTargetKind(e.target.value as ImportTargetKind)
                }
              >
                <option value="entry">{t("import.targetEntry")}</option>
                <option value="card">{t("import.targetCard")}</option>
                <option value="account">{t("import.targetAccount")}</option>
                <option value="goal">{t("import.targetGoal")}</option>
                <option value="wish">{t("import.targetWish")}</option>
              </select>
            </div>

            {targetKind === "entry" && (
              <>
                <div className="cvh-field">
                  <label>{t("import.defaultSubtype")}</label>
                  <select
                    className="cvh-field-input"
                    value={defaultSubtype}
                    onChange={(e) =>
                      setDefaultSubtype(e.target.value as EntrySubtype)
                    }
                  >
                    <option value="parcelado">{t("expenses.filterParcelado")}</option>
                    <option value="assinatura">{t("expenses.filterAssinatura")}</option>
                    <option value="hq_manga">{t("expenses.filterHq")}</option>
                    <option value="fixa">{t("expenses.filterFixa")}</option>
                    <option value="emprestimo">{t("expenses.filterEmprestimo")}</option>
                  </select>
                </div>

                <div className="cvh-field">
                  <label>{t("import.defaultCard")}</label>
                  <input
                    type="text"
                    list="cvh-import-cards"
                    className="cvh-field-input"
                    value={defaultCard}
                    onChange={(e) => setDefaultCard(e.target.value)}
                  />
                  <datalist id="cvh-import-cards">
                    {snapshot.cards.map((c) => (
                      <option key={c.path} value={c.nome} />
                    ))}
                    {snapshot.accounts.map((a) => (
                      <option key={a.path} value={a.nome} />
                    ))}
                  </datalist>
                </div>
              </>
            )}

            <div className="cvh-field cvh-checkbox-field">
              <label className="cvh-checkbox-label">
                <input
                  type="checkbox"
                  checked={hasHeader}
                  onChange={(e) => setHasHeader(e.target.checked)}
                />
                <span>{t("import.hasHeader")}</span>
              </label>
            </div>
          </div>

          <div className="cvh-field">
            <label>{t("import.pasteLabel")}</label>
            <textarea
              className="cvh-field-input cvh-import-textarea"
              rows={6}
              placeholder={t("import.pastePlaceholder")}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
            />
          </div>

          <div className="cvh-import-preview-box">
            <div className="cvh-panel-head">
              <h3>{t("import.previewTitle", { count: items.length })}</h3>
            </div>
            {items.length === 0 ? (
              <div className="cvh-empty-inline">{t("import.emptyPreview")}</div>
            ) : (
              <div className="cvh-import-table-wrap">
                <table className="cvh-compact-table">
                  <thead>
                    <tr>
                      <th>{t("quickAdd.name")}</th>
                      <th>{t("detail.installment")}</th>
                      <th>{t("quickAdd.category")}</th>
                      <th>Info</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.slice(0, 25).map((item, idx) => {
                      if (item.kind === "entry") {
                        return (
                          <tr key={idx}>
                            <td>
                              <strong>{item.data.nome}</strong>
                            </td>
                            <td className="cvh-money">
                              {fmt(item.data.valorParcelaReais)}
                            </td>
                            <td>{item.data.categoria}</td>
                            <td className="cvh-muted">
                              {item.data.totalParcelas > 0
                                ? `${item.data.totalParcelas}x (${item.data.inicioCobranca})`
                                : item.data.subtipo}
                              {item.data.meioPagamento
                                ? ` · ${item.data.meioPagamento}`
                                : ""}
                              {` · ${item.data.responsavel}`}
                            </td>
                          </tr>
                        );
                      }
                      if (item.kind === "card") {
                        return (
                          <tr key={idx}>
                            <td>
                              <strong>{item.data.nome}</strong>
                            </td>
                            <td className="cvh-money">
                              {fmt(item.data.limiteTotalReais)}
                            </td>
                            <td>{item.data.instituicao}</td>
                            <td className="cvh-muted">
                              {item.data.diaFechamento
                                ? `Fech. ${item.data.diaFechamento}`
                                : "-"}
                              {item.data.diaVencimento
                                ? ` · Venc. ${item.data.diaVencimento}`
                                : ""}
                            </td>
                          </tr>
                        );
                      }
                      if (item.kind === "account") {
                        return (
                          <tr key={idx}>
                            <td>
                              <strong>{item.data.nome}</strong>
                            </td>
                            <td className="cvh-money">
                              {fmt(item.data.saldoAtualReais)}
                            </td>
                            <td>{item.data.instituicao}</td>
                            <td className="cvh-muted">{item.data.tipoConta}</td>
                          </tr>
                        );
                      }
                      if (item.kind === "goal") {
                        return (
                          <tr key={idx}>
                            <td>
                              <strong>{item.data.nome}</strong>
                            </td>
                            <td className="cvh-money">
                              {fmt(item.data.saldoAtualReais)} /{" "}
                              {fmt(item.data.metaReais)}
                            </td>
                            <td>{item.data.instituicao || "-"}</td>
                            <td className="cvh-muted">
                              +{fmt(item.data.aporteMensalReais)}/mês
                            </td>
                          </tr>
                        );
                      }
                      return (
                        <tr key={idx}>
                          <td>
                            <strong>{item.data.nome}</strong>
                          </td>
                          <td className="cvh-money">
                            {fmt(item.data.precoEstimadoReais)}
                          </td>
                          <td>{item.data.projeto || item.data.categoria}</td>
                          <td className="cvh-muted">
                            {item.data.prioridade} · {item.data.status}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {items.length > 25 && (
                  <div className="cvh-muted cvh-import-more">
                    +{items.length - 25} ...
                  </div>
                )}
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
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="cvh-btn mod-cta"
              disabled={busy || items.length === 0}
              onClick={() => void handleImport()}
            >
              {t("import.importBtn", { count: items.length })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

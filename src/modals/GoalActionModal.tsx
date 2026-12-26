import React, { useEffect, useMemo, useState } from "react";
import { IconTrash, IconX } from "../components/Icons";
import { formatCurrency, fromCents, toCents } from "../data/money";
import {
  createTranslator,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../i18n";
import type {
  GoalNote,
  GoalStatus,
  VaultFinanceSnapshot,
} from "../types";
import type { CreateGoalInput } from "../vault/writer";

export type GoalModalMode =
  | { kind: "contribute"; goal: GoalNote; initialDirection: "add" | "sub" }
  | { kind: "create" }
  | { kind: "edit"; goal: GoalNote };

export interface GoalActionModalProps {
  mode: GoalModalMode;
  snapshot: VaultFinanceSnapshot;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  onRecordContribution: (
    goalPath: string,
    deltaReais: number,
    noteText: string,
    accountPath: string | null
  ) => Promise<void>;
  onCreateGoal: (input: CreateGoalInput) => Promise<void>;
  onUpdateGoal: (goalPath: string, patch: CreateGoalInput) => Promise<void>;
  onDeleteGoal: (goalPath: string, name: string) => Promise<void>;
  onClose: () => void;
}

export const GoalActionModal: React.FC<GoalActionModalProps> = ({
  mode,
  snapshot,
  resolvedLang,
  resolvedCurrency,
  onRecordContribution,
  onCreateGoal,
  onUpdateGoal,
  onDeleteGoal,
  onClose,
}) => {
  const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Contribute state
  const [direction, setDirection] = useState<"add" | "sub">(
    mode.kind === "contribute" ? mode.initialDirection : "add"
  );
  const [amountStr, setAmountStr] = useState(
    mode.kind === "contribute" && mode.goal.aporteMensalCents > 0
      ? String(fromCents(mode.goal.aporteMensalCents)).replace(".", ",")
      : ""
  );
  const [noteText, setNoteText] = useState("");
  const [accountPath, setAccountPath] = useState("");

  // Create/Edit state
  const existing = mode.kind === "edit" ? mode.goal : null;
  const [nome, setNome] = useState(existing?.nome ?? "");
  const [metaStr, setMetaStr] = useState(
    existing ? String(fromCents(existing.metaCents)).replace(".", ",") : ""
  );
  const [saldoStr, setSaldoStr] = useState(
    existing ? String(fromCents(existing.saldoAtualCents)).replace(".", ",") : "0"
  );
  const [aporteStr, setAporteStr] = useState(
    existing ? String(fromCents(existing.aporteMensalCents)).replace(".", ",") : ""
  );
  const [instituicao, setInstituicao] = useState(
    existing?.instituicao ?? snapshot.accounts[0]?.nome ?? ""
  );
  const [yieldStr, setYieldStr] = useState(
    existing?.rendimentoAnualPct != null ? String(existing.rendimentoAnualPct) : ""
  );
  const [status, setStatus] = useState<GoalStatus>(existing?.status ?? "ativa");
  const [projetoVinculado, setProjetoVinculado] = useState(
    existing?.projetoVinculado ?? ""
  );
  const [cor, setCor] = useState(existing?.cor ?? "#10B981");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const knownProjects = useMemo(() => {
    const set = new Set<string>();
    for (const w of snapshot.wishes) {
      if (w.projeto?.trim()) set.add(w.projeto.trim());
    }
    return [...set].sort();
  }, [snapshot.wishes]);

  const handleSubmitContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode.kind !== "contribute") return;
    const cents = Math.abs(toCents(amountStr));
    if (cents === 0) return;
    const deltaReais = fromCents(direction === "add" ? cents : -cents);
    setBusy(true);
    try {
      await onRecordContribution(
        mode.goal.path,
        deltaReais,
        noteText,
        accountPath || null
      );
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;
    setBusy(true);
    try {
      const parsedYield = yieldStr.trim()
        ? Number(yieldStr.trim().replace(",", "."))
        : null;
      const payload: CreateGoalInput = {
        nome: nome.trim(),
        metaReais: fromCents(toCents(metaStr)),
        saldoAtualReais: fromCents(toCents(saldoStr)),
        aporteMensalReais: fromCents(toCents(aporteStr)),
        instituicao: instituicao.trim(),
        rendimentoAnualPct:
          parsedYield !== null && Number.isFinite(parsedYield)
            ? parsedYield
            : null,
        status,
        projetoVinculado: projetoVinculado.trim() || null,
        cor: cor.trim() || null,
      };
      if (mode.kind === "edit") {
        await onUpdateGoal(mode.goal.path, payload);
      } else {
        await onCreateGoal(payload);
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const title =
    mode.kind === "contribute"
      ? t("goals.modalContributeTitle", { name: mode.goal.nome })
      : mode.kind === "edit"
        ? t("goals.modalEditTitle", { name: mode.goal.nome })
        : t("goals.modalCreateTitle");

  const contribPreview = useMemo(() => {
    if (mode.kind !== "contribute") return null;
    const delta = Math.abs(toCents(amountStr));
    const nextCents = Math.max(
      0,
      mode.goal.saldoAtualCents + (direction === "add" ? delta : -delta)
    );
    const pct =
      mode.goal.metaCents > 0
        ? Math.min(100, Math.round((nextCents / mode.goal.metaCents) * 1000) / 10)
        : 0;
    return { nextCents, pct };
  }, [mode, amountStr, direction]);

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
        aria-labelledby="cvh-goal-modal-title"
      >
        <div className="cvh-modal-head">
          <h2 id="cvh-goal-modal-title">{title}</h2>
          <button
            type="button"
            className="cvh-icon-btn"
            aria-label={t("common.close")}
            onClick={onClose}
          >
            <IconX size={16} />
          </button>
        </div>

        {mode.kind === "contribute" ? (
          <form
            className="cvh-modal-body"
            onSubmit={(e) => void handleSubmitContribution(e)}
          >
            <div className="cvh-segmented" role="tablist">
              <button
                type="button"
                className={`cvh-seg-btn ${direction === "add" ? "is-active" : ""}`}
                onClick={() => setDirection("add")}
              >
                {t("goals.opContribute")}
              </button>
              <button
                type="button"
                className={`cvh-seg-btn ${direction === "sub" ? "is-active" : ""}`}
                onClick={() => setDirection("sub")}
              >
                {t("goals.opWithdraw")}
              </button>
            </div>

            <div className="cvh-form-grid">
              <div className="cvh-field">
                <label>{t("goals.amountLabel")}</label>
                <input
                  type="text"
                  className="cvh-field-input cvh-money"
                  placeholder="0,00"
                  value={amountStr}
                  autoFocus
                  onChange={(e) => setAmountStr(e.target.value)}
                />
                <div className="cvh-rate-presets">
                  {[100, 250, 500].map((v) => (
                    <button
                      key={v}
                      type="button"
                      className="cvh-btn-xs"
                      onClick={() => setAmountStr(String(v))}
                    >
                      +{v}
                    </button>
                  ))}
                  {mode.goal.aporteMensalCents > 0 && (
                    <button
                      type="button"
                      className="cvh-btn-xs"
                      onClick={() =>
                        setAmountStr(
                          String(fromCents(mode.goal.aporteMensalCents)).replace(
                            ".",
                            ","
                          )
                        )
                      }
                    >
                      {formatCurrency(
                        mode.goal.aporteMensalCents,
                        resolvedCurrency,
                        resolvedLang
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div className="cvh-field">
                <label>{t("goals.accountSyncLabel")}</label>
                <select
                  className="cvh-field-input"
                  value={accountPath}
                  onChange={(e) => setAccountPath(e.target.value)}
                >
                  <option value="">{t("goals.accountSyncNone")}</option>
                  {snapshot.accounts
                    .filter((a) => a.ativo)
                    .map((a) => (
                      <option key={a.path} value={a.path}>
                        {a.nome} (
                        {formatCurrency(
                          a.saldoAtualCents,
                          resolvedCurrency,
                          resolvedLang
                        )}
                        )
                      </option>
                    ))}
                </select>
              </div>

              <div className="cvh-field cvh-span-2">
                <label>{t("goals.noteLabel")}</label>
                <input
                  type="text"
                  className="cvh-field-input"
                  placeholder={t("goals.notePlaceholder")}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                />
              </div>
            </div>

            {contribPreview && (
              <div className="cvh-studio-meta-box">
                <strong className="cvh-text-positive">
                  {t("goals.newBalancePreview", {
                    value: formatCurrency(
                      contribPreview.nextCents,
                      resolvedCurrency,
                      resolvedLang
                    ),
                    pct: contribPreview.pct.toFixed(1),
                  })}
                </strong>
              </div>
            )}

            <div className="cvh-modal-footer">
              <button
                type="button"
                className="cvh-btn-ghost"
                disabled={busy}
                onClick={onClose}
              >
                {t("common.cancel")}
              </button>
              <button type="submit" className="cvh-btn mod-cta" disabled={busy}>
                {t("common.save")}
              </button>
            </div>
          </form>
        ) : (
          <form
            className="cvh-modal-body"
            onSubmit={(e) => void handleSubmitForm(e)}
          >
            <div className="cvh-form-grid">
              <div className="cvh-field cvh-span-2">
                <label>{t("quickAdd.name")}</label>
                <input
                  type="text"
                  className="cvh-field-input"
                  value={nome}
                  autoFocus
                  onChange={(e) => setNome(e.target.value)}
                />
              </div>

              <div className="cvh-field">
                <label>{t("goals.metaField")}</label>
                <input
                  type="text"
                  className="cvh-field-input cvh-money"
                  value={metaStr}
                  onChange={(e) => setMetaStr(e.target.value)}
                />
              </div>

              <div className="cvh-field">
                <label>{t("goals.currentField")}</label>
                <input
                  type="text"
                  className="cvh-field-input cvh-money"
                  value={saldoStr}
                  onChange={(e) => setSaldoStr(e.target.value)}
                />
              </div>

              <div className="cvh-field">
                <label>{t("goals.monthlyField")}</label>
                <input
                  type="text"
                  className="cvh-field-input cvh-money"
                  value={aporteStr}
                  onChange={(e) => setAporteStr(e.target.value)}
                />
              </div>

              <div className="cvh-field">
                <label>{t("quickAdd.institution")}</label>
                <input
                  type="text"
                  list="cvh-goal-accounts"
                  className="cvh-field-input"
                  value={instituicao}
                  onChange={(e) => setInstituicao(e.target.value)}
                />
                <datalist id="cvh-goal-accounts">
                  {snapshot.accounts.map((a) => (
                    <option key={a.path} value={a.nome} />
                  ))}
                </datalist>
              </div>

              <div className="cvh-field">
                <label>{t("goals.linkedProjectField")}</label>
                <input
                  type="text"
                  list="cvh-goal-projects"
                  className="cvh-field-input"
                  value={projetoVinculado}
                  onChange={(e) => setProjetoVinculado(e.target.value)}
                />
                <datalist id="cvh-goal-projects">
                  {knownProjects.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>

              <div className="cvh-field">
                <label>{t("goals.statusField")}</label>
                <select
                  className="cvh-field-input"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as GoalStatus)}
                >
                  <option value="ativa">{t("goals.statusActive")}</option>
                  <option value="pausada">{t("goals.statusPaused")}</option>
                  <option value="concluida">{t("goals.statusCompleted")}</option>
                </select>
              </div>

              <div className="cvh-field">
                <label>{t("goals.yieldField")}</label>
                <input
                  type="text"
                  className="cvh-field-input cvh-money"
                  placeholder="10,5"
                  value={yieldStr}
                  onChange={(e) => setYieldStr(e.target.value)}
                />
              </div>

              <div className="cvh-field">
                <label>{t("quickAdd.colorHex")}</label>
                <input
                  type="text"
                  className="cvh-field-input"
                  placeholder="#10B981"
                  value={cor}
                  onChange={(e) => setCor(e.target.value)}
                />
              </div>
            </div>

            {confirmDelete && mode.kind === "edit" && (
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
                        await onDeleteGoal(mode.goal.path, mode.goal.nome);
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
              {mode.kind === "edit" ? (
                <button
                  type="button"
                  className="cvh-icon-btn cvh-icon-danger"
                  aria-label={t("detail.delete")}
                  onClick={() => setConfirmDelete((v) => !v)}
                >
                  <IconTrash size={14} />
                </button>
              ) : (
                <span />
              )}
              <div className="cvh-btn-group">
                <button
                  type="button"
                  className="cvh-btn-ghost"
                  disabled={busy}
                  onClick={onClose}
                >
                  {t("common.cancel")}
                </button>
                <button type="submit" className="cvh-btn mod-cta" disabled={busy}>
                  {t("common.save")}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

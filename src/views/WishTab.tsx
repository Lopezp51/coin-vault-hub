import React, { useEffect, useMemo, useState } from "react";
import {
  IconAward,
  IconCheck,
  IconExternalLink,
  IconLink,
  IconPlus,
  IconSearch,
  IconShoppingBag,
  IconSparkles,
  IconX,
} from "../components/Icons";
import { MoneyValue } from "../components/MoneyValue";
import { formatCurrency } from "../data/money";
import { computeMonthlyClose } from "../data/monthlyClose";
import { computeWishlistView, type WishEnrichedItem } from "../data/wishlist";
import {
  createTranslator,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../i18n";
import type { WishModalInitialMode } from "../modals/WishDetailModal";
import type {
  CoinVaultSettings,
  MonthKey,
  ProductViewMode,
  VaultFinanceSnapshot,
  WishNote,
  WishPriority,
} from "../types";

export interface WishTabProps {
  snapshot: VaultFinanceSnapshot;
  settings: CoinVaultSettings;
  month: MonthKey;
  projectFilter: string | null;
  search: string;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  privacyMode: boolean;
  resolveImageSrc: (rawPathOrUrl: string | null) => string | null;
  onChangeViewMode: (mode: ProductViewMode) => void;
  onChangeProjectFilter: (project: string | null) => void;
  onChangeSearch: (value: string) => void;
  onSelectWish: (wish: WishNote, initialMode?: WishModalInitialMode) => void;
  onOpenAddProduct: (presetProject?: string) => void;
  onJumpToGoals: () => void;
}

type WishSubTab = "wishlist" | "projects" | "achieved";

export const WishTab: React.FC<WishTabProps> = ({
  snapshot,
  settings,
  month,
  projectFilter,
  search,
  resolvedLang,
  resolvedCurrency,
  privacyMode,
  resolveImageSrc,
  onChangeViewMode,
  onChangeProjectFilter,
  onChangeSearch,
  onSelectWish,
  onOpenAddProduct,
  onJumpToGoals,
}) => {
  const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);

  const [subTab, setSubTab] = useState<WishSubTab>(
    projectFilter ? "projects" : "wishlist"
  );
  const [priorityFilter, setPriorityFilter] = useState<WishPriority | "all">(
    "all"
  );
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);

  // If navigated from a Goal's linked project pill, switch straight to Projects sub-tab
  useEffect(() => {
    if (projectFilter) setSubTab("projects");
  }, [projectFilter]);

  const currentClose = useMemo(
    () => computeMonthlyClose(snapshot, month, settings),
    [snapshot, month, settings]
  );

  const view = useMemo(
    () =>
      computeWishlistView(snapshot, currentClose.monthlySurplusCents, {
        priority: priorityFilter,
        category: categoryFilter,
        project: projectFilter,
        search,
      }),
    [
      snapshot,
      currentClose.monthlySurplusCents,
      priorityFilter,
      categoryFilter,
      projectFilter,
      search,
    ]
  );

  const viewMode = settings.wishViewMode;
  const hasAnyFilter =
    priorityFilter !== "all" ||
    categoryFilter !== null ||
    projectFilter !== null ||
    search.trim() !== "";

  const clearAll = () => {
    setPriorityFilter("all");
    setCategoryFilter(null);
    onChangeProjectFilter(null);
    onChangeSearch("");
  };

  const priorityLabel = (p: WishPriority) =>
    p === "alta"
      ? t("quickAdd.priorityHigh")
      : p === "baixa"
        ? t("quickAdd.priorityLow")
        : t("quickAdd.priorityMedium");

  const priorityClass = (p: WishPriority) =>
    p === "alta" ? "is-danger" : p === "media" ? "is-warning" : "is-positive";

  const renderProductCard = (
    item: WishEnrichedItem,
    isAchieved = false
  ) => {
    const { wish, fitsCurrentSurplus } = item;
    const imgSrc = resolveImageSrc(wish.imagem);
    const displayCents =
      isAchieved && wish.precoPagoCents > 0
        ? wish.precoPagoCents
        : wish.precoEstimadoCents;

    return (
      <article
        key={wish.path}
        className={`cvh-wish-card ${wish.status === "conquistado" ? "is-achieved" : ""}`}
        onClick={() => onSelectWish(wish, "view")}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelectWish(wish, "view");
          }
        }}
      >
        <div className="cvh-wish-card-media">
          {imgSrc ? (
            <img src={imgSrc} alt={wish.nome} loading="lazy" />
          ) : (
            <div className="cvh-wish-card-empty-media">
              <IconShoppingBag size={24} />
            </div>
          )}
          <span className={`cvh-badge cvh-wish-prio-float ${priorityClass(wish.prioridade)}`}>
            {priorityLabel(wish.prioridade)}
          </span>
          {wish.status === "conquistado" && (
            <span className="cvh-badge is-positive cvh-wish-done-float">
              ✓ {wish.anoConquista ?? ""}
            </span>
          )}
        </div>

        <div className="cvh-wish-card-body">
          <div className="cvh-wish-card-title-row">
            <h3 className="cvh-wish-card-title">{wish.nome}</h3>
            {wish.url && (
              <a
                href={wish.url}
                className="cvh-ext-icon"
                target="_blank"
                rel="noopener noreferrer"
                aria-label={wish.loja || wish.url}
                onClick={(e) => e.stopPropagation()}
              >
                <IconExternalLink size={13} />
              </a>
            )}
          </div>

          <div className="cvh-rec-badges">
            <span className="cvh-chip-subtle">{wish.categoria}</span>
            {wish.loja && <span className="cvh-chip-subtle">{wish.loja}</span>}
            {wish.epocaIdeal && wish.status !== "conquistado" && (
              <span className="cvh-chip-shared">{wish.epocaIdeal}</span>
            )}
            {fitsCurrentSurplus && wish.status !== "conquistado" && (
              <span className="cvh-badge is-positive">
                {t("wish.fitsSurplus")}
              </span>
            )}
          </div>

          <div className="cvh-wish-card-footer">
            <strong
              className={`cvh-wish-price ${
                wish.status === "conquistado" ? "cvh-text-positive" : ""
              }`}
            >
              <MoneyValue
                cents={displayCents}
                currency={resolvedCurrency}
                lang={resolvedLang}
                privacyMode={privacyMode}
                hiddenLabel={t("common.privacyHidden")}
              />
            </strong>

            {wish.status !== "conquistado" ? (
              <button
                type="button"
                className="cvh-btn-xs mod-cta cvh-btn-with-icon"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectWish(wish, "achieve");
                }}
              >
                <IconCheck size={12} />
                <span>{t("wish.btnBought")}</span>
              </button>
            ) : (
              wish.dataCompra && (
                <span className="cvh-muted cvh-wish-date">{wish.dataCompra}</span>
              )
            )}
          </div>
        </div>
      </article>
    );
  };

  const renderProductRow = (item: WishEnrichedItem, isAchieved = false) => {
    const { wish, fitsCurrentSurplus } = item;
    const imgSrc = resolveImageSrc(wish.imagem);
    const displayCents =
      isAchieved && wish.precoPagoCents > 0
        ? wish.precoPagoCents
        : wish.precoEstimadoCents;

    return (
      <div
        key={wish.path}
        className={`cvh-rec-card ${wish.status === "conquistado" ? "is-dimmed" : ""}`}
        onClick={() => onSelectWish(wish, "view")}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelectWish(wish, "view");
          }
        }}
      >
        <div className="cvh-rec-main">
          <div className="cvh-rec-title-line">
            {imgSrc && (
              <img
                src={imgSrc}
                alt={wish.nome}
                className="cvh-mini-thumb"
                loading="lazy"
              />
            )}
            <span className="cvh-rec-name">{wish.nome}</span>
            <span className={`cvh-badge ${priorityClass(wish.prioridade)}`}>
              {priorityLabel(wish.prioridade)}
            </span>
            {wish.url && (
              <a
                href={wish.url}
                className="cvh-ext-icon"
                target="_blank"
                rel="noopener noreferrer"
                aria-label={wish.loja || wish.url}
                onClick={(e) => e.stopPropagation()}
              >
                <IconExternalLink size={12} />
              </a>
            )}
          </div>

          <div className="cvh-rec-badges">
            <span className="cvh-chip-subtle">{wish.categoria}</span>
            {wish.loja && <span className="cvh-chip-subtle">{wish.loja}</span>}
            {wish.epocaIdeal && wish.status !== "conquistado" && (
              <span className="cvh-chip-shared">{wish.epocaIdeal}</span>
            )}
            {fitsCurrentSurplus && wish.status !== "conquistado" && (
              <span className="cvh-badge is-positive">
                {t("wish.fitsSurplus")}
              </span>
            )}
            {wish.status === "conquistado" && wish.dataCompra && (
              <span className="cvh-chip-subtle">{wish.dataCompra}</span>
            )}
          </div>
        </div>

        <div className="cvh-rec-right">
          <strong className="cvh-rec-price">
            <MoneyValue
              cents={displayCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel="•••"
            />
          </strong>
          {wish.status !== "conquistado" && (
            <button
              type="button"
              className="cvh-btn-xs mod-cta cvh-btn-with-icon"
              onClick={(e) => {
                e.stopPropagation();
                onSelectWish(wish, "achieve");
              }}
            >
              <IconCheck size={12} />
              <span>{t("wish.btnBought")}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="cvh-wish">
      {/* Header */}
      <div className="cvh-overview-header-bar">
        <div className="cvh-overview-title-group">
          <h1 className="cvh-page-title">{t("wish.title")}</h1>
        </div>

        <div className="cvh-proj-controls">
          <div className="cvh-segmented" role="tablist">
            <button
              type="button"
              className={`cvh-seg-btn ${subTab === "wishlist" ? "is-active" : ""}`}
              onClick={() => setSubTab("wishlist")}
            >
              {t("wish.subWishlist")} ({view.wishlistCount})
            </button>
            <button
              type="button"
              className={`cvh-seg-btn ${subTab === "projects" ? "is-active" : ""}`}
              onClick={() => setSubTab("projects")}
            >
              {t("wish.subProjects")} ({view.projectsCount})
            </button>
            <button
              type="button"
              className={`cvh-seg-btn ${subTab === "achieved" ? "is-active" : ""}`}
              onClick={() => setSubTab("achieved")}
            >
              {t("wish.subAchieved")} ({view.achievedCount})
            </button>
          </div>

          <div className="cvh-segmented" role="tablist">
            {(
              [
                ["cards", t("settings.viewCards")],
                ["list", t("settings.viewList")],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                className={`cvh-seg-btn ${
                  (viewMode === "cards" ? "cards" : "list") === m
                    ? "is-active"
                    : ""
                }`}
                onClick={() => onChangeViewMode(m)}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="cvh-btn-sm mod-cta cvh-btn-with-icon"
            onClick={() => onOpenAddProduct()}
          >
            <IconPlus size={14} />
            <span>{t("wish.addProduct").replace(/^\+\s*/, "")}</span>
          </button>
        </div>
      </div>

      {/* 4 Full-Width KPIs */}
      <section className="cvh-kpi-grid">
        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("wish.kpiWishlist")}</span>
            <IconShoppingBag size={15} className="cvh-kpi-icon" />
          </div>
          <div className="cvh-kpi-value">
            <MoneyValue
              cents={view.wishlistEstimatedTotalCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {view.wishlistCount === 1
              ? t("common.itemSingle")
              : t("common.itemsCount", { count: view.wishlistCount })}
          </span>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("wish.kpiProjects")}</span>
            <IconSparkles size={15} className="cvh-kpi-icon is-shared" />
          </div>
          <div className="cvh-kpi-value is-shared">
            <MoneyValue
              cents={view.projectsRemainingCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {view.projectsCount}{" "}
            {view.projectsCount === 1
              ? resolvedLang === "pt-BR"
                ? "projeto"
                : "project"
              : resolvedLang === "pt-BR"
                ? "projetos"
                : "projects"}{" "}
            ·{" "}
            {view.projectsItemsCount === 1
              ? t("common.itemSingle")
              : t("common.itemsCount", { count: view.projectsItemsCount })}
          </span>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">{t("wish.kpiAchieved")}</span>
            <IconAward size={15} className="cvh-kpi-icon is-positive" />
          </div>
          <div className="cvh-kpi-value is-positive">
            <MoneyValue
              cents={view.achievedTotalPaidCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {view.achievedCount === 1
              ? t("common.itemSingle")
              : t("common.itemsCount", { count: view.achievedCount })}
          </span>
        </article>

        <article className="cvh-kpi-card">
          <div className="cvh-kpi-head">
            <span className="cvh-kpi-label">
              {t("wish.kpiThisYear", { year: view.currentYear })}
            </span>
          </div>
          <div className="cvh-kpi-value">
            <MoneyValue
              cents={view.currentYearAchievedCents}
              currency={resolvedCurrency}
              lang={resolvedLang}
              privacyMode={privacyMode}
              hiddenLabel={t("common.privacyHidden")}
            />
          </div>
          <span className="cvh-kpi-sub">
            {view.achievedByYear.length}{" "}
            {view.achievedByYear.length === 1
              ? resolvedLang === "pt-BR"
                ? "ano"
                : "year"
              : resolvedLang === "pt-BR"
                ? "anos"
                : "years"}
          </span>
        </article>
      </section>

      {/* Filter Bar */}
      <section className="cvh-filter-dock">
        <div className="cvh-filter-row">
          <div className="cvh-pill-strip">
            {(
              [
                ["all", t("wish.filterAllPriorities")],
                ["alta", t("quickAdd.priorityHigh")],
                ["media", t("quickAdd.priorityMedium")],
                ["baixa", t("quickAdd.priorityLow")],
              ] as const
            ).map(([p, label]) => (
              <button
                key={p}
                type="button"
                className={`cvh-filter-pill ${priorityFilter === p ? "is-active" : ""}`}
                onClick={() => setPriorityFilter(p)}
              >
                {label}
              </button>
            ))}

            {view.categories.length > 1 && (
              <select
                className="cvh-filter-select"
                value={categoryFilter ?? ""}
                onChange={(e) => setCategoryFilter(e.target.value || null)}
              >
                <option value="">{t("wish.allCategories")}</option>
                {view.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="cvh-filter-controls">
            <div className="cvh-search-wrap">
              <IconSearch size={14} />
              <input
                type="text"
                className="cvh-search-input"
                placeholder={t("wish.searchPlaceholder")}
                value={search}
                onChange={(e) => onChangeSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className="cvh-icon-btn-flat"
                  aria-label={t("nav.clearFilters")}
                  onClick={() => onChangeSearch("")}
                >
                  <IconX size={13} />
                </button>
              )}
            </div>

            {hasAnyFilter && (
              <button
                type="button"
                className="cvh-link-btn"
                onClick={clearAll}
              >
                {t("nav.clearFilters")}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Sub-tab 1: Wishlist */}
      {subTab === "wishlist" &&
        (view.wishlistItems.length === 0 ? (
          <section className="cvh-panel">
            <div className="cvh-empty-inline">{t("wish.emptyWishlist")}</div>
          </section>
        ) : viewMode === "cards" ? (
          <div className="cvh-wish-cards-grid">
            {view.wishlistItems.map((item) => renderProductCard(item, false))}
          </div>
        ) : (
          <section className="cvh-panel">
            <div className="cvh-rec-list">
              {view.wishlistItems.map((item) => renderProductRow(item, false))}
            </div>
          </section>
        ))}

      {/* Sub-tab 2: Purchase Projects */}
      {subTab === "projects" &&
        (view.projects.length === 0 ? (
          <section className="cvh-panel">
            <div className="cvh-empty-inline">{t("wish.emptyProjects")}</div>
          </section>
        ) : (
          <div className="cvh-projects-stack">
            {view.projects.map((proj) => (
              <section key={proj.name} className="cvh-panel cvh-project-panel">
                <div className="cvh-project-head">
                  <div>
                    <div className="cvh-limit-title-row">
                      <h2>{proj.name}</h2>
                      <span className="cvh-pill-muted">
                        {t("wish.projectBought", {
                          bought: proj.boughtCount,
                          total: proj.totalCount,
                        })}
                      </span>
                    </div>
                    <div className="cvh-project-money-row">
                      <span>
                        {t("wish.projectSpent", {
                          value: privacyMode
                            ? "•••"
                            : formatCurrency(
                                proj.spentSoFarCents,
                                resolvedCurrency,
                                resolvedLang
                              ),
                        })}
                      </span>
                      <strong>
                        {t("wish.projectRemaining", {
                          value: privacyMode
                            ? "•••"
                            : formatCurrency(
                                proj.remainingCents,
                                resolvedCurrency,
                                resolvedLang
                              ),
                        })}
                      </strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="cvh-btn-xs cvh-btn-with-icon"
                    onClick={() => onOpenAddProduct(proj.name)}
                  >
                    <IconPlus size={12} />
                    <span>{t("wish.addProjectPiece").replace(/^\+\s*/, "")}</span>
                  </button>
                </div>

                <div className="cvh-mini-track cvh-limit-track">
                  <div
                    className="cvh-mini-fill is-accent"
                    style={{ width: `${proj.progressPct}%` }}
                  />
                </div>

                {proj.linkedGoal && (
                  <button
                    type="button"
                    className="cvh-goal-project-link"
                    onClick={onJumpToGoals}
                  >
                    <IconLink size={13} />
                    <span>
                      {t("wish.projectGoalLinked", {
                        name: proj.linkedGoal.nome,
                        pct: (proj.linkedGoalCoveragePct ?? 0).toFixed(0),
                      })}
                    </span>
                  </button>
                )}

                {viewMode === "cards" ? (
                  <div className="cvh-wish-cards-grid">
                    {proj.items.map((item) =>
                      renderProductCard(
                        item,
                        item.wish.status === "conquistado"
                      )
                    )}
                  </div>
                ) : (
                  <div className="cvh-rec-list">
                    {proj.items.map((item) =>
                      renderProductRow(item, item.wish.status === "conquistado")
                    )}
                  </div>
                )}
              </section>
            ))}
          </div>
        ))}

      {/* Sub-tab 3: Achieved Timeline by Year */}
      {subTab === "achieved" &&
        (view.achievedByYear.length === 0 ? (
          <section className="cvh-panel">
            <div className="cvh-empty-inline">{t("wish.emptyAchieved")}</div>
          </section>
        ) : (
          <div className="cvh-projects-stack">
            {view.achievedByYear.map((group) => (
              <section key={group.year} className="cvh-panel">
                <div className="cvh-panel-head">
                  <div className="cvh-panel-title-wrap">
                    <span className="cvh-year-badge">{group.year}</span>
                    <span className="cvh-pill-muted">
                      {group.count === 1
                        ? t("common.itemSingle")
                        : t("common.itemsCount", { count: group.count })}
                    </span>
                  </div>
                  <strong className="cvh-text-positive">
                    {t("wish.yearTotal", {
                      year: group.year,
                      value: privacyMode
                        ? t("common.privacyHidden")
                        : formatCurrency(
                            group.totalPaidCents,
                            resolvedCurrency,
                            resolvedLang
                          ),
                    })}
                  </strong>
                </div>

                {viewMode === "cards" ? (
                  <div className="cvh-wish-cards-grid">
                    {group.items.map((wish) =>
                      renderProductCard(
                        { wish, fitsCurrentSurplus: false },
                        true
                      )
                    )}
                  </div>
                ) : (
                  <div className="cvh-rec-list">
                    {group.items.map((wish) =>
                      renderProductRow(
                        { wish, fitsCurrentSurplus: false },
                        true
                      )
                    )}
                  </div>
                )}
              </section>
            ))}
          </div>
        ))}
    </div>
  );
};

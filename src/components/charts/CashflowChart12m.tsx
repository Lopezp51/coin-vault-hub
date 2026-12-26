import React, { useEffect, useMemo, useRef, useState } from "react";
import { formatCurrency, fromCents } from "../../data/money";
import type { ProjectionMatrix } from "../../data/projection";
import {
  createTranslator,
  formatMonthLabel,
  type ResolvedCurrency,
  type ResolvedLanguage,
} from "../../i18n";
import type { MonthKey } from "../../types";

export interface CashflowChart12mProps {
  matrix: ProjectionMatrix;
  resolvedLang: ResolvedLanguage;
  resolvedCurrency: ResolvedCurrency;
  privacyMode: boolean;
  onSelectMonth: (month: MonthKey) => void;
}

function formatCompactMoney(
  cents: number,
  currency: ResolvedCurrency,
  lang: ResolvedLanguage
): string {
  const val = fromCents(cents);
  const symbol = currency === "BRL" ? "R$" : currency === "EUR" ? "€" : "$";
  if (Math.abs(val) >= 1000) {
    const k = (val / 1000).toFixed(1).replace(".", lang === "pt-BR" ? "," : ".");
    return `${symbol} ${k}k`;
  }
  return `${symbol} ${Math.round(val)}`;
}

export const CashflowChart12m: React.FC<CashflowChart12mProps> = React.memo(
  ({ matrix, resolvedLang, resolvedCurrency, privacyMode, onSelectMonth }) => {
    const t = useMemo(() => createTranslator(resolvedLang), [resolvedLang]);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [containerWidth, setContainerWidth] = useState(1100);
    const [hoverIdx, setHoverIdx] = useState<number | null>(null);

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const update = () => {
        const w = Math.floor(el.getBoundingClientRect().width);
        if (w > 200) setContainerWidth(w);
      };
      update();
      const observer = new ResizeObserver(update);
      observer.observe(el);
      return () => observer.disconnect();
    }, []);

    const hasSim = matrix.annualSimulatedDeltaCents > 0;

    // Default readout shows the current month (or first month) so the header height NEVER shifts!
    const defaultIdx = useMemo(() => {
      const idx = matrix.months.indexOf(matrix.currentMonth);
      return idx >= 0 ? idx : 0;
    }, [matrix.months, matrix.currentMonth]);

    const activeIdx = hoverIdx ?? defaultIdx;
    const activeMonth = matrix.months[activeIdx] ?? matrix.months[0];

    const maxVal = useMemo(() => {
      let max = 100_00;
      for (let i = 0; i < matrix.months.length; i++) {
        const stacked =
          (matrix.personalByMonthCents[i] ?? 0) +
          (matrix.thirdPartyByMonthCents[i] ?? 0) +
          (matrix.simulatedDeltaByMonthCents[i] ?? 0);
        const income = matrix.incomeByMonthCents[i] ?? 0;
        if (stacked > max) max = stacked;
        if (income > max) max = income;
      }
      return max * 1.15;
    }, [matrix]);

    const W = Math.max(680, containerWidth);
    const H = 196;
    const padTop = 22;
    const padBottom = 30;
    const padLeft = 64;
    const padRight = 20;
    const chartW = W - padLeft - padRight;
    const chartH = H - padTop - padBottom;
    const colW = chartW / 12;
    const barW = Math.min(58, Math.max(20, colW * 0.42));

    const yFor = (cents: number) =>
      padTop + chartH - (Math.max(0, cents) / maxVal) * chartH;

    const incomePoints = matrix.months
      .map((_, i) => {
        const cx = padLeft + i * colW + colW / 2;
        const cy = yFor(matrix.incomeByMonthCents[i] ?? 0);
        return `${cx.toFixed(1)},${cy.toFixed(1)}`;
      })
      .join(" ");

    const activeSurplus = hasSim
      ? (matrix.simulatedSurplusByMonthCents[activeIdx] ?? 0)
      : (matrix.surplusByMonthCents[activeIdx] ?? 0);

    return (
      <div className="cvh-chart-card">
        <div className="cvh-chart-head">
          <div className="cvh-chart-title-wrap">
            <h3>{t("projection.chartTitle")}</h3>
            {activeMonth && (
              <div className="cvh-chart-hover-readout">
                <strong>{formatMonthLabel(activeMonth, resolvedLang)}</strong>
                <span>
                  {t("projection.legendMine")}:{" "}
                  {privacyMode
                    ? "•••"
                    : formatCurrency(
                        matrix.personalByMonthCents[activeIdx] ?? 0,
                        resolvedCurrency,
                        resolvedLang
                      )}
                </span>
                <span className="cvh-text-shared">
                  {t("projection.legendThird")}:{" "}
                  {privacyMode
                    ? "•••"
                    : formatCurrency(
                        matrix.thirdPartyByMonthCents[activeIdx] ?? 0,
                        resolvedCurrency,
                        resolvedLang
                      )}
                </span>
                <span
                  className={
                    activeSurplus >= 0 ? "cvh-text-positive" : "cvh-text-danger"
                  }
                >
                  {t("projection.rowSurplus")}:{" "}
                  {privacyMode
                    ? "•••"
                    : formatCurrency(
                        activeSurplus,
                        resolvedCurrency,
                        resolvedLang
                      )}
                </span>
              </div>
            )}
          </div>

          <div className="cvh-chart-legend">
            <span className="cvh-chart-leg-item">
              <span
                className="cvh-dot"
                style={{ background: "var(--interactive-accent)" }}
              />
              {t("projection.legendMine")}
            </span>
            <span className="cvh-chart-leg-item">
              <span
                className="cvh-dot"
                style={{ background: "var(--cvh-shared)" }}
              />
              {t("projection.legendThird")}
            </span>
            {hasSim && (
              <span className="cvh-chart-leg-item">
                <span
                  className="cvh-dot"
                  style={{ background: "var(--cvh-warning)" }}
                />
                {t("projection.legendSim")}
              </span>
            )}
            <span className="cvh-chart-leg-item">
              <span className="cvh-line-swatch" />
              {t("projection.legendIncome")}
            </span>
          </div>
        </div>

        <div className="cvh-chart-svg-wrap" ref={containerRef}>
          <svg
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            className="cvh-chart-svg"
            role="img"
          >
            {/* Horizontal grid guides + Y-axis labels */}
            {[0, 0.33, 0.66, 1].map((ratio) => {
              const y = padTop + chartH * (1 - ratio);
              const labelVal = Math.round(maxVal * ratio);
              return (
                <g key={ratio}>
                  <line
                    x1={padLeft}
                    x2={W - padRight}
                    y1={y}
                    y2={y}
                    stroke="var(--background-modifier-border)"
                    strokeWidth="1"
                    strokeDasharray={ratio === 0 ? undefined : "3 5"}
                    opacity={ratio === 0 ? "0.9" : "0.5"}
                  />
                  <text
                    x={padLeft - 10}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill="var(--text-faint)"
                  >
                    {privacyMode
                      ? "•••"
                      : formatCompactMoney(
                          labelVal,
                          resolvedCurrency,
                          resolvedLang
                        )}
                  </text>
                </g>
              );
            })}

            {/* Bars */}
            {matrix.months.map((m, i) => {
              const cx = padLeft + i * colW + colW / 2;
              const x = cx - barW / 2;
              const pCents = matrix.personalByMonthCents[i] ?? 0;
              const tCents = matrix.thirdPartyByMonthCents[i] ?? 0;
              const sCents = matrix.simulatedDeltaByMonthCents[i] ?? 0;
              const totalBarCents = pCents + tCents + sCents;

              const baseY = padTop + chartH;
              const pH = (Math.max(0, pCents) / maxVal) * chartH;
              const tH = (Math.max(0, tCents) / maxVal) * chartH;
              const sH = (Math.max(0, sCents) / maxVal) * chartH;
              const topY = baseY - pH - tH - sH;

              const isCurrent = m === matrix.currentMonth;
              const isSelected = activeIdx === i;
              const hasRelief = Boolean(matrix.reliefByMonth[m]);
              const shortLabel = formatMonthLabel(m, resolvedLang).replace(
                /\s+de\s+/i,
                "/"
              );

              return (
                <g
                  key={m}
                  className="cvh-chart-col"
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                  onClick={() => onSelectMonth(m)}
                >
                  <rect
                    x={padLeft + i * colW + 4}
                    y={padTop - 4}
                    width={Math.max(0, colW - 8)}
                    height={chartH + padBottom}
                    fill={
                      isSelected
                        ? "var(--background-modifier-hover)"
                        : "transparent"
                    }
                    opacity={isSelected ? 0.55 : 0}
                    rx="8"
                  />

                  {pH > 0 && (
                    <rect
                      x={x}
                      y={baseY - pH}
                      width={barW}
                      height={pH}
                      rx="4"
                      fill="var(--interactive-accent)"
                      opacity={isSelected ? 1 : 0.84}
                    />
                  )}

                  {tH > 0 && (
                    <rect
                      x={x}
                      y={baseY - pH - tH}
                      width={barW}
                      height={tH}
                      rx="3"
                      fill="var(--cvh-shared)"
                      opacity={isSelected ? 0.98 : 0.8}
                    />
                  )}

                  {sH > 0 && (
                    <rect
                      x={x}
                      y={topY}
                      width={barW}
                      height={sH}
                      rx="3"
                      fill="var(--cvh-warning)"
                      opacity="0.92"
                    />
                  )}

                  {!privacyMode && totalBarCents > 0 && (
                    <text
                      x={cx}
                      y={Math.max(12, topY - 7)}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill={
                        hasRelief ? "var(--cvh-positive)" : "var(--text-muted)"
                      }
                    >
                      {formatCompactMoney(
                        totalBarCents,
                        resolvedCurrency,
                        resolvedLang
                      )}
                    </text>
                  )}

                  <text
                    x={cx}
                    y={H - 9}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight={isCurrent || isSelected ? "700" : "500"}
                    fill={
                      isCurrent
                        ? "var(--interactive-accent)"
                        : isSelected
                          ? "var(--text-normal)"
                          : "var(--text-muted)"
                    }
                  >
                    {shortLabel}
                  </text>
                </g>
              );
            })}

            {/* Expected income reference line */}
            <polyline
              fill="none"
              stroke="var(--cvh-positive)"
              strokeWidth="2"
              strokeDasharray="6 4"
              points={incomePoints}
              pointerEvents="none"
            />
            {matrix.months.map((m, i) => {
              const cx = padLeft + i * colW + colW / 2;
              const cy = yFor(matrix.incomeByMonthCents[i] ?? 0);
              return (
                <circle
                  key={`inc-${m}`}
                  cx={cx}
                  cy={cy}
                  r="3"
                  fill="var(--cvh-positive)"
                  pointerEvents="none"
                />
              );
            })}
          </svg>
        </div>
      </div>
    );
  }
);

CashflowChart12m.displayName = "CashflowChart12m";

import React from "react";
import { formatCurrency } from "../data/money";
import type { Cents, ResolvedCurrency, ResolvedLanguage } from "../types";

export interface MoneyValueProps {
  cents: Cents;
  currency: ResolvedCurrency;
  lang: ResolvedLanguage;
  privacyMode: boolean;
  hiddenLabel?: string;
  showSign?: boolean;
  className?: string;
}

export const MoneyValue: React.FC<MoneyValueProps> = React.memo(
  ({
    cents,
    currency,
    lang,
    privacyMode,
    hiddenLabel = "•••••",
    showSign = false,
    className = "",
  }) => {
    const formatted = React.useMemo(() => {
      const base = formatCurrency(Math.abs(cents), currency, lang);
      if (cents < 0) return `-${base}`;
      if (showSign && cents > 0) return `+${base}`;
      return base;
    }, [cents, currency, lang, showSign]);

    return (
      <span
        className={`cvh-money ${privacyMode ? "is-private" : ""} ${className}`.trim()}
      >
        {privacyMode ? hiddenLabel : formatted}
      </span>
    );
  }
);

MoneyValue.displayName = "MoneyValue";
